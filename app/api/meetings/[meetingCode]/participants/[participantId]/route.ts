import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession, hasPermission } from '@/lib/auth/authorization'
import { removeLiveKitParticipant } from '@/lib/meetings/livekit'

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string; participantId: string }> }
) {
  try {
    const user = await getUserSession()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const uid = Number(user.id)

    const { meetingCode, participantId } = await params
    const pid = parseInt(participantId, 10)
    if (isNaN(pid)) return NextResponse.json({ error: 'Invalid participant ID' }, { status: 400 })

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
      include: { participants: true },
    })
    if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

    const isModerator =
      meeting.organizer_id === uid ||
      hasPermission(user, 'meetings.delete') ||
      meeting.participants.some((p) => p.user_id === uid && (p.role === 'HOST' || p.role === 'CO_HOST'))

    if (!isModerator) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
    }

    const target = meeting.participants.find((p) => p.id === pid)
    if (!target) return NextResponse.json({ error: 'Participant not found' }, { status: 404 })
    if (target.role === 'HOST') {
      return NextResponse.json({ error: 'Cannot remove host' }, { status: 400 })
    }

    if (meeting.room_name) {
      const identity = target.user_id ? `hm-user-${target.user_id}` : `hm-guest-${target.id}`
      await removeLiveKitParticipant(meeting.room_name, identity)
    }

    await prisma.meetingParticipant.update({
      where: { id: pid },
      data: { status: 'REJECTED', left_at: new Date() },
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('DELETE participantId error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
