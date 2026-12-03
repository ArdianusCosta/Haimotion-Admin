'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { authClient } from '@/lib/auth/client'
import {
  ShieldCheck,
  Video,
  VideoOff,
  Mic,
  MicOff,
  Calendar,
  Clock,
  Lock,
  User,
  AlertTriangle,
} from 'lucide-react'
import { toast } from 'sonner'
import type { MeetingJoinParams } from './meeting-room'

interface MeetingPrejoinProps {
  meeting: any
  inviteToken?: string
  onJoin: (params: MeetingJoinParams) => void
}

export function MeetingPrejoin({ meeting, inviteToken, onJoin }: MeetingPrejoinProps) {
  const { data: session, isPending: isAuthPending } = authClient.useSession()

  const [guestName, setGuestName] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [passcode, setPasscode] = useState('')
  const [audioEnabled, setAudioEnabled] = useState(meeting.allow_microphone ?? true)
  const [videoEnabled, setVideoEnabled] = useState(meeting.allow_camera ?? true)
  const [permissionError, setPermissionError] = useState<string | null>(null)
  const [isValidating, setIsValidating] = useState(false)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const isInternalUser = !!session?.user
  const requiresPasscode = Boolean(meeting.hasPasscode)

  useEffect(() => {
    let active = true

    async function startPreview() {
      if (!videoEnabled && !audioEnabled) {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop())
          streamRef.current = null
        }
        if (videoRef.current) videoRef.current.srcObject = null
        return
      }

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setPermissionError('Camera/microphone preview is unavailable in this browser context.')
        return
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoEnabled,
          audio: audioEnabled,
        })
        if (!active) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop())
        }
        streamRef.current = stream
        setPermissionError(null)
        if (videoRef.current) {
          videoRef.current.srcObject = videoEnabled ? stream : null
        }
      } catch (err: any) {
        if (!active) return
        setPermissionError(
          err?.name === 'NotAllowedError'
            ? 'Camera or microphone permission was denied. You can still join without them.'
            : 'No camera/microphone detected or device is busy.'
        )
      }
    }

    startPreview()

    return () => {
      active = false
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop())
        streamRef.current = null
      }
    }
  }, [videoEnabled, audioEnabled])

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isInternalUser && !guestName.trim()) {
      toast.error('Please enter your name to join')
      return
    }

    if (requiresPasscode && !passcode.trim()) {
      toast.error('Please enter the meeting passcode')
      return
    }

    if (requiresPasscode) {
      setIsValidating(true)
      try {
        const res = await fetch(`/api/meetings/${meeting.meeting_code}/verify-passcode`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ passcode: passcode.trim() }),
        })
        const data = await res.json()
        if (!res.ok || !data.valid) {
          toast.error(data.error || 'Invalid passcode')
          setIsValidating(false)
          return
        }
      } catch {
        toast.error('Unable to verify passcode')
        setIsValidating(false)
        return
      }
      setIsValidating(false)
    }

    // Stop preview stream before LiveKitRoom acquires devices
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }

    onJoin({
      guestName: guestName.trim() || undefined,
      guestEmail: guestEmail.trim() || undefined,
      passcode: passcode.trim() || undefined,
      inviteToken,
      audioEnabled,
      videoEnabled,
    })
  }

  if (isAuthPending) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0a0a0c] text-zinc-400 text-sm">
        Preparing meeting room...
      </div>
    )
  }

  const hostName = `${meeting.organizer?.firstname || ''} ${meeting.organizer?.lastname || ''}`.trim() || 'Host'
  const dateStr = new Date(meeting.date).toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  })
  const timeStr = new Date(meeting.start_time).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Jakarta',
  })

  return (
    <div className="flex-1 flex items-center justify-center p-4 sm:p-8 bg-[#0a0a0c] text-zinc-100">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left: Camera Preview */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-[#141418] border border-zinc-800 shadow-2xl flex items-center justify-center">
            {videoEnabled && !permissionError ? (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
                style={{ transform: 'scaleX(-1)' }}
              />
            ) : (
              <div className="flex flex-col items-center gap-3 text-zinc-400 px-6 text-center">
                <div className="size-16 rounded-full bg-zinc-800/80 border border-zinc-700 flex items-center justify-center">
                  <User className="size-8 text-zinc-400" />
                </div>
                <p className="text-sm font-medium text-zinc-300">
                  {videoEnabled ? 'Camera preview unavailable' : 'Camera is turned off'}
                </p>
              </div>
            )}

            {/* Overlay Controls */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-black/70 backdrop-blur-md px-4 py-2 rounded-full border border-white/10">
              <button
                type="button"
                onClick={() => setAudioEnabled((v: boolean) => !v)}
                className={`size-10 rounded-full flex items-center justify-center transition-colors ${
                  audioEnabled
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                    : 'bg-red-500 hover:bg-red-600 text-white'
                }`}
                title={audioEnabled ? 'Mute Microphone' : 'Unmute Microphone'}
              >
                {audioEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => setVideoEnabled((v: boolean) => !v)}
                className={`size-10 rounded-full flex items-center justify-center transition-colors ${
                  videoEnabled
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-white'
                    : 'bg-red-500 hover:bg-red-600 text-white'
                }`}
                title={videoEnabled ? 'Turn Off Camera' : 'Turn On Camera'}
              >
                {videoEnabled ? <Video className="size-4" /> : <VideoOff className="size-4" />}
              </button>
            </div>
          </div>

          {permissionError && (
            <div className="flex items-center gap-2 text-xs text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
              <AlertTriangle className="size-4 shrink-0" />
              <span>{permissionError}</span>
            </div>
          )}
        </div>

        {/* Right: Meeting Info & Join Form */}
        <div className="lg:col-span-5 bg-[#131317] border border-zinc-800 rounded-2xl p-6 sm:p-7 shadow-2xl space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <Badge className="bg-orange-500/15 text-orange-400 border-orange-500/30 font-mono text-xs">
                {meeting.meeting_code}
              </Badge>
              {meeting.waiting_room && (
                <Badge variant="outline" className="border-amber-500/30 text-amber-400 text-xs gap-1">
                  <ShieldCheck className="size-3" /> Waiting Room
                </Badge>
              )}
              {requiresPasscode && (
                <Badge variant="outline" className="border-zinc-700 text-zinc-300 text-xs gap-1">
                  <Lock className="size-3" /> Passcode
                </Badge>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{meeting.title}</h1>
            <p className="text-sm text-zinc-400">
              Hosted by <span className="text-zinc-200 font-medium">{hostName}</span>
            </p>
          </div>

          <div className="space-y-2 text-xs text-zinc-400 bg-zinc-900/60 border border-zinc-800/80 rounded-xl p-3.5">
            <div className="flex items-center gap-2">
              <Calendar className="size-3.5 text-orange-400 shrink-0" />
              <span>{dateStr}</span>
            </div>
            <div className="flex items-center gap-2">
              <Clock className="size-3.5 text-orange-400 shrink-0" />
              <span>
                {timeStr} WIB · {meeting.duration} min
              </span>
            </div>
          </div>

          <form onSubmit={handleJoinSubmit} className="space-y-4">
            {isInternalUser ? (
              <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl px-4 py-3 text-sm">
                <div className="text-xs text-zinc-400">Joining as</div>
                <div className="font-medium text-white mt-0.5">
                  {session?.user?.name || session?.user?.email}
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="guestName" className="text-zinc-300">
                    Your Name <span className="text-orange-400">*</span>
                  </Label>
                  <Input
                    id="guestName"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="Enter your display name"
                    required
                    className="bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-500 h-10"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="guestEmail" className="text-zinc-300">
                    Email <span className="text-zinc-500 text-xs font-normal">(Optional)</span>
                  </Label>
                  <Input
                    id="guestEmail"
                    type="email"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-500 h-10"
                  />
                </div>
              </>
            )}

            {requiresPasscode && (
              <div className="space-y-1.5">
                <Label htmlFor="passcode" className="text-zinc-300">
                  Meeting Passcode <span className="text-orange-400">*</span>
                </Label>
                <Input
                  id="passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter passcode"
                  required
                  className="bg-zinc-900 border-zinc-700 text-white placeholder:text-zinc-500 h-10"
                />
              </div>
            )}

            <Button
              type="submit"
              disabled={isValidating}
              className="w-full h-11 bg-orange-500 hover:bg-orange-600 text-white font-semibold shadow-lg shadow-orange-500/20"
            >
              {isValidating ? 'Verifying...' : 'Join Meeting'}
            </Button>
          </form>
        </div>
      </div>
    </div>
  )
}
