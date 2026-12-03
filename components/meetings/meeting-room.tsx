'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createPortal } from 'react-dom'
import {
  LiveKitRoom,
  RoomAudioRenderer,
  VideoTrack,
  useTracks,
  useParticipants,
  useLocalParticipant,
  useConnectionState,
  isTrackReference,
} from '@livekit/components-react'
import { Track, ConnectionState, VideoPresets } from 'livekit-client'
import '@livekit/components-styles'
import {
  Loader2,
  PhoneOff,
  ShieldCheck,
  Copy,
  Maximize,
  Minimize,
  Users,
  MessageSquare,
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Hand,
  Settings,
  Power,
  Wifi,
  WifiOff,
  Clock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { MeetingParticipantsPanel } from './room/meeting-participants-panel'
import { MeetingChatPanel } from './room/meeting-chat-panel'
import { MeetingSettingsDialog } from './room/meeting-settings-dialog'

export interface MeetingJoinParams {
  guestName?: string
  guestEmail?: string
  passcode?: string
  inviteToken?: string
  audioEnabled?: boolean
  videoEnabled?: boolean
}

interface MeetingRoomProps {
  meeting: any
  joinParams?: MeetingJoinParams
  onLeave: () => void
}

function formatDurationSeconds(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function ParticipantTile({
  participant,
  cameraTrack,
  isRaisedHand,
  compact = false,
  mirrorLocalVideo = false,
}: {
  participant: any
  cameraTrack?: any
  isRaisedHand?: boolean
  compact?: boolean
  mirrorLocalVideo?: boolean
}) {
  const hasVideo = cameraTrack && isTrackReference(cameraTrack) && !cameraTrack.publication?.isMuted
  const isSpeaking = participant.isSpeaking
  const isMicOn = participant.isMicrophoneEnabled
  const displayName = participant.name || participant.identity || 'Participant'
  const initials = displayName
    .split(' ')
    .map((w: string) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  let metaRole = 'PARTICIPANT'
  let metaType = 'INTERNAL'
  try {
    if (participant.metadata) {
      const parsed = JSON.parse(participant.metadata)
      if (parsed.role) metaRole = parsed.role
      if (parsed.participantType) metaType = parsed.participantType
    }
  } catch {
    // ignore
  }

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-[#16161b] border transition-all flex items-center justify-center ${
        isSpeaking ? 'border-orange-500 ring-2 ring-orange-500/40' : 'border-zinc-800/90'
      } ${compact ? 'h-32 w-52 shrink-0' : 'w-full h-full min-h-[180px]'}`}
    >
      {hasVideo ? (
        <VideoTrack
          trackRef={cameraTrack}
          className="w-full h-full object-cover"
          style={
            participant.isLocal
              ? { transform: mirrorLocalVideo ? 'scaleX(-1)' : 'none' }
              : undefined
          }
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2">
          <div
            className={`${
              compact ? 'size-11 text-sm' : 'size-16 text-xl'
            } rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center font-semibold text-zinc-200`}
          >
            {initials || '?'}
          </div>
        </div>
      )}

      {/* Top badges */}
      <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5">
        {metaRole === 'HOST' && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-orange-500 text-white shadow">
            Host
          </span>
        )}
        {metaRole === 'CO_HOST' && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-blue-600 text-white shadow">
            Co-Host
          </span>
        )}
        {metaType === 'GUEST' && (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-zinc-900/80 text-zinc-300 border border-zinc-700">
            Guest
          </span>
        )}
      </div>

      {isRaisedHand && (
        <div className="absolute top-2.5 right-2.5 size-7 rounded-full bg-amber-500 text-black flex items-center justify-center shadow-lg">
          <Hand className="size-3.5" />
        </div>
      )}

      {/* Bottom Name & Mic Indicator */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
        <div className="bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-medium text-white truncate max-w-[80%] border border-white/10">
          {displayName}
          {participant.isLocal ? ' (You)' : ''}
        </div>
        <div
          className={`size-6 rounded-full flex items-center justify-center backdrop-blur-md ${
            isMicOn ? 'bg-black/60 text-zinc-200' : 'bg-red-500/90 text-white'
          }`}
        >
          {isMicOn ? <Mic className="size-3" /> : <MicOff className="size-3" />}
        </div>
      </div>
    </div>
  )
}

function ActiveRoomContent({
  meeting,
  participantId,
  sessionToken,
  participantRole,
  permissions,
  onLeave,
  onEndMeeting,
}: {
  meeting: any
  participantId: number | null
  sessionToken?: string
  participantRole: string
  permissions: {
    allowCamera: boolean
    allowMicrophone: boolean
    allowScreenSharing: boolean
    allowChat: boolean
  }
  onLeave: () => void
  onEndMeeting: () => void
}) {
  const connectionState = useConnectionState()
  const participants = useParticipants()
  const { localParticipant } = useLocalParticipant()

  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )

  const [sidebar, setSidebar] = useState<'none' | 'participants' | 'chat'>('none')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mirrorLocalVideo, setMirrorLocalVideo] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isHandRaised, setIsHandRaised] = useState(false)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [participantsData, setParticipantsData] = useState<any[]>([])
  const [isLocked, setIsLocked] = useState(Boolean(meeting.is_locked))

  const isHost = participantRole === 'HOST'
  const isModerator = participantRole === 'HOST' || participantRole === 'CO_HOST'

  // Live duration timer
  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [])

  // Fetch participants & waiting room status periodically
  const fetchParticipants = useCallback(async () => {
    try {
      const qs = new URLSearchParams()
      if (participantId) qs.set('participantId', String(participantId))
      if (sessionToken) qs.set('sessionToken', sessionToken)

      const res = await fetch(`/api/meetings/${meeting.meeting_code}/participants?${qs.toString()}`)
      if (!res.ok) return
      const data = await res.json()
      if (data.meetingStatus === 'ENDED' || data.meetingStatus === 'CANCELLED') {
        toast.info('This meeting was ended by the host')
        onLeave()
        return
      }
      if (Array.isArray(data.participants)) {
        setParticipantsData(data.participants)
      }
      if (typeof data.isLocked === 'boolean') {
        setIsLocked(data.isLocked)
      }
    } catch {
      // ignore transient network errors
    }
  }, [meeting.meeting_code, participantId, sessionToken, onLeave])

  useEffect(() => {
    fetchParticipants()
    const id = setInterval(fetchParticipants, isModerator ? 3500 : 7000)
    return () => clearInterval(id)
  }, [fetchParticipants, isModerator])

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', handler)
    return () => document.removeEventListener('fullscreenchange', handler)
  }, [])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        toast.error('Unable to enter fullscreen')
      })
    } else {
      document.exitFullscreen().catch(() => {})
    }
  }

  const handleCopyLink = () => {
    const url = `${window.location.origin}/meet/${meeting.meeting_code}`
    navigator.clipboard.writeText(url)
    toast.success('Meeting link copied')
  }

  const toggleMic = async () => {
    if (!permissions.allowMicrophone && !localParticipant.isMicrophoneEnabled) {
      toast.error('Microphone is disabled by host policy')
      return
    }
    try {
      await localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled)
    } catch {
      toast.error('Could not toggle microphone. Check browser permissions.')
    }
  }

  const toggleCam = async () => {
    if (!permissions.allowCamera && !localParticipant.isCameraEnabled) {
      toast.error('Camera is disabled by host policy')
      return
    }
    try {
      await localParticipant.setCameraEnabled(!localParticipant.isCameraEnabled)
    } catch {
      toast.error('Could not toggle camera. Check browser permissions.')
    }
  }

  const toggleScreenShare = async () => {
    if (!permissions.allowScreenSharing && !localParticipant.isScreenShareEnabled) {
      toast.error('Screen sharing is disabled by host policy')
      return
    }
    try {
      await localParticipant.setScreenShareEnabled(!localParticipant.isScreenShareEnabled)
    } catch {
      toast.error('Screen sharing cancelled or unavailable')
    }
  }

  const toggleRaiseHand = async () => {
    const next = !isHandRaised
    setIsHandRaised(next)
    try {
      await fetch(`/api/meetings/${meeting.meeting_code}/participants`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          participantId,
          sessionToken,
          isHandRaised: next,
        }),
      })
      fetchParticipants()
    } catch {
      // ignore
    }
  }

  const screenShareTrack = tracks.find(
    (t) => t.source === Track.Source.ScreenShare && isTrackReference(t)
  )

  const cameraTrackByIdentity = useMemo(() => {
    const map = new Map<string, any>()
    for (const t of tracks) {
      if (t.source === Track.Source.Camera) {
        map.set(t.participant.identity, t)
      }
    }
    return map
  }, [tracks])

  const raisedHandByIdentity = useMemo(() => {
    const set = new Set<string>()
    for (const p of participantsData) {
      if (p.is_hand_raised) {
        set.add(p.user_id ? `hm-user-${p.user_id}` : `hm-guest-${p.id}`)
      }
    }
    return set
  }, [participantsData])

  const waitingCount = participantsData.filter((p) => p.status === 'WAITING').length

  const gridColsClass =
    participants.length <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : participants.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : participants.length <= 4
          ? 'grid-cols-2'
          : participants.length <= 6
            ? 'grid-cols-2 md:grid-cols-3'
            : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'

  return (
    <div className="fixed inset-0 z-[9999] bg-[#0a0a0c] text-zinc-100 flex flex-col h-[100dvh] w-screen select-none">
      {/* Top Bar */}
      <header className="h-14 border-b border-zinc-800/80 bg-[#111114]/95 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-7 rounded-lg bg-orange-500 flex items-center justify-center font-bold text-xs text-white shrink-0">
            H
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm truncate max-w-[160px] sm:max-w-xs">
                {meeting.title}
              </span>
              <Badge variant="outline" className="hidden sm:inline-flex font-mono text-[10px] border-zinc-700 text-zinc-300">
                {meeting.meeting_code}
              </Badge>
            </div>
          </div>
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
            <Clock className="size-3 text-orange-400" />
            <span className="font-mono">{formatDurationSeconds(elapsedSec)}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs">
            {connectionState === ConnectionState.Connected ? (
              <span className="flex items-center gap-1 text-emerald-400">
                <Wifi className="size-3.5" /> Live
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-400">
                <WifiOff className="size-3.5" /> Reconnecting...
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-900 px-2.5 py-1 rounded-full border border-zinc-800">
            <Users className="size-3.5" />
            <span>{participants.length}</span>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopyLink}
            className="h-8 text-xs text-zinc-300 hover:text-white hover:bg-zinc-800"
          >
            <Copy className="size-3.5 sm:mr-1.5" />
            <span className="hidden sm:inline">Copy Link</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleFullscreen}
            className="size-8 text-zinc-300 hover:text-white hover:bg-zinc-800"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />}
          </Button>
        </div>
      </header>

      {/* Main Content Area + Sidebars */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col gap-3 overflow-hidden">
          {screenShareTrack && isTrackReference(screenShareTrack) ? (
            <>
              {/* Screen Share Presentation Stage */}
              <div className="flex-1 min-h-0 rounded-2xl overflow-hidden bg-black border border-zinc-800 relative flex items-center justify-center">
                <VideoTrack
                  trackRef={screenShareTrack}
                  className="w-full h-full object-contain"
                />
                <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-3 py-1 rounded-full text-xs text-orange-400 border border-orange-500/30 font-medium">
                  {screenShareTrack.participant.name || screenShareTrack.participant.identity} is presenting
                </div>
              </div>
              {/* Participant Strip */}
              <div className="flex items-center gap-3 overflow-x-auto pb-1 shrink-0">
                {participants.map((p) => (
                  <ParticipantTile
                    key={p.identity}
                    participant={p}
                    cameraTrack={cameraTrackByIdentity.get(p.identity)}
                    isRaisedHand={raisedHandByIdentity.has(p.identity)}
                    compact
                    mirrorLocalVideo={mirrorLocalVideo}
                  />
                ))}
              </div>
            </>
          ) : (
            <div className={`grid gap-3 w-full h-full auto-rows-fr ${gridColsClass}`}>
              {participants.map((p) => (
                <ParticipantTile
                  key={p.identity}
                  participant={p}
                  cameraTrack={cameraTrackByIdentity.get(p.identity)}
                  isRaisedHand={raisedHandByIdentity.has(p.identity)}
                  mirrorLocalVideo={mirrorLocalVideo}
                />
              ))}
            </div>
          )}
        </div>

        {sidebar === 'participants' && (
          <MeetingParticipantsPanel
            meetingCode={meeting.meeting_code}
            meetingTitle={meeting.title}
            participantsData={participantsData}
            isModerator={isModerator}
            isHost={isHost}
            isLocked={isLocked}
            onRefresh={fetchParticipants}
            onClose={() => setSidebar('none')}
          />
        )}

        {sidebar === 'chat' && (
          <MeetingChatPanel
            meetingCode={meeting.meeting_code}
            participantId={participantId}
            sessionToken={sessionToken}
            allowChat={permissions.allowChat}
            onClose={() => setSidebar('none')}
          />
        )}
      </div>

      {/* Bottom Toolbar */}
      <footer className="h-20 border-t border-zinc-800/80 bg-[#111114]/95 px-4 flex items-center justify-between gap-2 shrink-0">
        <div className="hidden md:flex items-center gap-2 text-xs text-zinc-400 min-w-[140px]">
          <span className="truncate">{meeting.meeting_code}</span>
        </div>

        <div className="flex items-center justify-center gap-2 sm:gap-3 flex-1">
          {/* Mic */}
          <button
            onClick={toggleMic}
            disabled={!permissions.allowMicrophone && !localParticipant.isMicrophoneEnabled}
            className={`size-11 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
              localParticipant.isMicrophoneEnabled
                ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                : 'bg-red-500 hover:bg-red-600 text-white'
            }`}
            title={localParticipant.isMicrophoneEnabled ? 'Mute' : 'Unmute'}
          >
            {localParticipant.isMicrophoneEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
          </button>

          {/* Camera */}
          <button
            onClick={toggleCam}
            disabled={!permissions.allowCamera && !localParticipant.isCameraEnabled}
            className={`size-11 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
              localParticipant.isCameraEnabled
                ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                : 'bg-red-500 hover:bg-red-600 text-white'
            }`}
            title={localParticipant.isCameraEnabled ? 'Turn Off Camera' : 'Turn On Camera'}
          >
            {localParticipant.isCameraEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
          </button>

          {/* Screen Share */}
          <button
            onClick={toggleScreenShare}
            disabled={!permissions.allowScreenSharing && !localParticipant.isScreenShareEnabled}
            className={`size-11 rounded-full flex items-center justify-center transition-colors disabled:opacity-40 ${
              localParticipant.isScreenShareEnabled
                ? 'bg-orange-500 hover:bg-orange-600 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 text-white'
            }`}
            title={localParticipant.isScreenShareEnabled ? 'Stop Sharing' : 'Share Screen'}
          >
            {localParticipant.isScreenShareEnabled ? (
              <MonitorOff className="size-5" />
            ) : (
              <MonitorUp className="size-5" />
            )}
          </button>

          {/* Raise Hand */}
          <button
            onClick={toggleRaiseHand}
            className={`size-11 rounded-full flex items-center justify-center transition-colors ${
              isHandRaised
                ? 'bg-amber-500 text-black'
                : 'bg-zinc-800 hover:bg-zinc-700 text-white'
            }`}
            title={isHandRaised ? 'Lower Hand' : 'Raise Hand'}
          >
            <Hand className="size-5" />
          </button>

          {/* Participants */}
          <button
            onClick={() => setSidebar((s) => (s === 'participants' ? 'none' : 'participants'))}
            className={`relative size-11 rounded-full flex items-center justify-center transition-colors ${
              sidebar === 'participants'
                ? 'bg-orange-500 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 text-white'
            }`}
            title="Participants"
          >
            <Users className="size-5" />
            {isModerator && waitingCount > 0 && (
              <span className="absolute -top-1 -right-1 size-5 rounded-full bg-amber-500 text-black text-[10px] font-bold flex items-center justify-center">
                {waitingCount}
              </span>
            )}
          </button>

          {/* Chat */}
          <button
            onClick={() => setSidebar((s) => (s === 'chat' ? 'none' : 'chat'))}
            className={`size-11 rounded-full flex items-center justify-center transition-colors ${
              sidebar === 'chat'
                ? 'bg-orange-500 text-white'
                : 'bg-zinc-800 hover:bg-zinc-700 text-white'
            }`}
            title="Chat"
          >
            <MessageSquare className="size-5" />
          </button>

          {/* Settings */}
          <button
            onClick={() => setSettingsOpen(true)}
            className="size-11 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
            title="Audio & Video Settings"
          >
            <Settings className="size-5" />
          </button>

          {/* Leave */}
          <Button
            onClick={onLeave}
            className="h-11 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white font-medium gap-2"
          >
            <PhoneOff className="size-4" />
            <span className="hidden sm:inline">Leave</span>
          </Button>

          {/* End Meeting (Host only) */}
          {isHost && (
            <Button
              onClick={onEndMeeting}
              variant="outline"
              className="h-11 px-3 rounded-full border-red-500/40 text-red-400 hover:bg-red-500/15 hover:text-red-300 gap-1.5"
              title="End meeting for all participants"
            >
              <Power className="size-4" />
              <span className="hidden lg:inline">End All</span>
            </Button>
          )}
        </div>

        <div className="hidden md:block min-w-[140px]" />
      </footer>

      <MeetingSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        mirrorLocalVideo={mirrorLocalVideo}
        onMirrorLocalVideoChange={setMirrorLocalVideo}
      />
      <RoomAudioRenderer />
    </div>
  )
}

export function MeetingRoom({ meeting, joinParams, onLeave }: MeetingRoomProps) {
  const [token, setToken] = useState<string | null>(null)
  const [serverUrl, setServerUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [requiresWaitingRoom, setRequiresWaitingRoom] = useState(false)
  const [participantId, setParticipantId] = useState<number | null>(null)
  const [sessionToken, setSessionToken] = useState<string | undefined>(undefined)
  const [participantRole, setParticipantRole] = useState<string>('PARTICIPANT')
  const [permissions, setPermissions] = useState({
    allowCamera: true,
    allowMicrophone: true,
    allowScreenSharing: true,
    allowChat: true,
  })
  const [isAdmitted, setIsAdmitted] = useState(false)
  const [isJoining, setIsJoining] = useState(true)
  const [mountedPortal, setMountedPortal] = useState(false)

  useEffect(() => {
    setMountedPortal(true)
  }, [])

  useEffect(() => {
    let mounted = true
    setIsJoining(true)

    async function joinMeeting() {
      try {
        const res = await fetch(`/api/meetings/${meeting.meeting_code}/join`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(joinParams || {}),
        })
        const data = await res.json()

        if (!res.ok) {
          throw new Error(data.error || 'Failed to join meeting')
        }

        if (!mounted) return

        setParticipantId(data.participantId ?? null)
        if (data.sessionToken) setSessionToken(data.sessionToken)
        if (data.participantRole) setParticipantRole(data.participantRole)
        if (data.permissions) setPermissions(data.permissions)

        if (data.requiresWaitingRoom) {
          setRequiresWaitingRoom(true)
        } else {
          setToken(data.token)
          setServerUrl(data.serverUrl)
          setIsAdmitted(true)
        }
        setIsJoining(false)
      } catch (err: any) {
        if (mounted) {
          setError(err?.message || 'Failed to join meeting')
          setIsJoining(false)
        }
      }
    }

    joinMeeting()
    return () => {
      mounted = false
    }
  }, [meeting.meeting_code])

  // Waiting room polling
  useEffect(() => {
    if (!requiresWaitingRoom || isAdmitted || !participantId) return
    let mounted = true

    const checkStatus = async () => {
      try {
        const qs = new URLSearchParams({ participantId: String(participantId) })
        if (sessionToken) qs.set('sessionToken', sessionToken)

        const res = await fetch(`/api/meetings/${meeting.meeting_code}/status?${qs.toString()}`)
        const data = await res.json()
        if (!mounted) return

        if (data.status === 'REJECTED') {
          setError('The host declined your request to join.')
          setRequiresWaitingRoom(false)
        } else if (data.status === 'MEETING_ENDED') {
          setError('This meeting has ended.')
          setRequiresWaitingRoom(false)
        } else if (data.status === 'ADMITTED' || data.status === 'JOINED') {
          setToken(data.token)
          setServerUrl(data.serverUrl)
          if (data.participantRole) setParticipantRole(data.participantRole)
          if (data.permissions) setPermissions(data.permissions)
          setIsAdmitted(true)
          setRequiresWaitingRoom(false)
        }
      } catch {
        // retry on next interval
      }
    }

    const intervalId = setInterval(checkStatus, 3000)
    return () => {
      mounted = false
      clearInterval(intervalId)
    }
  }, [requiresWaitingRoom, isAdmitted, participantId, sessionToken, meeting.meeting_code])

  const handleLeaveRoom = useCallback(async () => {
    try {
      const qs = new URLSearchParams()
      if (participantId) qs.set('participantId', String(participantId))
      if (sessionToken) qs.set('sessionToken', sessionToken)
      await fetch(`/api/meetings/${meeting.meeting_code}/participants?${qs.toString()}`, {
        method: 'DELETE',
      })
    } catch {
      // ignore
    }
    onLeave()
  }, [meeting.meeting_code, participantId, sessionToken, onLeave])

  const handleEndMeetingForAll = useCallback(async () => {
    try {
      const res = await fetch(`/api/meetings/${meeting.meeting_code}/end`, {
        method: 'POST',
      })
      if (res.ok) {
        toast.success('Meeting ended for all participants')
      }
    } catch {
      toast.error('Failed to end meeting')
    }
    onLeave()
  }, [meeting.meeting_code, onLeave])

  const renderOverlay = (content: React.ReactNode) => {
    if (!mountedPortal || typeof document === 'undefined') return content
    return createPortal(content, document.body)
  }

  if (error) {
    return renderOverlay(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 backdrop-blur-sm p-4 text-zinc-100">
        <div className="bg-[#141418] border border-zinc-800 p-6 rounded-2xl max-w-sm w-full text-center space-y-4 shadow-2xl">
          <div className="size-12 rounded-full bg-red-500/10 text-red-400 flex items-center justify-center mx-auto border border-red-500/20">
            <PhoneOff className="size-6" />
          </div>
          <div>
            <h3 className="font-semibold text-lg">Unable to join</h3>
            <p className="text-sm text-zinc-400 mt-1">{error}</p>
          </div>
          <Button onClick={onLeave} className="w-full bg-orange-500 hover:bg-orange-600 text-white">
            Close
          </Button>
        </div>
      </div>
    )
  }

  if (isJoining) {
    return renderOverlay(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0a0a0c] text-zinc-100">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-8 animate-spin text-orange-500" />
          <p className="font-medium text-sm text-zinc-300">Connecting to HAI Motion Meeting...</p>
        </div>
      </div>
    )
  }

  if (requiresWaitingRoom && !isAdmitted) {
    return renderOverlay(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0a0a0c] p-4 text-zinc-100">
        <div className="bg-[#141418] border border-zinc-800 p-7 rounded-2xl max-w-sm w-full text-center space-y-4 shadow-2xl">
          <div className="size-14 rounded-full bg-orange-500/10 text-orange-400 flex items-center justify-center mx-auto border border-orange-500/20">
            <ShieldCheck className="size-7" />
          </div>
          <div>
            <h3 className="font-semibold text-lg">Waiting Room</h3>
            <p className="text-sm text-zinc-400 mt-1">
              You&apos;re in the waiting room for <span className="text-zinc-200">{meeting.title}</span>. The host will admit you shortly.
            </p>
          </div>
          <Button
            onClick={handleLeaveRoom}
            variant="outline"
            className="w-full border-zinc-700 text-zinc-200 hover:bg-zinc-800"
          >
            Leave Waiting Room
          </Button>
        </div>
      </div>
    )
  }

  if (!token || !serverUrl) return null

  const audioEnabled = (joinParams?.audioEnabled ?? true) && permissions.allowMicrophone
  const videoEnabled = (joinParams?.videoEnabled ?? true) && permissions.allowCamera

  return renderOverlay(
    <LiveKitRoom
      video={videoEnabled}
      audio={audioEnabled}
      token={token}
      serverUrl={serverUrl}
      options={{
        adaptiveStream: true,
        dynacast: true,
        videoCaptureDefaults: {
          resolution: VideoPresets.h720.resolution,
        },
        publishDefaults: {
          simulcast: true,
          videoEncoding: VideoPresets.h720.encoding,
          videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360, VideoPresets.h720],
          screenShareEncoding: VideoPresets.h1080.encoding,
        },
      }}
      onDisconnected={handleLeaveRoom}
      onError={(err) => {
        console.error('[LiveKitRoom error]', err)
        toast.error(err?.message || 'Connection error occurred')
      }}
      data-lk-theme="default"
      style={{ height: '100%', width: '100%' }}
    >
      <ActiveRoomContent
        meeting={meeting}
        participantId={participantId}
        sessionToken={sessionToken}
        participantRole={participantRole}
        permissions={permissions}
        onLeave={handleLeaveRoom}
        onEndMeeting={handleEndMeetingForAll}
      />
    </LiveKitRoom>
  )
}
