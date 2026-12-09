'use client'

import React from 'react'
import { Phone, PhoneOff, Video } from 'lucide-react'

interface SwipeCallActionProps {
  callType: 'voice' | 'video'
  disabled?: boolean
  onAccept: () => void
  onDecline: () => void
}

export function SwipeCallAction({
  callType,
  disabled = false,
  onAccept,
  onDecline,
}: SwipeCallActionProps) {
  const triggerHaptic = (pattern: number | number[]) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(pattern)
      }
    } catch {}
  }

  return (
    <div className="w-full max-w-sm mx-auto flex flex-col items-center select-none">
      <div className="flex items-center justify-center gap-14 w-full">
        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              triggerHaptic(30)
              onDecline()
            }}
            aria-label="Decline call"
            className="size-16 rounded-full bg-red-500 hover:bg-red-600 text-white flex items-center justify-center shadow-xl shadow-red-500/30 border border-red-400/30 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <PhoneOff className="size-7" />
          </button>
          <span className="text-xs font-medium text-white/80">Decline</span>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              triggerHaptic([20, 30, 35])
              onAccept()
            }}
            aria-label="Accept call"
            className="size-16 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white flex items-center justify-center shadow-xl shadow-emerald-500/30 border border-emerald-400/30 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {callType === 'video' ? <Video className="size-7" /> : <Phone className="size-7" />}
          </button>
          <span className="text-xs font-medium text-white/80">Accept</span>
        </div>
      </div>
    </div>
  )
}
