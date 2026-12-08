'use client'

import React, { useRef, useState, useCallback } from 'react'
import { Phone, PhoneOff, Video, ChevronLeft, ChevronRight } from 'lucide-react'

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
  const trackRef = useRef<HTMLDivElement>(null)
  const startXRef = useRef<number | null>(null)
  const pointerIdRef = useRef<number | null>(null)
  const triggeredRef = useRef(false)

  const [dragX, setDragX] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const MAX_OFFSET = 128
  const THRESHOLD = 96

  const reset = useCallback(() => {
    startXRef.current = null
    pointerIdRef.current = null
    setIsDragging(false)
    setDragX(0)
  }, [])

  const triggerHaptic = (pattern: number | number[]) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(pattern)
      }
    } catch {}
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || triggeredRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    pointerIdRef.current = e.pointerId
    startXRef.current = e.clientX
    setIsDragging(true)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || startXRef.current === null || pointerIdRef.current !== e.pointerId) return
    const dx = e.clientX - startXRef.current
    const clamped = Math.max(-MAX_OFFSET, Math.min(MAX_OFFSET, dx))
    setDragX(clamped)
  }

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {}

    if (dragX >= THRESHOLD && !triggeredRef.current) {
      triggeredRef.current = true
      triggerHaptic([25, 30, 40])
      setDragX(MAX_OFFSET)
      setIsDragging(false)
      onAccept()
      return
    }
    if (dragX <= -THRESHOLD && !triggeredRef.current) {
      triggeredRef.current = true
      triggerHaptic(35)
      setDragX(-MAX_OFFSET)
      setIsDragging(false)
      onDecline()
      return
    }
    reset()
  }

  const progressRight = Math.max(0, Math.min(1, dragX / THRESHOLD))
  const progressLeft = Math.max(0, Math.min(1, -dragX / THRESHOLD))

  return (
    <div className="w-full max-w-sm mx-auto flex flex-col items-center gap-6 select-none">
      {/* Interactive Swipe Track */}
      <div
        ref={trackRef}
        className="relative w-full h-16 rounded-full border border-white/15 bg-white/5 backdrop-blur-xl flex items-center justify-between px-4 overflow-hidden shadow-2xl touch-none"
        style={{
          boxShadow:
            progressRight > 0.1
              ? `0 0 36px rgba(16, 185, 129, ${0.35 * progressRight})`
              : progressLeft > 0.1
                ? `0 0 36px rgba(239, 68, 68, ${0.35 * progressLeft})`
                : undefined,
        }}
      >
        {/* Left Decline Hint */}
        <div
          className="flex items-center gap-1.5 text-xs font-medium transition-opacity"
          style={{
            color: progressLeft > 0.35 ? '#f87171' : 'rgba(255,255,255,0.55)',
            opacity: Math.max(0.2, 1 - progressRight * 1.2),
          }}
        >
          <ChevronLeft className="size-4 animate-pulse" />
          <span>Decline</span>
        </div>

        {/* Right Accept Hint */}
        <div
          className="flex items-center gap-1.5 text-xs font-medium transition-opacity"
          style={{
            color: progressRight > 0.35 ? '#34d399' : 'rgba(255,255,255,0.55)',
            opacity: Math.max(0.2, 1 - progressLeft * 1.2),
          }}
        >
          <span>Accept</span>
          <ChevronRight className="size-4 animate-pulse" />
        </div>

        {/* Draggable Center Thumb */}
        <div
          role="slider"
          aria-label="Swipe left to decline or swipe right to accept call"
          aria-valuemin={-100}
          aria-valuemax={100}
          aria-valuenow={Math.round((dragX / THRESHOLD) * 100)}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              triggerHaptic(30)
              onAccept()
            } else if (e.key === 'ArrowLeft') {
              triggerHaptic(30)
              onDecline()
            }
          }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={reset}
          className={`absolute left-1/2 top-1/2 -translate-y-1/2 size-12 rounded-full flex items-center justify-center shadow-xl cursor-grab active:cursor-grabbing border transition-colors ${
            progressLeft > 0.55
              ? 'bg-red-500 border-red-300/60 text-white'
              : progressRight > 0.55
                ? 'bg-emerald-500 border-emerald-300/60 text-white'
                : 'bg-white text-zinc-900 border-white/80'
          }`}
          style={{
            transform: `translate(calc(-50% + ${dragX}px), -50%) scale(${isDragging ? 1.07 : 1})`,
            transition: isDragging
              ? 'background-color 150ms ease'
              : 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1), background-color 150ms ease',
          }}
        >
          {progressLeft > 0.45 ? (
            <PhoneOff className="size-5" />
          ) : callType === 'video' ? (
            <Video className="size-5" />
          ) : (
            <Phone className="size-5" />
          )}
        </div>
      </div>

      {/* Accessible Fallback Buttons */}
      <div className="flex items-center justify-center gap-12 w-full">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              triggerHaptic(30)
              onDecline()
            }}
            aria-label="Decline call"
            className="size-14 rounded-full bg-red-500/90 hover:bg-red-500 text-white flex items-center justify-center shadow-lg shadow-red-500/25 border border-red-400/30 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <PhoneOff className="size-6" />
          </button>
          <span className="text-xs font-medium text-white/75">Decline</span>
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              triggerHaptic([20, 30, 35])
              onAccept()
            }}
            aria-label="Accept call"
            className="size-14 rounded-full bg-emerald-500/90 hover:bg-emerald-500 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25 border border-emerald-400/30 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {callType === 'video' ? <Video className="size-6" /> : <Phone className="size-6" />}
          </button>
          <span className="text-xs font-medium text-white/75">Accept</span>
        </div>
      </div>
    </div>
  )
}
