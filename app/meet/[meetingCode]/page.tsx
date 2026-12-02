import { getMeetingByCode } from '@/app/actions/meetings'
import MeetPageClient from './meet-client'
import { AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function MeetPage({
  params,
  searchParams,
}: {
  params: Promise<{ meetingCode: string }>
  searchParams: Promise<{ invite?: string }>
}) {
  const { meetingCode } = await params
  const { invite } = await searchParams
  const res = await getMeetingByCode(meetingCode)

  if (!res.success || !res.data) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0a0a0c] text-zinc-100">
        <div className="size-16 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mb-6 border border-red-500/20">
          <AlertCircle className="size-8" />
        </div>
        <h1 className="text-2xl font-bold mb-2">Meeting Not Found</h1>
        <p className="text-zinc-400 mb-8 max-w-md text-sm">
          We couldn&apos;t find a meeting with ID &ldquo;{meetingCode}&rdquo;. Please verify the meeting link and try again.
        </p>
        <Button asChild className="bg-orange-500 hover:bg-orange-600 text-white">
          <Link href="/">Return to Home</Link>
        </Button>
      </div>
    )
  }

  const meeting = res.data

  if (meeting.status === 'CANCELLED' || meeting.status === 'ENDED') {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[#0a0a0c] text-zinc-100">
        <div className="size-16 rounded-full bg-zinc-800 text-zinc-400 flex items-center justify-center mb-6 border border-zinc-700">
          <AlertCircle className="size-8" />
        </div>
        <h1 className="text-2xl font-bold mb-2">
          Meeting {meeting.status === 'ENDED' ? 'Ended' : 'Cancelled'}
        </h1>
        <p className="text-zinc-400 mb-8 max-w-md text-sm">
          This meeting ({meeting.meeting_code}) has been {meeting.status.toLowerCase()} and is no longer active.
        </p>
        <Button asChild className="bg-orange-500 hover:bg-orange-600 text-white">
          <Link href="/">Return to Home</Link>
        </Button>
      </div>
    )
  }

  return <MeetPageClient meetingCode={meetingCode} meeting={meeting} inviteToken={invite} />
}
