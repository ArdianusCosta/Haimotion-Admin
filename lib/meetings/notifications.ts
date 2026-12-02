import { sendNotification } from '@/app/actions/notifications'
import { sendEmail, buildNotificationEmailHtml } from '@/lib/email/mailer'
import { pusherServer } from '@/lib/pusher'

export function getAppBaseUrl(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.BETTER_AUTH_URL ||
    'https://haisys.haimotion.com'
  ).replace(/\/+$/, '')
}

export function buildMeetingUrl(meetingCode: string, inviteToken?: string): string {
  const base = `${getAppBaseUrl()}/meet/${meetingCode}`
  return inviteToken ? `${base}?invite=${encodeURIComponent(inviteToken)}` : base
}

export function formatMeetingDateJakarta(dateInput: Date | string, timeInput?: Date | string): string {
  const dateObj = typeof dateInput === 'string' ? new Date(dateInput) : dateInput
  const timeObj = timeInput ? (typeof timeInput === 'string' ? new Date(timeInput) : timeInput) : dateObj

  const datePart = dateObj.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })

  const timePart = timeObj.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })

  return `${datePart}, ${timePart} WIB`
}

export function buildWhatsAppInvitationText(params: {
  title: string
  meetingCode: string
  hostName: string
  dateStr: string
  duration: number
  joinUrl: string
  passcode?: string | null
  agenda?: string | null
}): string {
  const lines = [
    `*HAI Motion Meetings Invitation*`,
    ``,
    `*Topic:* ${params.title}`,
    `*Meeting ID:* ${params.meetingCode}`,
    `*Host:* ${params.hostName}`,
    `*Time:* ${params.dateStr} (${params.duration} min)`,
  ]
  if (params.agenda) {
    lines.push(`*Agenda:* ${params.agenda}`)
  }
  lines.push(``)
  lines.push(`*Join Meeting:* ${params.joinUrl}`)
  if (params.passcode) {
    lines.push(`*Passcode:* ${params.passcode}`)
  }
  return lines.join('\n')
}

export async function notifyInternalMeetingInvite(params: {
  userIds: number[]
  meetingTitle: string
  meetingCode: string
  hostName: string
  dateStr: string
  duration: number
}) {
  if (params.userIds.length === 0) return

  const link = `/meet/${params.meetingCode}`
  await sendNotification({
    userIds: params.userIds,
    title: `Meeting Invitation: ${params.meetingTitle}`,
    body: `${params.hostName} invited you to "${params.meetingTitle}" on ${params.dateStr} (${params.duration} min).`,
    link,
    type: 'meeting_invite',
    data: {
      meetingCode: params.meetingCode,
    },
  })
}

export async function notifyExternalGuestInvite(params: {
  email: string
  name?: string
  meetingTitle: string
  meetingCode: string
  hostName: string
  dateStr: string
  duration: number
  inviteToken: string
  agenda?: string | null
}): Promise<{ success: boolean; error?: string }> {
  const joinUrl = buildMeetingUrl(params.meetingCode, params.inviteToken)
  const bodyLines = [
    `${params.hostName} has invited you to a HAI Motion Meeting.`,
    `Topic: ${params.meetingTitle}`,
    `Meeting ID: ${params.meetingCode}`,
    `Schedule: ${params.dateStr} (${params.duration} minutes)`,
  ]
  if (params.agenda) {
    bodyLines.push(`Agenda: ${params.agenda}`)
  }
  bodyLines.push(`Click the button below to join directly — no account required.`)

  const html = buildNotificationEmailHtml({
    title: `Invitation: ${params.meetingTitle}`,
    body: bodyLines.join('\n'),
    link: joinUrl,
    recipientName: params.name || params.email,
  })

  return sendEmail({
    to: params.email,
    subject: `[HAI Motion Meet] Invitation: ${params.meetingTitle}`,
    html,
  })
}

export async function notifyHostWaitingRoomRequest(params: {
  hostUserId: number
  meetingCode: string
  meetingTitle: string
  participantId: number
  guestName: string
}) {
  try {
    await pusherServer.trigger(`private-user-${params.hostUserId}`, 'meeting:waiting-room', {
      meetingCode: params.meetingCode,
      meetingTitle: params.meetingTitle,
      participantId: params.participantId,
      guestName: params.guestName,
      timestamp: new Date().toISOString(),
    })
  } catch (err) {
    console.warn('[MeetingNotify] Pusher waiting room event skipped:', err)
  }
}

export async function notifyMeetingStatusChange(params: {
  userIds: number[]
  meetingTitle: string
  meetingCode: string
  status: 'LIVE' | 'CANCELLED' | 'ENDED'
  actorName: string
}) {
  if (params.userIds.length === 0) return
  const statusMessages: Record<'LIVE' | 'CANCELLED' | 'ENDED', { title: string; body: string }> = {
    LIVE: {
      title: `Meeting Started: ${params.meetingTitle}`,
      body: `${params.actorName} started "${params.meetingTitle}". Join now!`,
    },
    CANCELLED: {
      title: `Meeting Cancelled: ${params.meetingTitle}`,
      body: `${params.actorName} cancelled "${params.meetingTitle}".`,
    },
    ENDED: {
      title: `Meeting Ended: ${params.meetingTitle}`,
      body: `"${params.meetingTitle}" has ended.`,
    },
  }
  const msg = statusMessages[params.status]
  await sendNotification({
    userIds: params.userIds,
    title: msg.title,
    body: msg.body,
    link: `/meet/${params.meetingCode}`,
    type: 'meeting_invite',
    data: { meetingCode: params.meetingCode, status: params.status },
  })
}
