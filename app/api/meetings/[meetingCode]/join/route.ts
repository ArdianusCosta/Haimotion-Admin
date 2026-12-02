import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession } from '@/lib/auth/authorization'
import {
  checkRateLimit,
  getClientIp,
  verifyMeetingPasscode,
  isPublicLinkPolicy,
  generateTokenPair,
  hashToken,
  sanitizeText,
} from '@/lib/meetings/security'
import { createMeetingAccessToken, type MeetingRole } from '@/lib/meetings/livekit'
import { notifyHostWaitingRoomRequest } from '@/lib/meetings/notifications'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const ip = getClientIp(req.headers)
    const rl = checkRateLimit(`meeting-join:${ip}`, 30, 60_000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many join attempts. Please try again shortly.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      )
    }

    const { meetingCode } = await params
    const body = await req.json().catch(() => ({}))
    const { guestName, guestEmail, passcode, inviteToken } = body

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
      include: {
        participants: true,
        invitations: true,
        organizer: { select: { id: true, firstname: true, lastname: true } },
      },
    })

    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
    }

    if (meeting.status === 'CANCELLED') {
      return NextResponse.json({ error: 'This meeting has been cancelled' }, { status: 410 })
    }
    if (meeting.status === 'ENDED') {
      return NextResponse.json({ error: 'This meeting has already ended' }, { status: 410 })
    }
    if (!meeting.room_name) {
      return NextResponse.json({ error: 'Meeting room not configured' }, { status: 500 })
    }

    // Check authenticated internal user
    const authenticatedUser = await getUserSession()

    // Verify passcode (host bypasses passcode)
    const isOrganizer = Boolean(
      authenticatedUser && Number(authenticatedUser.id) === meeting.organizer_id
    )
    if (!isOrganizer) {
      const passcodeOk = await verifyMeetingPasscode(passcode, meeting)
      if (!passcodeOk) {
        return NextResponse.json({ error: 'Invalid meeting passcode' }, { status: 403 })
      }
    }

    // Lock check (host & already-admitted participants can still enter)
    if (meeting.is_locked && !isOrganizer) {
      const uid = authenticatedUser ? Number(authenticatedUser.id) : null
      const existingInternal = uid
        ? meeting.participants.find((p) => p.user_id === uid && (p.status === 'ADMITTED' || p.status === 'JOINED'))
        : null
      if (!existingInternal) {
        return NextResponse.json(
          { error: 'This meeting is currently locked by the host' },
          { status: 403 }
        )
      }
    }

    let participantIdentity: string
    let participantName: string
    let participantType: 'INTERNAL' | 'GUEST' = 'INTERNAL'
    let participantRole: MeetingRole = 'PARTICIPANT'
    let requiresWaitingRoom = false
    let participantId: number
    let guestSessionToken: string | undefined

    if (authenticatedUser) {
      const uid = Number(authenticatedUser.id)
      participantIdentity = `hm-user-${uid}`
      participantName =
        `${authenticatedUser.firstname || ''} ${authenticatedUser.lastname || ''}`.trim() ||
        authenticatedUser.name ||
        'Team Member'
      participantType = 'INTERNAL'

      const existing = meeting.participants.find((p) => p.user_id === uid)

      if (isOrganizer) {
        participantRole = 'HOST'
      } else if (existing?.role === 'CO_HOST') {
        participantRole = 'CO_HOST'
      } else {
        participantRole = 'PARTICIPANT'
      }

      if (!isOrganizer && meeting.join_policy === 'INVITED_ONLY' && !existing) {
        return NextResponse.json(
          { error: 'You are not invited to this meeting' },
          { status: 403 }
        )
      }

      const isModerator = participantRole === 'HOST' || participantRole === 'CO_HOST'
      if (!isModerator && meeting.waiting_room) {
        requiresWaitingRoom = true
      }

      if (!existing) {
        const created = await prisma.meetingParticipant.create({
          data: {
            meeting_id: meeting.id,
            user_id: uid,
            participant_type: 'INTERNAL',
            role: participantRole,
            status: requiresWaitingRoom ? 'WAITING' : 'JOINED',
            joined_at: requiresWaitingRoom ? null : new Date(),
          },
        })
        participantId = created.id
      } else {
        participantId = existing.id
        if (existing.status === 'REJECTED') {
          return NextResponse.json(
            { error: 'You have been removed or declined from this meeting' },
            { status: 403 }
          )
        }
        if (existing.status === 'ADMITTED' || existing.status === 'JOINED' || isModerator) {
          requiresWaitingRoom = false
        } else if (existing.status === 'WAITING') {
          requiresWaitingRoom = true
        }

        await prisma.meetingParticipant.update({
          where: { id: existing.id },
          data: {
            status: requiresWaitingRoom ? 'WAITING' : 'JOINED',
            joined_at: requiresWaitingRoom ? null : new Date(),
            left_at: null,
          },
        })
      }
    } else {
      // EXTERNAL GUEST FLOW
      if (!meeting.allow_guests) {
        return NextResponse.json(
          { error: 'Guest access is disabled for this meeting. Please sign in.' },
          { status: 403 }
        )
      }

      const cleanName = sanitizeText(guestName || '', 100)
      if (!cleanName) {
        return NextResponse.json({ error: 'Please enter your display name' }, { status: 400 })
      }

      const cleanEmail = guestEmail ? sanitizeText(guestEmail, 255).toLowerCase() : null

      // Enforce INVITED_ONLY for guests via invitation token or invited email
      if (!isPublicLinkPolicy(meeting.join_policy)) {
        let validInvite = null
        if (inviteToken) {
          const tokenHash = hashToken(String(inviteToken))
          validInvite = meeting.invitations.find(
            (inv) =>
              inv.invitation_token_hash === tokenHash &&
              inv.status !== 'REVOKED' &&
              new Date(inv.expires_at) > new Date()
          )
        } else if (cleanEmail) {
          validInvite = meeting.invitations.find(
            (inv) =>
              inv.email.toLowerCase() === cleanEmail &&
              inv.status !== 'REVOKED' &&
              new Date(inv.expires_at) > new Date()
          )
        }

        if (!validInvite) {
          return NextResponse.json(
            { error: 'This meeting is for invited participants only. Please use your invitation link.' },
            { status: 403 }
          )
        }

        await prisma.meetingInvitation.update({
          where: { id: validInvite.id },
          data: { status: 'ACCEPTED' },
        })
      }

      participantName = cleanName
      participantType = 'GUEST'
      participantRole = 'GUEST'
      requiresWaitingRoom = meeting.waiting_room

      const { rawToken, tokenHash } = generateTokenPair()
      guestSessionToken = rawToken

      const created = await prisma.meetingParticipant.create({
        data: {
          meeting_id: meeting.id,
          user_id: null,
          guest_name: participantName,
          guest_email: cleanEmail,
          participant_type: 'GUEST',
          role: 'GUEST',
          status: requiresWaitingRoom ? 'WAITING' : 'JOINED',
          session_token_hash: tokenHash,
          joined_at: requiresWaitingRoom ? null : new Date(),
        },
      })
      participantId = created.id
      participantIdentity = `hm-guest-${participantId}`
    }

    if (requiresWaitingRoom) {
      notifyHostWaitingRoomRequest({
        hostUserId: meeting.organizer_id,
        meetingCode: meeting.meeting_code || meetingCode,
        meetingTitle: meeting.title,
        participantId,
        guestName: participantName,
      }).catch(() => {})

      return NextResponse.json({
        requiresWaitingRoom: true,
        participantId,
        sessionToken: guestSessionToken,
        meetingTitle: meeting.title,
      })
    }

    const { token, serverUrl } = await createMeetingAccessToken({
      roomName: meeting.room_name,
      identity: participantIdentity,
      name: participantName,
      role: participantRole,
      participantType,
      participantId,
      allowCamera: meeting.allow_camera,
      allowMicrophone: meeting.allow_microphone,
      allowScreenSharing: meeting.allow_screen_sharing,
      allowChat: meeting.allow_chat,
    })

    // Transition meeting to LIVE if SCHEDULED
    if (meeting.status === 'SCHEDULED') {
      const now = new Date()
      await prisma.meeting.update({
        where: { id: meeting.id },
        data: { status: 'LIVE', started_at: meeting.started_at || now },
      })
      await prisma.meetingSession.create({
        data: { meeting_id: meeting.id, started_at: now, participant_count: 1 },
      })
    }

    return NextResponse.json({
      token,
      serverUrl,
      roomName: meeting.room_name,
      participantId,
      participantRole,
      participantType,
      sessionToken: guestSessionToken,
      requiresWaitingRoom: false,
      permissions: {
        allowCamera: participantRole === 'HOST' || participantRole === 'CO_HOST' || meeting.allow_camera,
        allowMicrophone: participantRole === 'HOST' || participantRole === 'CO_HOST' || meeting.allow_microphone,
        allowScreenSharing: participantRole === 'HOST' || participantRole === 'CO_HOST' || meeting.allow_screen_sharing,
        allowChat: participantRole === 'HOST' || participantRole === 'CO_HOST' || meeting.allow_chat,
      },
    })
  } catch (error: any) {
    console.error('Meeting join error:', error)
    return NextResponse.json({ error: error?.message || 'Internal Server Error' }, { status: 500 })
  }
}
