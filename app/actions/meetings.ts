'use server'

import prisma from '@/lib/prisma'
import { revalidatePath } from 'next/cache'
import { requireAuth, requirePermission, hasPermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import {
  generateSecureMeetingCode,
  generateRoomName,
  hashPasscode,
  generateTokenPair,
  sanitizeText,
} from '@/lib/meetings/security'
import { deleteLiveKitRoom } from '@/lib/meetings/livekit'
import {
  notifyInternalMeetingInvite,
  notifyExternalGuestInvite,
  notifyMeetingStatusChange,
  formatMeetingDateJakarta,
  buildMeetingUrl,
} from '@/lib/meetings/notifications'

async function getUniqueMeetingCode(date: Date = new Date()): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const code = generateSecureMeetingCode(date)
    const existing = await prisma.meeting.findFirst({ where: { meeting_code: code }, select: { id: true } })
    if (!existing) return code
  }
  return generateSecureMeetingCode(date) + Date.now().toString(36).toUpperCase().slice(-2)
}

function sanitizeMeetingForClient(meeting: any) {
  if (!meeting) return meeting
  const { passcode, passcode_hash, ...rest } = meeting
  return {
    ...rest,
    hasPasscode: Boolean(passcode_hash || passcode),
  }
}

export async function getMeetings() {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.view')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id
    const isAdmin = hasPermission(user, 'meetings.delete') || user.role_id === 1 || user.role?.name?.toLowerCase() === 'admin'

    const meetings = await prisma.meeting.findMany({
      where: isAdmin
        ? undefined
        : {
            OR: [
              { organizer_id: uid },
              { participants: { some: { user_id: uid } } },
            ],
          },
      include: {
        organizer: { select: { id: true, name: true, firstname: true, lastname: true, avatar: true, email: true } },
        participants: {
          include: {
            user: { select: { id: true, name: true, firstname: true, lastname: true, avatar: true, email: true } },
          },
        },
        invitations: {
          select: { id: true, email: true, name: true, status: true, expires_at: true, created_at: true },
        },
        project: { select: { id: true, name: true } },
        task: { select: { id: true, task: true } },
        _count: { select: { messages: true, participants: true } },
      },
      orderBy: [{ date: 'desc' }, { start_time: 'desc' }],
    })

    return {
      success: true,
      data: meetings.map(sanitizeMeetingForClient),
    }
  } catch (error: any) {
    console.error('getMeetings error:', error)
    return { success: false, error: error.message || 'Failed to fetch meetings' }
  }
}

// Public — no auth needed; strips all sensitive secrets/hashes
export async function getMeetingByCode(meetingCode: string) {
  try {
    const code = sanitizeText(meetingCode, 64)
    if (!code) return { success: false, error: 'Invalid meeting code' }

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: code },
      select: {
        id: true,
        title: true,
        description: true,
        agenda: true,
        organizer_id: true,
        date: true,
        start_time: true,
        duration: true,
        timezone: true,
        status: true,
        meeting_code: true,
        join_policy: true,
        waiting_room: true,
        passcode: true,
        passcode_hash: true,
        allow_guests: true,
        allow_screen_sharing: true,
        allow_chat: true,
        allow_camera: true,
        allow_microphone: true,
        is_locked: true,
        started_at: true,
        ended_at: true,
        project_id: true,
        task_id: true,
        organizer: {
          select: { id: true, firstname: true, lastname: true, name: true, avatar: true },
        },
        project: { select: { id: true, name: true } },
        task: { select: { id: true, task: true } },
        _count: { select: { participants: true } },
      },
    })

    if (!meeting) return { success: false, error: 'Meeting not found' }
    return { success: true, data: sanitizeMeetingForClient(meeting) }
  } catch (error: any) {
    console.error('getMeetingByCode error:', error)
    return { success: false, error: error.message || 'Failed to fetch meeting' }
  }
}

export interface CreateMeetingInput {
  title: string
  description?: string
  agenda?: string
  isoDateTime: string
  duration: number
  timezone?: string
  participants: number[]
  externalGuests?: { email: string; name?: string }[]
  projectId?: number
  taskId?: number
  joinPolicy?: string
  waitingRoom?: boolean
  passcode?: string
  allowGuests?: boolean
  allowScreenSharing?: boolean
  allowChat?: boolean
  allowCamera?: boolean
  allowMicrophone?: boolean
  status?: 'SCHEDULED' | 'LIVE'
}

export async function createMeeting(data: CreateMeetingInput) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.create')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const title = sanitizeText(data.title, 255)
    if (!title) {
      return { success: false, error: 'Meeting title is required' }
    }

    const meetingDateTime = new Date(data.isoDateTime)
    if (isNaN(meetingDateTime.getTime())) {
      return { success: false, error: 'Invalid meeting date or time' }
    }

    const duration = Number(data.duration)
    if (!Number.isFinite(duration) || duration < 5 || duration > 720) {
      return { success: false, error: 'Duration must be between 5 and 720 minutes' }
    }

    const meetingCode = await getUniqueMeetingCode(meetingDateTime)
    const roomName = generateRoomName()
    const passcodeHash = data.passcode && data.passcode.trim()
      ? await hashPasscode(data.passcode.trim())
      : null

    const uniqueUserIds = Array.from(
      new Set((data.participants || []).map((id) => Number(id)).filter((id) => Number.isFinite(id) && id !== uid))
    )

    const externalGuestsMap = new Map<string, { email: string; name?: string }>()
    for (const g of data.externalGuests || []) {
      const email = sanitizeText(g.email || '', 255).toLowerCase()
      if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        externalGuestsMap.set(email, { email, name: g.name ? sanitizeText(g.name, 255) : undefined })
      }
    }

    const inviteTokens: { email: string; name?: string; rawToken: string; tokenHash: string }[] = []
    const expiresAt = new Date(meetingDateTime.getTime() + (duration + 120) * 60_000)

    for (const guest of externalGuestsMap.values()) {
      const { rawToken, tokenHash } = generateTokenPair()
      inviteTokens.push({ email: guest.email, name: guest.name, rawToken, tokenHash })
    }

    const initialStatus = data.status === 'LIVE' ? 'LIVE' : 'SCHEDULED'
    const joinPolicy = data.joinPolicy === 'INVITED_ONLY' ? 'INVITED_ONLY' : 'ANYONE_WITH_LINK'

    const newMeeting = await prisma.meeting.create({
      data: {
        title,
        description: data.description ? sanitizeText(data.description, 4000) : null,
        agenda: data.agenda ? sanitizeText(data.agenda, 4000) : null,
        organizer_id: uid,
        date: meetingDateTime,
        start_time: meetingDateTime,
        duration,
        timezone: data.timezone || 'Asia/Jakarta',
        status: initialStatus,
        started_at: initialStatus === 'LIVE' ? new Date() : null,
        room_name: roomName,
        meeting_code: meetingCode,
        join_policy: joinPolicy,
        waiting_room: Boolean(data.waitingRoom),
        passcode: null,
        passcode_hash: passcodeHash,
        allow_guests: data.allowGuests ?? true,
        allow_screen_sharing: data.allowScreenSharing ?? true,
        allow_chat: data.allowChat ?? true,
        allow_camera: data.allowCamera ?? true,
        allow_microphone: data.allowMicrophone ?? true,
        project_id: data.projectId || null,
        task_id: data.taskId || null,
        participants: {
          create: [
            {
              user_id: uid,
              participant_type: 'INTERNAL',
              role: 'HOST',
              status: initialStatus === 'LIVE' ? 'JOINED' : 'ADMITTED',
              joined_at: initialStatus === 'LIVE' ? new Date() : null,
            },
            ...uniqueUserIds.map((userId) => ({
              user_id: userId,
              participant_type: 'INTERNAL',
              role: 'PARTICIPANT',
              status: 'INVITED',
            })),
          ],
        },
        invitations: inviteTokens.length
          ? {
              create: inviteTokens.map((inv) => ({
                email: inv.email,
                name: inv.name || null,
                invitation_token_hash: inv.tokenHash,
                status: 'PENDING',
                expires_at: expiresAt,
              })),
            }
          : undefined,
        sessions:
          initialStatus === 'LIVE'
            ? {
                create: {
                  started_at: new Date(),
                  participant_count: 1,
                },
              }
            : undefined,
      },
      include: {
        organizer: { select: { id: true, name: true, firstname: true, lastname: true, avatar: true } },
        participants: {
          include: {
            user: { select: { id: true, name: true, firstname: true, lastname: true, avatar: true, email: true } },
          },
        },
        invitations: {
          select: { id: true, email: true, name: true, status: true, expires_at: true },
        },
        project: { select: { id: true, name: true } },
        task: { select: { id: true, task: true } },
      },
    })

    const hostName = `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.name || 'Host'
    const dateStr = formatMeetingDateJakarta(meetingDateTime, meetingDateTime)

    // Dispatch internal notifications (non-blocking)
    if (uniqueUserIds.length > 0) {
      notifyInternalMeetingInvite({
        userIds: uniqueUserIds,
        meetingTitle: title,
        meetingCode,
        hostName,
        dateStr,
        duration,
      }).catch((err) => console.warn('[Meeting] Internal notify failed:', err))
    }

    // Dispatch external guest email invitations (non-blocking)
    const externalInviteLinks = inviteTokens.map((inv) => ({
      email: inv.email,
      name: inv.name,
      joinUrl: buildMeetingUrl(meetingCode, inv.rawToken),
    }))

    if (inviteTokens.length > 0) {
      Promise.allSettled(
        inviteTokens.map((inv) =>
          notifyExternalGuestInvite({
            email: inv.email,
            name: inv.name,
            meetingTitle: title,
            meetingCode,
            hostName,
            dateStr,
            duration,
            inviteToken: inv.rawToken,
            agenda: data.agenda,
          })
        )
      ).catch((err) => console.warn('[Meeting] External email invite failed:', err))
    }

    await logActivity({
      userId: uid,
      activityType: 'create',
      description: `Created meeting: ${title} (${meetingCode})`,
    })

    revalidatePath('/')
    return {
      success: true,
      data: {
        ...sanitizeMeetingForClient(newMeeting),
        externalInviteLinks,
      },
    }
  } catch (error: any) {
    console.error('createMeeting error:', error)
    return { success: false, error: error.message || 'Failed to create meeting' }
  }
}

export async function startInstantMeeting(title?: string) {
  const now = new Date()
  const defaultTitle =
    title && title.trim()
      ? title.trim()
      : `Instant Meeting (${now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB)`

  return createMeeting({
    title: defaultTitle,
    isoDateTime: now.toISOString(),
    duration: 60,
    timezone: 'Asia/Jakarta',
    participants: [],
    joinPolicy: 'ANYONE_WITH_LINK',
    waitingRoom: false,
    allowGuests: true,
    allowScreenSharing: true,
    allowChat: true,
    allowCamera: true,
    allowMicrophone: true,
    status: 'LIVE',
  })
}

export async function updateMeeting(
  id: number,
  data: {
    title?: string
    description?: string
    agenda?: string
    isoDateTime?: string
    duration?: number
    joinPolicy?: string
    waitingRoom?: boolean
    passcode?: string | null
    allowGuests?: boolean
    allowScreenSharing?: boolean
    allowChat?: boolean
    allowCamera?: boolean
    allowMicrophone?: boolean
    isLocked?: boolean
    projectId?: number | null
    taskId?: number | null
  }
) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.update')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const meeting = await prisma.meeting.findUnique({ where: { id } })
    if (!meeting) return { success: false, error: 'Meeting not found' }
    if (meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Forbidden' }
    }

    const updateData: Record<string, any> = {}
    if (data.title !== undefined) updateData.title = sanitizeText(data.title, 255)
    if (data.description !== undefined) updateData.description = data.description ? sanitizeText(data.description, 4000) : null
    if (data.agenda !== undefined) updateData.agenda = data.agenda ? sanitizeText(data.agenda, 4000) : null
    if (data.isoDateTime !== undefined) {
      const dt = new Date(data.isoDateTime)
      if (isNaN(dt.getTime())) return { success: false, error: 'Invalid date/time' }
      updateData.date = dt
      updateData.start_time = dt
    }
    if (data.duration !== undefined) updateData.duration = Number(data.duration)
    if (data.joinPolicy !== undefined) {
      updateData.join_policy = data.joinPolicy === 'INVITED_ONLY' ? 'INVITED_ONLY' : 'ANYONE_WITH_LINK'
    }
    if (data.waitingRoom !== undefined) updateData.waiting_room = Boolean(data.waitingRoom)
    if (data.passcode !== undefined) {
      updateData.passcode = null
      updateData.passcode_hash = data.passcode && data.passcode.trim() ? await hashPasscode(data.passcode.trim()) : null
    }
    if (data.allowGuests !== undefined) updateData.allow_guests = Boolean(data.allowGuests)
    if (data.allowScreenSharing !== undefined) updateData.allow_screen_sharing = Boolean(data.allowScreenSharing)
    if (data.allowChat !== undefined) updateData.allow_chat = Boolean(data.allowChat)
    if (data.allowCamera !== undefined) updateData.allow_camera = Boolean(data.allowCamera)
    if (data.allowMicrophone !== undefined) updateData.allow_microphone = Boolean(data.allowMicrophone)
    if (data.isLocked !== undefined) updateData.is_locked = Boolean(data.isLocked)
    if (data.projectId !== undefined) updateData.project_id = data.projectId
    if (data.taskId !== undefined) updateData.task_id = data.taskId

    const updated = await prisma.meeting.update({ where: { id }, data: updateData })

    await logActivity({
      userId: uid,
      activityType: 'update',
      description: `Updated meeting: ${updated.title}`,
    })

    revalidatePath('/')
    return { success: true, data: sanitizeMeetingForClient(updated) }
  } catch (error: any) {
    console.error('updateMeeting error:', error)
    return { success: false, error: error.message || 'Failed to update meeting' }
  }
}

export async function cancelMeeting(id: number) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.update')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const meeting = await prisma.meeting.findUnique({
      where: { id },
      include: { participants: true },
    })
    if (!meeting) return { success: false, error: 'Meeting not found' }
    if (meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Forbidden' }
    }

    const updated = await prisma.meeting.update({
      where: { id },
      data: { status: 'CANCELLED' },
    })

    if (meeting.room_name) {
      await deleteLiveKitRoom(meeting.room_name)
    }

    const invitedIds = meeting.participants
      .map((p) => p.user_id)
      .filter((id): id is number => typeof id === 'number' && id !== uid)
    const actorName = `${user.firstname || ''} ${user.lastname || ''}`.trim() || 'Host'
    if (invitedIds.length > 0 && meeting.meeting_code) {
      notifyMeetingStatusChange({
        userIds: invitedIds,
        meetingTitle: meeting.title,
        meetingCode: meeting.meeting_code,
        status: 'CANCELLED',
        actorName,
      }).catch(() => {})
    }

    await logActivity({
      userId: uid,
      activityType: 'update',
      description: `Cancelled meeting: ${meeting.title}`,
    })

    revalidatePath('/')
    return { success: true, data: sanitizeMeetingForClient(updated) }
  } catch (error: any) {
    console.error('cancelMeeting error:', error)
    return { success: false, error: error.message || 'Failed to cancel meeting' }
  }
}

export async function deleteMeeting(id: number) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.delete')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const meeting = await prisma.meeting.findUnique({ where: { id } })
    if (!meeting) return { success: false, error: 'Meeting not found' }
    if (meeting.organizer_id !== uid && user.role_id !== 1 && user.role?.name?.toLowerCase() !== 'admin') {
      return { success: false, error: 'Forbidden' }
    }

    if (meeting.room_name) {
      await deleteLiveKitRoom(meeting.room_name)
    }

    await prisma.meeting.delete({ where: { id } })

    await logActivity({
      userId: uid,
      activityType: 'delete',
      description: `Deleted meeting: ${meeting.title}`,
    })

    revalidatePath('/')
    return { success: true, data: { id } }
  } catch (error: any) {
    console.error('deleteMeeting error:', error)
    return { success: false, error: error.message || 'Failed to delete meeting' }
  }
}

export async function updateMeetingStatus(id: number, status: 'SCHEDULED' | 'LIVE' | 'ENDED' | 'CANCELLED') {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.update')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const meeting = await prisma.meeting.findUnique({
      where: { id },
      include: { participants: true },
    })
    if (!meeting) return { success: false, error: 'Meeting not found' }

    const isParticipant = meeting.organizer_id === uid || meeting.participants.some((p) => p.user_id === uid)
    if (!isParticipant && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Forbidden' }
    }

    // Only host/admin can END or CANCEL a meeting
    if ((status === 'ENDED' || status === 'CANCELLED') && meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Only the host can end or cancel this meeting' }
    }

    const now = new Date()
    const updated = await prisma.meeting.update({
      where: { id },
      data: {
        status,
        started_at: status === 'LIVE' && !meeting.started_at ? now : meeting.started_at,
        ended_at: status === 'ENDED' ? now : meeting.ended_at,
      },
    })

    if (status === 'LIVE' && meeting.status !== 'LIVE') {
      await prisma.meetingSession.create({
        data: { meeting_id: id, started_at: now, participant_count: 1 },
      })
    } else if (status === 'ENDED') {
      await prisma.meetingSession.updateMany({
        where: { meeting_id: id, ended_at: null },
        data: { ended_at: now },
      })
      if (meeting.room_name) {
        await deleteLiveKitRoom(meeting.room_name)
      }
    }

    revalidatePath('/')
    return { success: true, data: sanitizeMeetingForClient(updated) }
  } catch (error: any) {
    console.error('updateMeetingStatus error:', error)
    return { success: false, error: error.message || 'Failed to update meeting status' }
  }
}

export async function getMeetingFormData() {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.view')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id
    const isAdmin = user.role_id === 1 || user.role?.name?.toLowerCase() === 'admin' || hasPermission(user, 'projects.view')

    const [users, projects, tasks] = await Promise.all([
      prisma.user.findMany({
        where: { status: { not: 'resign' } },
        select: { id: true, firstname: true, lastname: true, name: true, avatar: true, email: true },
        orderBy: { firstname: 'asc' },
      }),
      prisma.project_list.findMany({
        select: { id: true, name: true },
        where: isAdmin ? undefined : { OR: [{ manager_id: uid }, { members: { some: { user_id: uid } } }] },
        orderBy: { name: 'asc' },
      }),
      prisma.task_list.findMany({
        select: { id: true, task: true, project_id: true },
        orderBy: { task: 'asc' },
      }),
    ])

    return { success: true, data: { users, projects, tasks } }
  } catch (error: any) {
    console.error('getMeetingFormData error:', error)
    return { success: false, error: error.message || 'Failed to fetch form data' }
  }
}

export async function admitParticipant(participantId: number) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.update')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const participant = await prisma.meetingParticipant.findUnique({
      where: { id: participantId },
      include: { meeting: true },
    })

    if (!participant) return { success: false, error: 'Participant not found' }
    if (participant.meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Forbidden' }
    }

    const updated = await prisma.meetingParticipant.update({
      where: { id: participantId },
      data: { status: 'ADMITTED', joined_at: new Date() },
    })

    return { success: true, data: updated }
  } catch (error: any) {
    console.error('admitParticipant error:', error)
    return { success: false, error: error.message || 'Failed to admit participant' }
  }
}

export async function rejectParticipant(participantId: number) {
  try {
    const user = await requireAuth()
    requirePermission(user, 'meetings.update')
    const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

    const participant = await prisma.meetingParticipant.findUnique({
      where: { id: participantId },
      include: { meeting: true },
    })

    if (!participant) return { success: false, error: 'Participant not found' }
    if (participant.meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
      return { success: false, error: 'Forbidden' }
    }

    const updated = await prisma.meetingParticipant.update({
      where: { id: participantId },
      data: { status: 'REJECTED' },
    })

    return { success: true, data: updated }
  } catch (error: any) {
    console.error('rejectParticipant error:', error)
    return { success: false, error: error.message || 'Failed to reject participant' }
  }
}
