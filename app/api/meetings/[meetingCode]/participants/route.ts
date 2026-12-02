import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession, hasPermission } from '@/lib/auth/authorization'
import { verifyTokenHash } from '@/lib/meetings/security'
import {
  muteLiveKitParticipant,
  removeLiveKitParticipant,
} from '@/lib/meetings/livekit'

async function verifyParticipantAccess(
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
    return { user, participant: p, uid }
  }
  if (participantId && sessionToken) {
    const p = await prisma.meetingParticipant.findFirst({
      where: { id: Number(participantId), meeting_id: meetingId, user_id: null },
    })
    if (p && verifyTokenHash(sessionToken, p.session_token_hash)) {
      return { user: null, participant: p, uid: null }
    }
  }
  return { user: null, participant: null, uid: null }
}

// GET /api/meetings/[meetingCode]/participants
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
      include: {
        participants: {
          select: {
            id: true,
            meeting_id: true,
            user_id: true,
            guest_name: true,
            guest_email: true,
            participant_type: true,
            role: true,
            status: true,
            is_hand_raised: true,
            is_muted: true,
            joined_at: true,
            left_at: true,
            created_at: true,
            user: {
              select: { id: true, firstname: true, lastname: true, name: true, avatar: true },
            },
          },
          orderBy: { created_at: 'asc' },
        },
      },
    })

    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
    }

    const access = await verifyParticipantAccess(
      meeting.id,
      participantIdParam ? parseInt(participantIdParam, 10) : null,
      sessionToken
    )

    const isModerator = Boolean(
      access.uid &&
        (meeting.organizer_id === access.uid ||
          (access.user && hasPermission(access.user, 'meetings.delete')) ||
          meeting.participants.some(
            (p) => p.user_id === access.uid && (p.role === 'HOST' || p.role === 'CO_HOST')
          ))
    )

    if (!isModerator && !access.participant) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    // Non-moderators only see active/admitted participants, not waiting room or guest emails
    const visibleParticipants = isModerator
      ? meeting.participants
      : meeting.participants
          .filter((p) => p.status === 'JOINED' || p.status === 'ADMITTED')
          .map(({ guest_email: _ge, ...rest }) => rest)

    return NextResponse.json({
      participants: visibleParticipants,
      isLocked: meeting.is_locked,
      meetingStatus: meeting.status,
    })
  } catch (error) {
    console.error('GET participants error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

// POST /api/meetings/[meetingCode]/participants — raise/lower hand
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const { meetingCode } = await params
    const { participantId, sessionToken, isHandRaised } = await req.json()

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
    })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    const access = await verifyParticipantAccess(meeting.id, participantId, sessionToken)
    if (!access.participant) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const updated = await prisma.meetingParticipant.update({
      where: { id: access.participant.id },
      data: { is_hand_raised: Boolean(isHandRaised) },
    })

    return NextResponse.json({ participant: updated })
  } catch (error) {
    console.error('POST participants error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

// PATCH /api/meetings/[meetingCode]/participants — host/co-host moderation
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const user = await getUserSession()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const uid = Number(user.id)

    const { meetingCode } = await params
    const { participantId, action } = await req.json()

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
      include: { participants: true },
    })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    const isModerator =
      meeting.organizer_id === uid ||
      hasPermission(user, 'meetings.delete') ||
      meeting.participants.some(
        (p) => p.user_id === uid && (p.role === 'HOST' || p.role === 'CO_HOST')
      )

    if (!isModerator) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    if (action === 'lock' || action === 'unlock') {
      const updated = await prisma.meeting.update({
        where: { id: meeting.id },
        data: { is_locked: action === 'lock' },
      })
      return NextResponse.json({ isLocked: updated.is_locked })
    }

    if (action === 'mute_all') {
      const targets = meeting.participants.filter(
        (p) => p.role !== 'HOST' && (p.status === 'JOINED' || p.status === 'ADMITTED')
      )
      if (meeting.room_name) {
        await Promise.allSettled(
          targets.map((p) => {
            const identity = p.user_id ? `hm-user-${p.user_id}` : `hm-guest-${p.id}`
            return muteLiveKitParticipant(meeting.room_name!, identity, true)
          })
        )
      }
      await prisma.meetingParticipant.updateMany({
        where: { meeting_id: meeting.id, role: { not: 'HOST' } },
        data: { is_muted: true },
      })
      return NextResponse.json({ success: true })
    }

    if (!participantId) {
      return NextResponse.json({ error: 'participantId is required' }, { status: 400 })
    }

    const target = meeting.participants.find((p) => p.id === Number(participantId))
    if (!target) {
      return NextResponse.json({ error: 'Participant not found' }, { status: 404 })
    }

    const targetIdentity = target.user_id ? `hm-user-${target.user_id}` : `hm-guest-${target.id}`

    if (action === 'admit') {
      const updated = await prisma.meetingParticipant.update({
        where: { id: target.id },
        data: { status: 'ADMITTED', joined_at: new Date() },
      })
      return NextResponse.json({ participant: updated })
    }

    if (action === 'reject' || action === 'remove') {
      if (target.role === 'HOST') {
        return NextResponse.json({ error: 'Cannot remove the host' }, { status: 400 })
      }
      if (meeting.room_name && action === 'remove') {
        await removeLiveKitParticipant(meeting.room_name, targetIdentity)
      }
      const updated = await prisma.meetingParticipant.update({
        where: { id: target.id },
        data: { status: 'REJECTED', left_at: new Date() },
      })
      return NextResponse.json({ participant: updated })
    }

    if (action === 'mute') {
      if (meeting.room_name) {
        await muteLiveKitParticipant(meeting.room_name, targetIdentity, true)
      }
      const updated = await prisma.meetingParticipant.update({
        where: { id: target.id },
        data: { is_muted: true },
      })
      return NextResponse.json({ participant: updated })
    }

    if (action === 'promote_cohost' || action === 'demote_participant') {
      if (meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
        return NextResponse.json({ error: 'Only the host can change roles' }, { status: 403 })
      }
      if (!target.user_id) {
        return NextResponse.json({ error: 'Only internal users can be Co-Host' }, { status: 400 })
      }
      const updated = await prisma.meetingParticipant.update({
        where: { id: target.id },
        data: { role: action === 'promote_cohost' ? 'CO_HOST' : 'PARTICIPANT' },
      })
      return NextResponse.json({ participant: updated })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
  } catch (error) {
    console.error('PATCH participants error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}

// DELETE /api/meetings/[meetingCode]/participants — participant leaves cleanly
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const { meetingCode } = await params
    const participantIdParam = req.nextUrl.searchParams.get('participantId')
    const sessionToken = req.nextUrl.searchParams.get('sessionToken')

    const meeting = await prisma.meeting.findFirst({ where: { meeting_code: meetingCode } })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    const access = await verifyParticipantAccess(
      meeting.id,
      participantIdParam ? parseInt(participantIdParam, 10) : null,
      sessionToken
    )
    if (!access.participant) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    await prisma.meetingParticipant.update({
      where: { id: access.participant.id },
      data: { status: 'LEFT', left_at: new Date(), is_hand_raised: false },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE participants error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
