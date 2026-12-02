import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession } from '@/lib/auth/authorization'
import { checkRateLimit, getClientIp, sanitizeText, verifyTokenHash } from '@/lib/meetings/security'

async function resolveChatParticipant(
  meetingId: number,
  participantId?: number | null,
  sessionToken?: string | null
) {
  const user = await getUserSession()
  if (user) {
    const uid = Number(user.id)
    const p = await prisma.meetingParticipant.findFirst({
      where: { meeting_id: meetingId, user_id: uid },
    })
    if (p && p.status !== 'REJECTED') {
      const name = `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.name || 'Team Member'
      return { participant: p, senderId: uid, senderName: name, senderType: 'INTERNAL' as const }
    }
  }

  if (participantId && sessionToken) {
    const p = await prisma.meetingParticipant.findFirst({
      where: { id: Number(participantId), meeting_id: meetingId, user_id: null },
    })
    if (
      p &&
      p.status !== 'REJECTED' &&
      p.status !== 'WAITING' &&
      verifyTokenHash(sessionToken, p.session_token_hash)
    ) {
      return {
        participant: p,
        senderId: null,
        senderName: p.guest_name || `Guest ${p.id}`,
        senderType: 'GUEST' as const,
      }
    }
  }

  return null
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const { meetingCode } = await params
    const participantIdParam = req.nextUrl.searchParams.get('participantId')
    const sessionToken = req.nextUrl.searchParams.get('sessionToken')

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
    })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    const resolved = await resolveChatParticipant(
      meeting.id,
      participantIdParam ? parseInt(participantIdParam, 10) : null,
      sessionToken
    )
    if (!resolved) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const messages = await prisma.meetingMessage.findMany({
      where: { meeting_id: meeting.id },
      orderBy: { created_at: 'asc' },
      take: 200,
    })

    return NextResponse.json({ messages })
  } catch (error) {
    console.error('GET meeting messages error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const ip = getClientIp(req.headers)
    const rl = checkRateLimit(`meeting-chat:${ip}`, 60, 60_000)
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Too many messages. Slow down.' }, { status: 429 })
    }

    const { meetingCode } = await params
    const { participantId, sessionToken, message } = await req.json()

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
    })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    if (meeting.status === 'ENDED' || meeting.status === 'CANCELLED') {
      return NextResponse.json({ error: 'Meeting is no longer active' }, { status: 410 })
    }

    const resolved = await resolveChatParticipant(meeting.id, participantId, sessionToken)
    if (!resolved) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const isModerator =
      resolved.participant.role === 'HOST' || resolved.participant.role === 'CO_HOST'
    if (!meeting.allow_chat && !isModerator) {
      return NextResponse.json({ error: 'Chat is disabled for this meeting' }, { status: 403 })
    }

    const cleanMessage = sanitizeText(message || '', 2000)
    if (!cleanMessage) {
      return NextResponse.json({ error: 'Message cannot be empty' }, { status: 400 })
    }

    const created = await prisma.meetingMessage.create({
      data: {
        meeting_id: meeting.id,
        sender_id: resolved.senderId,
        participant_id: resolved.participant.id,
        sender_name: resolved.senderName,
        sender_type: resolved.senderType,
        message: cleanMessage,
      },
    })

    return NextResponse.json({ message: created }, { status: 201 })
  } catch (error) {
    console.error('POST meeting message error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
