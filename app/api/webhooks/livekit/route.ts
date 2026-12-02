import { NextRequest, NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import { receiveLiveKitWebhook } from '@/lib/meetings/livekit'

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text()
    const authHeader = req.headers.get('authorization')

    const event = await receiveLiveKitWebhook(rawBody, authHeader)
    const roomName = event.room?.name

    if (!roomName) {
      return NextResponse.json({ received: true })
    }

    const meeting = await prisma.meeting.findFirst({
      where: { room_name: roomName },
    })

    if (!meeting) {
      return NextResponse.json({ received: true })
    }

    const now = new Date()

    switch (event.event) {
      case 'room_started': {
        if (meeting.status === 'SCHEDULED') {
          await prisma.meeting.update({
            where: { id: meeting.id },
            data: { status: 'LIVE', started_at: meeting.started_at || now },
          })
        }
        await prisma.meetingSession.create({
          data: {
            meeting_id: meeting.id,
            started_at: now,
            participant_count: event.room?.numParticipants || 0,
          },
        })
        break
      }

      case 'room_finished': {
        await prisma.meetingSession.updateMany({
          where: { meeting_id: meeting.id, ended_at: null },
          data: { ended_at: now },
        })
        await prisma.meetingParticipant.updateMany({
          where: { meeting_id: meeting.id, status: 'JOINED' },
          data: { status: 'LEFT', left_at: now },
        })
        break
      }

      case 'participant_joined': {
        const identity = event.participant?.identity || ''
        if (identity.startsWith('hm-user-')) {
          const uid = parseInt(identity.replace('hm-user-', ''), 10)
          if (!isNaN(uid)) {
            await prisma.meetingParticipant.updateMany({
              where: { meeting_id: meeting.id, user_id: uid },
              data: { status: 'JOINED', joined_at: now, left_at: null },
            })
          }
        } else if (identity.startsWith('hm-guest-')) {
          const pid = parseInt(identity.replace('hm-guest-', ''), 10)
          if (!isNaN(pid)) {
            await prisma.meetingParticipant.updateMany({
              where: { id: pid, meeting_id: meeting.id },
              data: { status: 'JOINED', joined_at: now, left_at: null },
            })
          }
        }

        const activeCount = await prisma.meetingParticipant.count({
          where: { meeting_id: meeting.id, status: 'JOINED' },
        })
        const activeSession = await prisma.meetingSession.findFirst({
          where: { meeting_id: meeting.id, ended_at: null },
          orderBy: { started_at: 'desc' },
        })
        if (activeSession && activeCount > activeSession.participant_count) {
          await prisma.meetingSession.update({
            where: { id: activeSession.id },
            data: { participant_count: activeCount },
          })
        }
        break
      }

      case 'participant_left': {
        const identity = event.participant?.identity || ''
        if (identity.startsWith('hm-user-')) {
          const uid = parseInt(identity.replace('hm-user-', ''), 10)
          if (!isNaN(uid)) {
            await prisma.meetingParticipant.updateMany({
              where: { meeting_id: meeting.id, user_id: uid, status: 'JOINED' },
              data: { status: 'LEFT', left_at: now },
            })
          }
        } else if (identity.startsWith('hm-guest-')) {
          const pid = parseInt(identity.replace('hm-guest-', ''), 10)
          if (!isNaN(pid)) {
            await prisma.meetingParticipant.updateMany({
              where: { id: pid, meeting_id: meeting.id, status: 'JOINED' },
              data: { status: 'LEFT', left_at: now },
            })
          }
        }
        break
      }
    }

    return NextResponse.json({ received: true })
  } catch (error: any) {
    console.error('[LiveKit Webhook] Verification or processing failed:', error?.message || error)
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 })
  }
}
