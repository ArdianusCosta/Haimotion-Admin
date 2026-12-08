'use client'

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Phone, PhoneOff, Video, ShieldCheck } from 'lucide-react'

interface OutgoingCallScreenProps {
  recipientName: string
  recipientAvatar?: string | null
  recipientDepartment?: string | null
  callType: 'voice' | 'video'
  statusLabel: string
  onCancel: () => void
}

function getAvatarSrc(avatar?: string | null): string | undefined {
  if (!avatar) return undefined
  if (avatar.startsWith('http') || avatar.startsWith('/') || avatar.startsWith('data:')) return avatar
  return `/avatars/${avatar}`
}

export function OutgoingCallScreen({
  recipientName,
  recipientAvatar,
  recipientDepartment,
  callType,
  statusLabel,
  onCancel,
}: OutgoingCallScreenProps) {
  const initials = recipientName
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
      aria-label={`Calling ${recipientName}`}
      className="fixed inset-0 z-[9999] w-screen h-dvh overflow-hidden flex flex-col justify-between bg-gradient-to-b from-[#0a0d18] via-[#101324] to-[#080910] text-white px-6 py-10 sm:py-14"
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-32 left-1/2 -translate-x-1/2 size-[460px] rounded-full bg-indigo-600/15 blur-[120px] animate-pulse" />
      </div>

      {/* Top Indicator */}
      <div className="relative z-10 flex flex-col items-center gap-2 pt-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 backdrop-blur-md px-4 py-1.5 text-xs font-medium tracking-wide text-white/85">
          {callType === 'video' ? (
            <Video className="size-3.5 text-violet-300" />
          ) : (
            <Phone className="size-3.5 text-sky-300" />
          )}
          <span>Outgoing {callType === 'video' ? 'Video' : 'Voice'} Call</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] text-white/45">
          <ShieldCheck className="size-3 text-emerald-400/70" /> HAISYS Encrypted LiveKit Call
        </span>
      </div>

      {/* Center Recipient Info */}
      <div className="relative z-10 flex flex-col items-center text-center my-auto py-6">
        <div className="relative flex items-center justify-center mb-7">
          <span className="absolute size-40 rounded-full border border-indigo-400/20 animate-ping" style={{ animationDuration: '2.6s' }} />
          <Avatar className="size-28 sm:size-32 border-2 border-white/25 shadow-2xl relative z-10">
            <AvatarImage src={getAvatarSrc(recipientAvatar)} alt={recipientName} className="object-cover" />
            <AvatarFallback className="bg-gradient-to-br from-indigo-600 to-violet-700 text-2xl sm:text-3xl font-bold text-white">
              {initials}
            </AvatarFallback>
          </Avatar>
        </div>

        <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-white max-w-md truncate">
          {recipientName}
        </h1>
        {recipientDepartment && (
          <p className="mt-2 text-sm text-white/65 font-medium">{recipientDepartment}</p>
        )}
        <p className="mt-3 text-xs uppercase tracking-[0.2em] text-indigo-300/85 animate-pulse font-semibold">
          {statusLabel}
        </p>
      </div>

      {/* Bottom Cancel Button */}
      <div className="relative z-10 flex flex-col items-center gap-2 pb-4">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel call"
          className="size-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-xl shadow-red-500/30 border border-red-400/40 transition-all hover:scale-105 active:scale-95 cursor-pointer"
        >
          <PhoneOff className="size-6" />
        </button>
        <span className="text-xs font-medium text-white/75">Cancel</span>
      </div>
    </div>
  )
}
