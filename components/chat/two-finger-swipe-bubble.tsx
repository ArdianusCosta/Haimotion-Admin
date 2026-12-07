'use client'

import React, { useRef, useState, useCallback } from 'react'

interface TwoFingerSwipeBubbleProps {
  children: React.ReactNode
  className?: string
  maxOffset?: number
  resistance?: number
}

function getTwoFingerMidpoint(touches: React.TouchList) {
  const t1 = touches[0]
  const t2 = touches[1]
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  }
}

export function TwoFingerSwipeBubble({
  children,
  className = '',
  maxOffset = 108,
  resistance = 0.45,
}: TwoFingerSwipeBubbleProps) {
  const [offsetX, setOffsetX] = useState(0)
  const [isDragging, setIsDragging] = useState(false)

  const startRef = useRef<{ x: number; y: number } | null>(null)
  const lockedAxisRef = useRef<'x' | 'y' | null>(null)

  const resetSpring = useCallback(() => {
    startRef.current = null
    lockedAxisRef.current = null
    setIsDragging(false)
    setOffsetX(0)
  }, [])

  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      startRef.current = getTwoFingerMidpoint(e.touches)
      lockedAxisRef.current = null
      setIsDragging(true)
    } else if (startRef.current) {
      resetSpring()
    }
  }, [resetSpring])

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length !== 2 || !startRef.current) {
        if (offsetX !== 0 || isDragging) resetSpring()
        return
      }

      const mid = getTwoFingerMidpoint(e.touches)
      const dx = mid.x - startRef.current.x
      const dy = mid.y - startRef.current.y

      if (!lockedAxisRef.current) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
        lockedAxisRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      }

      if (lockedAxisRef.current === 'y') {
        return
      }

      if (e.cancelable) {
        e.preventDefault()
      }

      const resisted = dx * resistance
      const clamped = Math.max(-maxOffset, Math.min(maxOffset, resisted))
      setOffsetX(clamped)
    },
    [isDragging, maxOffset, offsetX, resetSpring, resistance]
  )

  const handleTouchEnd = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (e.touches.length < 2) {
        resetSpring()
      }
    },
    [resetSpring]
  )

  return (
    <div
      className={className}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={resetSpring}
      style={{
        transform: `translate3d(${offsetX}px, 0, 0)`,
        transition: isDragging
          ? 'none'
          : 'transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        willChange: offsetX !== 0 ? 'transform' : 'auto',
      }}
    >
      {children}
    </div>
  )
}
