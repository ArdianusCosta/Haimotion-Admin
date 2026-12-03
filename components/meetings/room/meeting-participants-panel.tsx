'use client'

import { useParticipants } from '@livekit/components-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Check,
  X,
  Mic,
  MicOff,
  Video,
  VideoOff,
  Hand,
  Lock,
  Unlock,
  VolumeX,
  UserMinus,
  Shield,
  Users,
  Copy,
  Share2,
  Link2,
} from 'lucide-react'
import { toast } from 'sonner'

interface MeetingParticipantsPanelProps {
  meetingCode: string
  meetingTitle?: string
  participantsData: any[]
  isModerator: boolean
  isHost: boolean
  isLocked: boolean
  onRefresh: () => void
  onClose: () => void
}

export function MeetingParticipantsPanel({
  meetingCode,
  meetingTitle,
  participantsData,
  isModerator,
  isHost,
  isLocked,
  onRefresh,
  onClose,
}: MeetingParticipantsPanelProps) {
  const livekitParticipants = useParticipants()

  const meetingUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/meet/${meetingCode}`
      : `/meet/${meetingCode}`

  const handleCopyLink = () => {
    navigator.clipboard.writeText(meetingUrl)
    toast.success('Meeting link copied to clipboard!')
  }

  const handleShareInvite = () => {
    const text = [
      `*HAI Motion Meetings Invitation*`,
      ``,
      meetingTitle ? `*Topic:* ${meetingTitle}` : '',
      `*Meeting ID:* ${meetingCode}`,
      `*Join Meeting:* ${meetingUrl}`,
    ]
      .filter(Boolean)
      .join('\n')
    navigator.clipboard.writeText(text)
    toast.success('Invitation copied! Ready to paste in WhatsApp.')
  }

  const waitingList = participantsData.filter((p) => p.status === 'WAITING')
  const activeList = participantsData.filter((p) => p.status === 'JOINED' || p.status === 'ADMITTED')

  const handleAction = async (action: string, participantId?: number) => {
    try {
      const res = await fetch(`/api/meetings/${meetingCode}/participants`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, participantId }),
      })
      if (res.ok) {
        onRefresh()
      }
    } catch (err) {
      console.error('Participant action error:', err)
    }
  }

  const getLiveKitState = (p: any) => {
    const identity = p.user_id ? `hm-user-${p.user_id}` : `hm-guest-${p.id}`
    const lk = livekitParticipants.find((lp) => lp.identity === identity)
    return {
      isConnected: Boolean(lk),
      isMicOn: lk ? lk.isMicrophoneEnabled : !p.is_muted,
      isCamOn: lk ? lk.isCameraEnabled : false,
    }
  }

  return (
    <aside className="w-80 bg-[#121216] border-l border-zinc-800 flex flex-col h-full shrink-0 text-zinc-100">
      <div className="h-14 px-4 border-b border-zinc-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 font-semibold text-sm">
          <Users className="size-4 text-orange-400" />
          <span>Participants ({activeList.length})</span>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-800 text-zinc-400">
          <X className="size-4" />
        </button>
      </div>

      {/* Share / Invite Link Box */}
      <div className="p-3 border-b border-zinc-800 bg-zinc-900/50 space-y-2 shrink-0">
        <div className="flex items-center justify-between text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5 font-medium text-zinc-300">
            <Link2 className="size-3.5 text-orange-400" />
            Invite Others
          </span>
          <span className="font-mono text-zinc-400">{meetingCode}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 h-8 text-xs border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
            onClick={handleCopyLink}
          >
            <Copy className="size-3.5 mr-1.5" /> Copy Link
          </Button>
          <Button
            size="sm"
            className="flex-1 h-8 text-xs bg-orange-500 hover:bg-orange-600 text-white"
            onClick={handleShareInvite}
          >
            <Share2 className="size-3.5 mr-1.5" /> Share Invite
          </Button>
        </div>
      </div>

      {isModerator && (
        <div className="p-3 border-b border-zinc-800 flex items-center gap-2 bg-zinc-900/40">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 h-8 text-xs border-zinc-700 bg-zinc-900 hover:bg-zinc-800 text-zinc-200"
            onClick={() => handleAction('mute_all')}
          >
            <VolumeX className="size-3.5 mr-1.5" /> Mute All
          </Button>
          <Button
            size="sm"
            variant="outline"
            className={`flex-1 h-8 text-xs border-zinc-700 ${
              isLocked
                ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                : 'bg-zinc-900 hover:bg-zinc-800 text-zinc-200'
            }`}
            onClick={() => handleAction(isLocked ? 'unlock' : 'lock')}
          >
            {isLocked ? <Unlock className="size-3.5 mr-1.5" /> : <Lock className="size-3.5 mr-1.5" />}
            {isLocked ? 'Unlock' : 'Lock'}
          </Button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {/* Waiting Room Section */}
        {isModerator && waitingList.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-400 px-1">
              Waiting Room ({waitingList.length})
            </div>
            <div className="space-y-1.5">
              {waitingList.map((p) => {
                const name = p.user
                  ? `${p.user.firstname || ''} ${p.user.lastname || ''}`.trim()
                  : p.guest_name || 'Guest'
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate text-white">{name}</div>
                      <div className="text-[10px] text-amber-300/80">{p.participant_type || 'GUEST'}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleAction('admit', p.id)}
                        className="size-7 rounded-md bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 flex items-center justify-center"
                        title="Admit"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        onClick={() => handleAction('reject', p.id)}
                        className="size-7 rounded-md bg-red-500/20 hover:bg-red-500/30 text-red-400 flex items-center justify-center"
                        title="Reject"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Active Participants */}
        <div className="space-y-1.5">
          {activeList.map((p) => {
            const name = p.user
              ? `${p.user.firstname || ''} ${p.user.lastname || ''}`.trim()
              : p.guest_name || 'Guest'
            const lk = getLiveKitState(p)
            const isTargetHost = p.role === 'HOST'
            return (
              <div
                key={p.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-zinc-800/60 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-medium truncate text-zinc-100">{name}</span>
                    {p.is_hand_raised && (
                      <Hand className="size-3.5 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div className="flex items-center gap-1 mt-0.5">
                    {isTargetHost && (
                      <Badge className="h-4 px-1.5 text-[9px] bg-orange-500/20 text-orange-400 border-orange-500/30">
                        Host
                      </Badge>
                    )}
                    {p.role === 'CO_HOST' && (
                      <Badge className="h-4 px-1.5 text-[9px] bg-blue-500/20 text-blue-400 border-blue-500/30">
                        Co-Host
                      </Badge>
                    )}
                    <span className="text-[10px] text-zinc-500">
                      {p.user_id ? 'Internal' : 'Guest'}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {lk.isMicOn ? (
                    <Mic className="size-3.5 text-zinc-400" />
                  ) : (
                    <MicOff className="size-3.5 text-red-400" />
                  )}
                  {lk.isCamOn ? (
                    <Video className="size-3.5 text-zinc-400" />
                  ) : (
                    <VideoOff className="size-3.5 text-zinc-600" />
                  )}

                  {isModerator && !isTargetHost && (
                    <div className="flex items-center gap-0.5 ml-1">
                      <button
                        onClick={() => handleAction('mute', p.id)}
                        className="p-1 rounded hover:bg-zinc-700 text-zinc-400 hover:text-white"
                        title="Mute participant"
                      >
                        <MicOff className="size-3" />
                      </button>
                      {isHost && p.user_id && (
                        <button
                          onClick={() =>
                            handleAction(
                              p.role === 'CO_HOST' ? 'demote_participant' : 'promote_cohost',
                              p.id
                            )
                          }
                          className="p-1 rounded hover:bg-zinc-700 text-zinc-400 hover:text-blue-400"
                          title={p.role === 'CO_HOST' ? 'Remove Co-Host' : 'Make Co-Host'}
                        >
                          <Shield className="size-3" />
                        </button>
                      )}
                      <button
                        onClick={() => handleAction('remove', p.id)}
                        className="p-1 rounded hover:bg-zinc-700 text-zinc-400 hover:text-red-400"
                        title="Remove participant"
                      >
                        <UserMinus className="size-3" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </aside>
  )
}
