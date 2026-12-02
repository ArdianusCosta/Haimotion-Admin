import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession, hasPermission } from '@/lib/auth/authorization'
import { updateMeetingStatus } from '@/app/actions/meetings'

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  const user = await getUserSession()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { meetingCode } = await params
  const meeting = /^\d+$/.test(meetingCode)
    ? await prisma.meeting.findUnique({ where: { id: parseInt(meetingCode, 10) } })
    : await prisma.meeting.findFirst({ where: { meeting_code: meetingCode } })

  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id
  if (meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
    return NextResponse.json({ error: 'Only the host can end this meeting' }, { status: 403 })
  }

  const res = await updateMeetingStatus(meeting.id, 'ENDED')
  if (!res.success) return NextResponse.json({ error: res.error }, { status: 400 })
  return NextResponse.json({ meeting: res.data })
}
