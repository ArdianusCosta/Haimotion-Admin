'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  LiveKitRoom,
  VideoTrack,
  RoomAudioRenderer,
  useTracks,
  useParticipants,
  useLocalParticipant,
  useConnectionState,
  isTrackReference,
} from '@livekit/components-react'
import { Track, ConnectionState, VideoPresets } from 'livekit-client'
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  Settings,
  PhoneOff,
  Loader2,
  Wifi,
  WifiOff,
  Clock,
  Users,
  SwitchCamera,
  Maximize2,
  Minimize2,
} from 'lucide-react'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { toast } from 'sonner'
import '@livekit/components-styles'
import { MeetingSettingsDialog } from '@/components/meetings/room/meeting-settings-dialog'

interface LiveKitCallUIProps {
  roomName: string
  displayName: string
  email?: string
  isAudioOnly?: boolean
  remoteName?: string
  remoteAvatar?: string | null
  onClose: () => void
}

export function LiveKitCallUI({ roomName, displayName, email, isAudioOnly, remoteName, remoteAvatar, onClose }: LiveKitCallUIProps) {
  const [token, setToken] = useState<string | null>(null)
  const [serverUrl, setServerUrl] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [mountedPortal, setMountedPortal] = useState(false)
  const hasEndedRef = useRef(false)

  useEffect(() => {
    setMountedPortal(true)
  }, [])

  const handleClose = () => {
    if (hasEndedRef.current) return
    hasEndedRef.current = true
    onClose()
  }

  useEffect(() => {
    let mounted = true

    async function getToken() {
      try {
        const res = await fetch('/api/livekit/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ roomName }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to get token')
        if (mounted) {
          setToken(data.token)
          setServerUrl(data.serverUrl)
        }
      } catch (err: any) {
        if (mounted) setError(err.message)
      }
    }

    getToken()
    return () => {
      mounted = false
    }
  }, [roomName])

  const renderOverlay = (content: React.ReactNode) => {
    if (!mountedPortal || typeof document === 'undefined') return content
    return createPortal(content, document.body)
  }

  if (error) {
    return renderOverlay(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/95 backdrop-blur-sm p-4 text-zinc-100">
        <div className="bg-[#141418] p-6 rounded-2xl border border-zinc-800 shadow-2xl flex flex-col items-center gap-4 text-center max-w-sm w-full">
          <div className="size-12 rounded-full bg-red-500/10 flex items-center justify-center text-red-400 border border-red-500/20">
            <PhoneOff className="size-6" />
          </div>
          <div>
            <h3 className="font-semibold text-lg">Unable to connect</h3>
            <p className="text-sm text-zinc-400 mt-1">{error}</p>
          </div>
          <button
            onClick={handleClose}
            className="w-full px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-xl font-medium text-sm transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    )
  }

  if (!token) {
    return renderOverlay(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0a0a0c] text-zinc-100">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="size-8 animate-spin text-orange-500" />
          <p className="text-sm font-medium text-zinc-300">Connecting to secure call...</p>
        </div>
      </div>
    )
  }

  return renderOverlay(
    <div className="fixed inset-0 z-[9999] bg-[#0a0a0c] text-zinc-100 flex flex-col h-[100dvh] w-screen">
      <LiveKitRoom
        video={!isAudioOnly}
        audio={true}
        token={token}
        serverUrl={serverUrl || process.env.NEXT_PUBLIC_LIVEKIT_URL}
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
        data-lk-theme="default"
        style={{ height: '100%', width: '100%' }}
        onDisconnected={handleClose}
      >
        <CallContent
          roomName={roomName}
          isAudioOnly={!!isAudioOnly}
          displayName={displayName}
          email={email}
          remoteName={remoteName}
          remoteAvatar={remoteAvatar}
          onEndCall={handleClose}
        />
        <RoomAudioRenderer />
      </LiveKitRoom>
    </div>
  )
}

function CallContent({
  roomName,
  isAudioOnly,
  displayName,
  remoteName,
  remoteAvatar,
  onEndCall,
}: {
  roomName: string
  isAudioOnly: boolean
  displayName: string
  email?: string
  remoteName?: string
  remoteAvatar?: string | null
  onEndCall: () => void
}) {
  const tracks = useTracks(
    [
      { source: Track.Source.Camera, withPlaceholder: true },
      { source: Track.Source.ScreenShare, withPlaceholder: false },
    ],
    { onlySubscribed: false }
  )
  const participants = useParticipants()
  const { localParticipant } = useLocalParticipant()
  const connectionState = useConnectionState()
  const [duration, setDuration] = useState(0)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [mirrorLocalVideo, setMirrorLocalVideo] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([])
  const [activeCameraIdx, setActiveCameraIdx] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const hadRemoteRef = useRef(false)
  const onEndCallRef = useRef(onEndCall)
  onEndCallRef.current = onEndCall
  const isGroupCall = roomName.startsWith('group-call-')

  useEffect(() => {
    if (isAudioOnly || typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return
    navigator.mediaDevices.enumerateDevices().then((devs) => {
      setVideoDevices(devs.filter((d) => d.kind === 'videoinput'))
    }).catch(() => {})
  }, [isAudioOnly])

  const switchCamera = async () => {
    if (videoDevices.length < 2) return
    const nextIdx = (activeCameraIdx + 1) % videoDevices.length
    const nextDevice = videoDevices[nextIdx]
    try {
      const pub = localParticipant.getTrackPublication(Track.Source.Camera)
      if (pub?.track && 'restartTrack' in pub.track) {
        await (pub.track as any).restartTrack({ deviceId: nextDevice.deviceId })
        setActiveCameraIdx(nextIdx)
      }
    } catch {
      toast.error('Tidak dapat mengganti kamera')
    }
  }

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen()
        setIsFullscreen(true)
      } else if (document.fullscreenElement) {
        await document.exitFullscreen()
        setIsFullscreen(false)
      }
    } catch {}
  }

  const remoteParticipants = participants.filter((p) => p.identity !== localParticipant.identity)
  const remoteParticipant = remoteParticipants[0]

  useEffect(() => {
    if (remoteParticipants.length > 0) {
      hadRemoteRef.current = true
    } else if (!isGroupCall && hadRemoteRef.current && connectionState === ConnectionState.Connected) {
      onEndCallRef.current()
    }
  }, [remoteParticipants.length, isGroupCall, connectionState])

  useEffect(() => {
    if (connectionState !== ConnectionState.Connected) return
    if (hadRemoteRef.current || remoteParticipants.length > 0) return

    const timeout = setTimeout(() => {
      if (!hadRemoteRef.current) {
        toast.info('Tidak ada jawaban (20 detik). Panggilan diakhiri.')
        onEndCallRef.current()
      }
    }, 20000)

    return () => clearTimeout(timeout)
  }, [connectionState, remoteParticipants.length])

  useEffect(() => {
    let interval: NodeJS.Timeout
    if (connectionState === ConnectionState.Connected) {
      interval = setInterval(() => setDuration((d) => d + 1), 1000)
    }
    return () => clearInterval(interval)
  }, [connectionState])

  const formatTime = (seconds: number) => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0')
    const s = (seconds % 60).toString().padStart(2, '0')
    return h > 0 ? `${String(h).padStart(2, '0')}:${m}:${s}` : `${m}:${s}`
  }

  const getInitials = (name?: string) => {
    if (!name) return '?'
    const parts = name.trim().split(/\s+/)
    if (parts.length > 1) return (parts[0][0] + parts[1][0]).toUpperCase()
    return (name[0] || '?').toUpperCase()
  }

  const toggleMic = async () => {
    try {
      await localParticipant.setMicrophoneEnabled(!localParticipant.isMicrophoneEnabled)
    } catch {
      toast.error('Tidak dapat mengubah mikrofon')
    }
  }

  const toggleCam = async () => {
    try {
      await localParticipant.setCameraEnabled(!localParticipant.isCameraEnabled)
    } catch {
      toast.error('Tidak dapat mengubah kamera')
    }
  }

  const toggleScreenShare = async () => {
    try {
      await localParticipant.setScreenShareEnabled(!localParticipant.isScreenShareEnabled)
    } catch {
      toast.error('Berbagi layar dibatalkan atau tidak tersedia')
    }
  }

  const screenShareTrack = tracks.find(
    (t) => t.source === Track.Source.ScreenShare && isTrackReference(t)
  )

  const gridColsClass =
    participants.length <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : participants.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : participants.length <= 4
          ? 'grid-cols-2'
          : 'grid-cols-2 md:grid-cols-3'

  return (
    <div ref={containerRef} className="flex flex-col h-[100dvh] w-full bg-[#0a0a0c] text-zinc-100 select-none">
      {/* Top Bar (Meeting-style) */}
      <header className="h-14 border-b border-zinc-800/80 bg-[#111114]/95 px-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="size-7 rounded-lg bg-orange-500 flex items-center justify-center font-bold text-xs text-white shrink-0">
            H
          </div>
          <span className="font-semibold text-sm truncate">
            {isGroupCall
              ? 'Group Call'
              : remoteParticipant?.name || remoteName || (isAudioOnly ? 'Voice Call' : 'Video Call')}
          </span>
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-xs text-zinc-300">
            <Clock className="size-3 text-orange-400" />
            <span className="font-mono">{formatTime(duration)}</span>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs">
            {connectionState === ConnectionState.Connected ? (
              <span className="flex items-center gap-1 text-emerald-400">
                <Wifi className="size-3.5" /> Live
              </span>
            ) : connectionState === ConnectionState.Reconnecting ? (
              <span className="flex items-center gap-1 text-amber-400">
                <Loader2 className="size-3.5 animate-spin" /> Reconnecting...
              </span>
            ) : (
              <span className="flex items-center gap-1 text-amber-400">
                <WifiOff className="size-3.5" /> Connecting...
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400 bg-zinc-900 px-2.5 py-1 rounded-full border border-zinc-800">
            <Users className="size-3.5" />
            <span>{participants.length}</span>
          </div>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="size-8 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 flex items-center justify-center text-zinc-300 cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
          </button>
        </div>
      </header>

      {/* Main Stage */}
      <div className="flex-1 min-h-0 p-3 sm:p-4 flex flex-col gap-3 overflow-hidden">
        {isAudioOnly ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-6">
            {remoteParticipants.length <= 1 ? (
              <div className="relative flex flex-col items-center gap-5">
                <div className="relative flex items-center justify-center">
                  <Avatar className="size-28 sm:size-32 border-2 border-violet-500/40 shadow-2xl">
                    <AvatarImage src={remoteAvatar || undefined} alt={remoteParticipant?.name || remoteName || displayName} className="object-cover" />
                    <AvatarFallback className="bg-violet-500/15 text-3xl font-bold text-violet-300">
                      {getInitials(remoteParticipant?.name || remoteName || displayName)}
                    </AvatarFallback>
                  </Avatar>
                  {connectionState === ConnectionState.Connected && (
                    <div className="absolute inset-0 rounded-full border-2 border-violet-500/35 animate-ping opacity-75" />
                  )}
                </div>
                {/* Animated Audio Waveform */}
                <div className="flex items-center gap-1 h-6" aria-hidden="true">
                  {[0, 1, 2, 3, 4, 5, 6].map((idx) => (
                    <span
                      key={idx}
                      className={`w-1 rounded-full bg-violet-400 transition-all duration-300 ${
                        connectionState === ConnectionState.Connected
                          ? (remoteParticipant?.isSpeaking || localParticipant.isSpeaking ? 'animate-pulse bg-emerald-400' : 'animate-pulse')
                          : 'opacity-40'
                      }`}
                      style={{
                        height: `${connectionState === ConnectionState.Connected ? 10 + ((idx * 7) % 14) : 6}px`,
                        animationDelay: `${idx * 110}ms`,
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div className="w-full max-w-2xl grid grid-cols-2 sm:grid-cols-3 gap-4">
                {participants.map((p) => (
                  <div
                    key={p.identity}
                    className={`flex flex-col items-center gap-2 p-4 rounded-2xl bg-[#16161b] border ${
                      p.isSpeaking ? 'border-orange-500 ring-2 ring-orange-500/30' : 'border-zinc-800'
                    }`}
                  >
                    <div className="size-16 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-lg font-bold text-zinc-200">
                      {getInitials(p.name)}
                    </div>
                    <span className="text-xs font-medium truncate max-w-full">
                      {p.isLocal ? `${p.name || displayName} (You)` : p.name || 'User'}
                    </span>
                    {!p.isMicrophoneEnabled && <MicOff className="size-3.5 text-red-400" />}
                  </div>
                ))}
              </div>
            )}
            <div className="text-center">
              <h2 className="text-xl font-semibold">
                {remoteParticipants.length > 1
                  ? `Group Call (${participants.length} participants)`
                  : remoteParticipant?.name || remoteName || 'Connecting...'}
              </h2>
              <p className="text-sm text-zinc-400 mt-1">{formatTime(duration)}</p>
            </div>
          </div>
        ) : screenShareTrack && isTrackReference(screenShareTrack) ? (
          <div className="flex-1 min-h-0 rounded-2xl overflow-hidden bg-black border border-zinc-800 relative flex items-center justify-center">
            <VideoTrack trackRef={screenShareTrack} className="w-full h-full object-contain" />
            <div className="absolute top-3 left-3 bg-black/70 backdrop-blur-md px-3 py-1 rounded-full text-xs text-orange-400 border border-orange-500/30 font-medium">
              {screenShareTrack.participant.name || screenShareTrack.participant.identity} is presenting
            </div>
          </div>
        ) : !isGroupCall && participants.length <= 2 ? (
          <div className="relative flex-1 min-h-0 rounded-2xl overflow-hidden bg-[#16161b] border border-zinc-800 flex items-center justify-center">
            {(() => {
              const mainTarget = remoteParticipant || localParticipant
              const mainTrack = tracks.find(
                (t) => t.participant.identity === mainTarget.identity && t.source === Track.Source.Camera
              )
              const hasMainVideo = mainTrack && isTrackReference(mainTrack) && !mainTrack.publication?.isMuted
              const mainName = mainTarget.name || (mainTarget.isLocal ? displayName : remoteName || 'User')
              return hasMainVideo ? (
                <VideoTrack
                  trackRef={mainTrack}
                  className="w-full h-full object-cover"
                  style={mainTarget.isLocal ? { transform: mirrorLocalVideo ? 'scaleX(-1)' : 'none' } : undefined}
                />
              ) : (
                <div className="flex flex-col items-center gap-3">
                  <div className="size-24 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-2xl font-semibold text-zinc-200">
                    {getInitials(mainName)}
                  </div>
                  <span className="text-sm text-zinc-300 font-medium">{mainName}</span>
                </div>
              )
            })()}
            {/* Floating Picture-in-Picture Local Camera */}
            {remoteParticipant && (() => {
              const localTrack = tracks.find(
                (t) => t.participant.identity === localParticipant.identity && t.source === Track.Source.Camera
              )
              const hasLocalVideo = localTrack && isTrackReference(localTrack) && !localTrack.publication?.isMuted
              return (
                <div className="absolute bottom-3 right-3 w-32 sm:w-44 aspect-video rounded-xl overflow-hidden bg-zinc-900 border border-white/15 shadow-2xl flex items-center justify-center z-10">
                  {hasLocalVideo ? (
                    <VideoTrack
                      trackRef={localTrack}
                      className="w-full h-full object-cover"
                      style={{ transform: mirrorLocalVideo ? 'scaleX(-1)' : 'none' }}
                    />
                  ) : (
                    <div className="size-9 rounded-full bg-zinc-800 flex items-center justify-center text-xs font-semibold text-zinc-300">
                      {getInitials(displayName)}
                    </div>
                  )}
                  <span className="absolute bottom-1 left-1.5 bg-black/60 px-1.5 py-0.5 rounded text-[10px] text-white">You</span>
                </div>
              )
            })()}
          </div>
        ) : (
          <div className={`grid gap-3 w-full h-full auto-rows-fr ${gridColsClass}`}>
            {participants.map((participant) => {
              const videoTrack = tracks.find(
                (t) => t.participant.identity === participant.identity && t.source === Track.Source.Camera
              )
              const hasVideo = videoTrack && isTrackReference(videoTrack) && !videoTrack.publication?.isMuted
              const isLocal = participant.isLocal
              const name = participant.name || (isLocal ? displayName : 'User')
              return (
                <div
                  key={participant.identity}
                  className={`relative rounded-2xl overflow-hidden bg-[#16161b] border flex items-center justify-center min-h-[180px] ${
                    participant.isSpeaking ? 'border-orange-500 ring-2 ring-orange-500/40' : 'border-zinc-800/90'
                  }`}
                >
                  {hasVideo ? (
                    <VideoTrack
                      trackRef={videoTrack}
                      className="w-full h-full object-cover"
                      style={isLocal ? { transform: mirrorLocalVideo ? 'scaleX(-1)' : 'none' } : undefined}
                    />
                  ) : (
                    <div className="size-16 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center text-xl font-semibold text-zinc-200">
                      {getInitials(name)}
                    </div>
                  )}
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="bg-black/65 backdrop-blur-md px-2.5 py-1 rounded-lg text-xs font-medium text-white truncate border border-white/10">
                      {name}
                      {isLocal ? ' (You)' : ''}
                    </div>
                    <div
                      className={`size-6 rounded-full flex items-center justify-center ${
                        participant.isMicrophoneEnabled ? 'bg-black/60 text-zinc-200' : 'bg-red-500/90 text-white'
                      }`}
                    >
                      {participant.isMicrophoneEnabled ? <Mic className="size-3" /> : <MicOff className="size-3" />}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Bottom Toolbar (Meeting-style) */}
      <footer className="h-20 border-t border-zinc-800/80 bg-[#111114]/95 px-4 flex items-center justify-center gap-3 shrink-0">
        <button
          onClick={toggleMic}
          className={`size-11 rounded-full flex items-center justify-center transition-colors ${
            localParticipant.isMicrophoneEnabled
              ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
              : 'bg-red-500 hover:bg-red-600 text-white'
          }`}
          title={localParticipant.isMicrophoneEnabled ? 'Mute' : 'Unmute'}
        >
          {localParticipant.isMicrophoneEnabled ? <Mic className="size-5" /> : <MicOff className="size-5" />}
        </button>

        {!isAudioOnly && (
          <>
            <button
              onClick={toggleCam}
              className={`size-11 rounded-full flex items-center justify-center transition-colors ${
                localParticipant.isCameraEnabled
                  ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                  : 'bg-red-500 hover:bg-red-600 text-white'
              }`}
              title={localParticipant.isCameraEnabled ? 'Turn Off Camera' : 'Turn On Camera'}
            >
              {localParticipant.isCameraEnabled ? <Video className="size-5" /> : <VideoOff className="size-5" />}
            </button>

            {videoDevices.length > 1 && (
              <button
                onClick={switchCamera}
                className="size-11 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
                title="Switch Camera"
                aria-label="Switch Camera"
              >
                <SwitchCamera className="size-5" />
              </button>
            )}

            <button
              onClick={toggleScreenShare}
              className={`size-11 rounded-full flex items-center justify-center transition-colors ${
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
          </>
        )}

        <button
          onClick={() => setSettingsOpen(true)}
          className="size-11 rounded-full bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
          title="Audio & Video Settings"
        >
          <Settings className="size-5" />
        </button>

        <button
          onClick={onEndCall}
          className="h-11 px-5 rounded-full bg-red-600 hover:bg-red-700 text-white font-medium flex items-center gap-2 transition-colors shadow-lg shadow-red-600/20"
          title="End Call"
        >
          <PhoneOff className="size-4" />
          <span className="hidden sm:inline">End Call</span>
        </button>
      </footer>

      <MeetingSettingsDialog
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        mirrorLocalVideo={mirrorLocalVideo}
        onMirrorLocalVideoChange={setMirrorLocalVideo}
      />
    </div>
  )
}
