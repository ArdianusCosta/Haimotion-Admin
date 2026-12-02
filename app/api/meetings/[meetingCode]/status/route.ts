import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession } from '@/lib/auth/authorization'
import { checkRateLimit, getClientIp, verifyTokenHash } from '@/lib/meetings/security'
import { createMeetingAccessToken, type MeetingRole } from '@/lib/meetings/livekit'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const ip = getClientIp(req.headers)
    const rl = checkRateLimit(`meeting-status:${ip}`, 60, 60_000)
    if (!rl.allowed) {
      return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 })
    }

    const { meetingCode } = await params
    const participantIdParam = req.nextUrl.searchParams.get('participantId')
    const sessionToken = req.nextUrl.searchParams.get('sessionToken')

    if (!participantIdParam) {
      return NextResponse.json({ error: 'Participant ID required' }, { status: 400 })
    }

    const participantId = parseInt(participantIdParam, 10)
    if (isNaN(participantId)) {
      return NextResponse.json({ error: 'Invalid participant ID' }, { status: 400 })
    }

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
    })
    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
    }

    if (meeting.status === 'ENDED' || meeting.status === 'CANCELLED') {
      return NextResponse.json({ status: 'MEETING_ENDED', meetingStatus: meeting.status })
    }

    const participant = await prisma.meetingParticipant.findFirst({
      where: { id: participantId, meeting_id: meeting.id },
      include: { user: { select: { id: true, firstname: true, lastname: true, name: true } } },
    })

    if (!participant) {
      return NextResponse.json({ error: 'Participant not found' }, { status: 404 })
    }

    // Verify ownership of this participant record
    if (participant.user_id) {
      const sessionUser = await getUserSession()
      if (!sessionUser || Number(sessionUser.id) !== participant.user_id) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      }
    } else {
      if (!verifyTokenHash(sessionToken, participant.session_token_hash)) {
        return NextResponse.json({ error: 'Invalid session token' }, { status: 401 })
      }
    }

    if (participant.status === 'REJECTED') {
      return NextResponse.json({ status: 'REJECTED' })
    }

    if (participant.status === 'WAITING') {
      return NextResponse.json({ status: 'WAITING' })
    }

    if (participant.status === 'ADMITTED' || participant.status === 'JOINED') {
      if (!meeting.room_name) {
        return NextResponse.json({ error: 'Meeting room not configured' }, { status: 500 })
      }

      const identity = participant.user_id
        ? `hm-user-${participant.user_id}`
        : `hm-guest-${participant.id}`
      const name = participant.user
        ? `${participant.user.firstname || ''} ${participant.user.lastname || ''}`.trim() ||
          participant.user.name ||
          'Team Member'
        : participant.guest_name || `Guest ${participant.id}`

      const role = (participant.role || 'GUEST') as MeetingRole
      const participantType = participant.user_id ? 'INTERNAL' : 'GUEST'

      const { token, serverUrl } = await createMeetingAccessToken({
        roomName: meeting.room_name,
        identity,
        name,
        role,
        participantType,
        participantId: participant.id,
        allowCamera: meeting.allow_camera,
        allowMicrophone: meeting.allow_microphone,
        allowScreenSharing: meeting.allow_screen_sharing,
        allowChat: meeting.allow_chat,
      })

      return NextResponse.json({
        status: participant.status,
        token,
        serverUrl,
        participantRole: role,
        participantType,
        permissions: {
          allowCamera: role === 'HOST' || role === 'CO_HOST' || meeting.allow_camera,
          allowMicrophone: role === 'HOST' || role === 'CO_HOST' || meeting.allow_microphone,
          allowScreenSharing: role === 'HOST' || role === 'CO_HOST' || meeting.allow_screen_sharing,
          allowChat: role === 'HOST' || role === 'CO_HOST' || meeting.allow_chat,
        },
      })
    }

    return NextResponse.json({ status: participant.status })
  } catch (error) {
    console.error('Status polling error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
