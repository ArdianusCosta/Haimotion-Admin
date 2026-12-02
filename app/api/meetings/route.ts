import { NextRequest, NextResponse } from 'next/server'
import { getMeetings, createMeeting } from '@/app/actions/meetings'

export async function GET() {
  const res = await getMeetings()
  if (!res.success) {
    const status = res.error === 'Unauthorized' ? 401 : res.error?.startsWith('Forbidden') ? 403 : 400
    return NextResponse.json({ error: res.error }, { status })
  }
  return NextResponse.json({ meetings: res.data })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const res = await createMeeting(body)
    if (!res.success) {
      const status = res.error === 'Unauthorized' ? 401 : res.error?.startsWith('Forbidden') ? 403 : 400
      return NextResponse.json({ error: res.error }, { status })
    }
    return NextResponse.json({ meeting: res.data }, { status: 201 })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Invalid request' }, { status: 400 })
  }
}
