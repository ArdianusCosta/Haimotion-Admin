import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession, hasPermission } from '@/lib/auth/authorization'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const user = await getUserSession()
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const uid = Number(user.id)
    const { meetingCode } = await params
    const { participantId, action } = await req.json()

    if (!participantId || !['admit', 'reject'].includes(action)) {
      return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 })
    }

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

    const updated = await prisma.meetingParticipant.update({
      where: { id: Number(participantId) },
      data:
        action === 'admit'
          ? { status: 'ADMITTED', joined_at: new Date() }
          : { status: 'REJECTED' },
    })

    return NextResponse.json({ participant: updated })
  } catch (error) {
    console.error('POST admit error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
