import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { getUserSession, hasPermission } from '@/lib/auth/authorization'
import { getMeetingByCode, updateMeeting, deleteMeeting } from '@/app/actions/meetings'

async function resolveMeetingByIdOrCode(idOrCode: string) {
  const numericId = /^\d+$/.test(idOrCode) ? parseInt(idOrCode, 10) : null
  if (numericId) {
    return prisma.meeting.findUnique({ where: { id: numericId } })
  }
  return prisma.meeting.findFirst({ where: { meeting_code: idOrCode } })
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  const { meetingCode } = await params
  const meeting = await resolveMeetingByIdOrCode(meetingCode)
  if (!meeting || !meeting.meeting_code) {
    return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
  }
  const res = await getMeetingByCode(meeting.meeting_code)
  if (!res.success) {
    return NextResponse.json({ error: res.error }, { status: 404 })
  }
  return NextResponse.json({ meeting: res.data })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  const user = await getUserSession()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { meetingCode } = await params
  const meeting = await resolveMeetingByIdOrCode(meetingCode)
  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

  const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id
  if (meeting.organizer_id !== uid && !hasPermission(user, 'meetings.delete')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const body = await req.json()
  const res = await updateMeeting(meeting.id, body)
  if (!res.success) {
    return NextResponse.json({ error: res.error }, { status: 400 })
  }
  return NextResponse.json({ meeting: res.data })
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  const user = await getUserSession()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { meetingCode } = await params
  const meeting = await resolveMeetingByIdOrCode(meetingCode)
  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

  const res = await deleteMeeting(meeting.id)
  if (!res.success) {
    const status = res.error === 'Forbidden' ? 403 : 400
    return NextResponse.json({ error: res.error }, { status })
  }
  return NextResponse.json({ success: true })
}
