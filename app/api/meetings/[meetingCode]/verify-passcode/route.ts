import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import {
  checkRateLimit,
  getClientIp,
  verifyMeetingPasscode,
} from '@/lib/meetings/security'

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ meetingCode: string }> }
) {
  try {
    const ip = getClientIp(req.headers)
    const rl = checkRateLimit(`verify-passcode:${ip}`, 15, 60_000)
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Too many passcode attempts. Please wait a moment.' },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfterSeconds) } }
      )
    }

    const { meetingCode } = await params
    const { passcode } = await req.json()

    const meeting = await prisma.meeting.findFirst({
      where: { meeting_code: meetingCode },
      select: { id: true, status: true, passcode: true, passcode_hash: true },
    })

    if (!meeting) {
      return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })
    }
    if (meeting.status === 'CANCELLED' || meeting.status === 'ENDED') {
      return NextResponse.json({ error: `This meeting has ${meeting.status.toLowerCase()}` }, { status: 410 })
    }

    const valid = await verifyMeetingPasscode(passcode, meeting)
    if (!valid) {
      return NextResponse.json({ valid: false, error: 'Invalid passcode' }, { status: 403 })
    }

    return NextResponse.json({ valid: true })
  } catch (error) {
    console.error('verify-passcode error:', error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
