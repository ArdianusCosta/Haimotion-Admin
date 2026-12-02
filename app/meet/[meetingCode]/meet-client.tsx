'use client'

import { useState } from 'react'
import { MeetingRoom, type MeetingJoinParams } from '@/components/meetings/meeting-room'
import { MeetingPrejoin } from '@/components/meetings/meeting-prejoin'

export default function MeetPageClient({
  meetingCode,
  meeting,
  inviteToken,
}: {
  meetingCode: string
  meeting: any
  inviteToken?: string
}) {
  const [joinParams, setJoinParams] = useState<MeetingJoinParams | null>(null)

  if (joinParams) {
    return (
      <MeetingRoom
        meeting={meeting}
        joinParams={joinParams}
        onLeave={() => setJoinParams(null)}
      />
    )
  }

  return (
    <MeetingPrejoin
      meeting={meeting}
      inviteToken={inviteToken}
      onJoin={(params) => setJoinParams(params)}
    />
  )
}
