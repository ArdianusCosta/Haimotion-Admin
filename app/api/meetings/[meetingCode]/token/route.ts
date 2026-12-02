import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession } from '@/lib/auth/authorization'
import { verifyTokenHash } from '@/lib/meetings/security'
import { createMeetingAccessToken, type MeetingRole } from '@/lib/meetings/livekit'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const { meetingCode } = await params
    const body = await req.json().catch(() => ({}))
    const { participantId, sessionToken } = body

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
    })
    if (!meeting || !meeting.room_name) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
    }
    if (meeting.status === 'CANCELLED' || meeting.status === 'ENDED') {
      return NextResponse.json({ error: 'Meeting is no longer active' }, { status: 410 })
    }

    const user = await getUserSession()

    let participant = null
    if (user) {
      const uid = Number(user.id)
      participant = await prisma.meetingParticipant.findFirst({
        where: { meeting_id: meeting.id, user_id: uid },
        include: { user: { select: { firstname: true, lastname: true, name: true } } },
      })
    } else if (participantId && sessionToken) {
      participant = await prisma.meetingParticipant.findFirst({
        where: { id: Number(participantId), meeting_id: meeting.id, user_id: null },
      })
      if (!participant || !verifyTokenHash(sessionToken, participant.session_token_hash)) {
        return NextResponse.json({ error: 'Invalid session token' }, { status: 401 })
      }
    }

    if (!participant || (participant.status !== 'ADMITTED' && participant.status !== 'JOINED')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const identity = participant.user_id
      ? `hm-user-${participant.user_id}`
      : `hm-guest-${participant.id}`
    const name = user
      ? `${user.firstname || ''} ${user.lastname || ''}`.trim() ||
        user.name ||
        'Team Member'
      : participant.guest_name || `Guest ${participant.id}`

    const role = (participant.role || 'PARTICIPANT') as MeetingRole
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

    return NextResponse.json({ token, serverUrl, roomName: meeting.room_name })
  } catch (error) {
    console.error('Token refresh error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
