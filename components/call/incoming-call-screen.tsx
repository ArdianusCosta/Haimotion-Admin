'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Phone, Video, ShieldCheck } from 'lucide-react'
import { SwipeCallAction } from './swipe-call-action'

interface IncomingCallScreenProps {
  callerName: string
  callerAvatar?: string | null
  callerDepartment?: string | null
  callType: 'voice' | 'video'
  isGroup?: boolean
  isBusy?: boolean
  onAccept: () => void
  onDecline: () => void
}

function getAvatarSrc(avatar?: string | null): string | undefined {
  if (!avatar) return undefined
  if (avatar.startsWith('http') || avatar.startsWith('/') || avatar.startsWith('data:')) return avatar
  return `/avatars/${avatar}`
}

export function IncomingCallScreen({
  callerName,
  callerAvatar,
  callerDepartment,
  callType,
  isGroup,
  isBusy,
  onAccept,
  onDecline,
}: IncomingCallScreenProps) {
  const initials = callerName
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Incoming ${callType} call from ${callerName}`}
      className="fixed inset-0 z-[9999] w-screen h-dvh overflow-hidden flex flex-col justify-between bg-gradient-to-b from-[#0a0d18] via-[#101324] to-[#080910] text-white px-6 py-10 sm:py-14"
    >
      {/* Subtle Ambient Lighting */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 size-[460px] rounded-full bg-violet-600/15 blur-[120px] animate-pulse" />
        <div className="absolute -bottom-32 left-1/2 -translate-x-1/2 size-[420px] rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      {/* Top Status Pill */}
      <div className="relative z-10 flex flex-col items-center gap-2 pt-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 backdrop-blur-md px-4 py-1.5 text-xs font-medium tracking-wide text-white/85">
          {callType === 'video' ? (
            <Video className="size-3.5 text-violet-300" />
          ) : (
            <Phone className="size-3.5 text-emerald-300" />
          )}
          <span>
            {isGroup
              ? `Incoming Group ${callType === 'video' ? 'Video' : 'Voice'} Call`
              : `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call`}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-white/45">
          <ShieldCheck className="size-3 text-emerald-400/70" /> HAISYS Encrypted LiveKit Call
        </span>
      </div>

      {/* Center Caller Identity + Ringing Halo */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto py-6">
        <div className="relative flex items-center justify-center mb-7">
          <span className="absolute size-44 rounded-full border border-violet-400/20 animate-ping" style={{ animationDuration: '2.4s' }} />
          <span className="absolute size-36 rounded-full border border-white/15 animate-pulse" />
          <Avatar className="size-28 sm:size-32 border-2 border-white/25 shadow-2xl relative z-10">
            <AvatarImage src={getAvatarSrc(callerAvatar)} alt={callerName} className="object-cover" />
            <AvatarFallback className="bg-gradient-to-br from-violet-600 to-indigo-700 text-2xl sm:text-3xl font-bold text-white">
              {initials}
            </AvatarFallback>
          </Avatar>
        </div>

        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white max-w-md truncate">
          {callerName}
        </h1>
        {callerDepartment && (
          <p className="mt-2 text-sm text-white/65 font-medium">{callerDepartment}</p>
        )}
        <p className="mt-3 text-xs uppercase tracking-[0.2em] text-violet-300/80 animate-pulse font-semibold">
          Ringing...
        </p>
      </div>

      {/* Bottom Swipe & Fallback Actions */}
      <div className="relative z-10 pb-2">
        <SwipeCallAction
          callType={callType}
          disabled={isBusy}
          onAccept={onAccept}
          onDecline={onDecline}
        />
      </div>
    </div>
  )
}
