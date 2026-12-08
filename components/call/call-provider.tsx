'use client'

import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { pusherClient } from '@/lib/pusher-client'
import {
  createCallSession,
  createGroupCallSession,
  acceptCallSession,
  rejectCallSession,
  missCallSession,
  endCallSession,
  getCallSessionStatus,
  getActiveIncomingCall,
} from '@/app/actions/chat'
import { IncomingCallScreen } from './incoming-call-screen'
import { OutgoingCallScreen } from './outgoing-call-screen'
import { LiveKitCallUI } from '@/components/livekit-call'

export type CallState =
  | 'idle'
  | 'outgoing'
  | 'ringing'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'rejected'
  | 'missed'
  | 'ended'
  | 'failed'

export interface CallSessionInfo {
  id?: number
  roomName: string
  type: 'voice' | 'video'
  isGroup?: boolean
  threadId?: number
  callerId?: number
  callerName: string
  callerAvatar?: string | null
  callerDepartment?: string | null
  recipientName?: string
  recipientAvatar?: string | null
  recipientDepartment?: string | null
  startedAt: number
}

interface CallContextValue {
  callState: CallState
  currentCall: CallSessionInfo | null
  startCall: (threadId: number, type: 'voice' | 'video', isGroup?: boolean, groupId?: number) => Promise<void>
  acceptCall: () => Promise<void>
  declineCall: () => Promise<void>
  endCall: () => Promise<void>
}

const CallContext = createContext<CallContextValue | null>(null)

export function useCall() {
  const ctx = useContext(CallContext)
  if (!ctx) throw new Error('useCall must be used inside CallProvider')
  return ctx
}

const RING_TIMEOUT_MS = 45_000

export function CallProvider({
  user,
  onUnreadChatRefresh,
  children,
}: {
  user: any
  onUnreadChatRefresh?: () => void
  children: React.ReactNode
}) {
  const [callState, setCallState] = useState<CallState>('idle')
  const [currentCall, setCurrentCall] = useState<CallSessionInfo | null>(null)
  const [isActionBusy, setIsActionBusy] = useState(false)
  const [mounted, setMounted] = useState(false)

  const callStateRef = useRef<CallState>('idle')
  const currentCallRef = useRef<CallSessionInfo | null>(null)
  const broadcastRef = useRef<BroadcastChannel | null>(null)
  const ringToneTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    callStateRef.current = callState
  }, [callState])

  useEffect(() => {
    currentCallRef.current = currentCall
  }, [currentCall])

  const stopRingtone = useCallback(() => {
    if (ringToneTimerRef.current) {
      clearInterval(ringToneTimerRef.current)
      ringToneTimerRef.current = null
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {})
      audioCtxRef.current = null
    }
  }, [])

  const startRingtone = useCallback(
    (mode: 'incoming' | 'outgoing') => {
      stopRingtone()
      if (typeof window === 'undefined') return
      const playBeep = () => {
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
          if (!AudioCtx) return
          if (!audioCtxRef.current) {
            audioCtxRef.current = new AudioCtx()
          }
          const ctx = audioCtxRef.current
          if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {})
          }
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = 'sine'
          osc.frequency.value = mode === 'incoming' ? 520 : 425
          gain.gain.setValueAtTime(0.001, ctx.currentTime)
          gain.gain.exponentialRampToValueAtTime(0.04, ctx.currentTime + 0.05)
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (mode === 'incoming' ? 0.45 : 0.35))
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start()
          osc.stop(ctx.currentTime + 0.5)
        } catch {}
      }
      playBeep()
      ringToneTimerRef.current = setInterval(playBeep, mode === 'incoming' ? 2000 : 2800)
    },
    [stopRingtone]
  )

  useEffect(() => {
    if (callState === 'ringing') {
      startRingtone('incoming')
      try {
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
          navigator.vibrate([180, 120, 180])
        }
      } catch {}
    } else if (callState === 'outgoing') {
      startRingtone('outgoing')
    } else {
      stopRingtone()
    }
    return () => {
      if (callState !== 'ringing' && callState !== 'outgoing') {
        stopRingtone()
      }
    }
  }, [callState, startRingtone, stopRingtone])

  const resetToIdle = useCallback(() => {
    stopRingtone()
    setIsActionBusy(false)
    setCurrentCall(null)
    setCallState('idle')
  }, [stopRingtone])

  const showTerminalStateThenReset = useCallback(
    (terminal: 'rejected' | 'missed' | 'ended' | 'failed', message?: string) => {
      stopRingtone()
      setIsActionBusy(false)
      setCallState(terminal)
      if (message) {
        if (terminal === 'failed') toast.error(message)
        else toast.info(message)
      }
      setTimeout(() => {
        setCurrentCall(null)
        setCallState('idle')
      }, 1400)
    },
    [stopRingtone]
  )

  // Cross-tab synchronization
  useEffect(() => {
    if (typeof window === 'undefined' || !('BroadcastChannel' in window)) return
    const bc = new BroadcastChannel('haisys-call-sync')
    broadcastRef.current = bc

    bc.onmessage = (event) => {
      const msg = event.data
      if (!msg || !msg.roomName) return
      const active = currentCallRef.current
      if (!active || active.roomName !== msg.roomName) return

      if (msg.type === 'accepted_elsewhere' || msg.type === 'ended_elsewhere' || msg.type === 'rejected_elsewhere') {
        resetToIdle()
      }
    }

    return () => {
      bc.close()
      broadcastRef.current = null
    }
  }, [resetToIdle])

  const broadcastSync = useCallback((type: string, roomName: string) => {
    try {
      broadcastRef.current?.postMessage({ type, roomName })
    } catch {}
  }, [])

  // Listen to Pusher personal channel for global call signaling
  useEffect(() => {
    if (!user?.id) return
    const personalChannelName = `private-user-${user.id}`
    const personalChannel = pusherClient.subscribe(personalChannelName)

    const onIncoming = (callData: any) => {
      if (!callData?.room_name) return
      const active = currentCallRef.current
      // Prevent duplicate incoming call overlays for the same or ongoing call
      if (active && active.roomName === callData.room_name) return
      if (callStateRef.current !== 'idle') return

      setCurrentCall({
        id: callData.id,
        roomName: callData.room_name,
        type: callData.type === 'video' ? 'video' : 'voice',
        isGroup: !!callData.isGroup,
        threadId: callData.threadId,
        callerId: callData.callerId || callData.caller_id,
        callerName: callData.callerName || 'Unknown User',
        callerAvatar: callData.callerAvatar || null,
        callerDepartment: callData.callerDepartment || null,
        startedAt: Date.now(),
      })
      setCallState('ringing')
    }

    const onAccepted = (data: any) => {
      const active = currentCallRef.current
      if (!active || active.roomName !== data?.roomName) return
      if (callStateRef.current === 'outgoing') {
        setCurrentCall((prev) => (prev ? { ...prev, startedAt: Date.now() } : prev))
        setCallState('connected')
      } else if (callStateRef.current === 'ringing' && Number(data?.acceptedBy) === Number(user.id)) {
        // Accepted on another tab
        resetToIdle()
      }
    }

    const onRejected = (data: any) => {
      const active = currentCallRef.current
      if (!active || active.roomName !== data?.roomName) return
      showTerminalStateThenReset('rejected', 'Panggilan ditolak')
    }

    const onMissed = (data: any) => {
      const active = currentCallRef.current
      if (!active || active.roomName !== data?.roomName) return
      showTerminalStateThenReset('missed', 'Tidak ada jawaban')
    }

    const onEnded = (data: any) => {
      const active = currentCallRef.current
      if (!active || active.roomName !== data?.roomName) return
      if (data?.reason === 'rejected') {
        showTerminalStateThenReset('rejected', 'Panggilan ditolak')
      } else if (data?.reason === 'missed') {
        showTerminalStateThenReset('missed', 'Tidak ada jawaban')
      } else {
        resetToIdle()
      }
    }

    const onChatMessage = () => {
      onUnreadChatRefresh?.()
    }

    personalChannel.bind('call:incoming', onIncoming)
    personalChannel.bind('call:accepted', onAccepted)
    personalChannel.bind('call:rejected', onRejected)
    personalChannel.bind('call:missed', onMissed)
    personalChannel.bind('call:ended', onEnded)
    personalChannel.bind('chat:message', onChatMessage)

    return () => {
      personalChannel.unbind('call:incoming', onIncoming)
      personalChannel.unbind('call:accepted', onAccepted)
      personalChannel.unbind('call:rejected', onRejected)
      personalChannel.unbind('call:missed', onMissed)
      personalChannel.unbind('call:ended', onEnded)
      personalChannel.unbind('chat:message', onChatMessage)
    }
  }, [user?.id, onUnreadChatRefresh, resetToIdle, showTerminalStateThenReset])

  // Recover active incoming call after tab refresh or Push notification URL click
  useEffect(() => {
    if (typeof window === 'undefined' || !user?.id) return

    const params = new URLSearchParams(window.location.search)
    const callRoom = params.get('call')
    const callType = (params.get('type') as 'voice' | 'video') || 'voice'
    if (callRoom) {
      setCurrentCall({
        roomName: callRoom,
        type: callType,
        callerName: 'Incoming Call',
        startedAt: Date.now(),
      })
      setCallState('connected')
      window.history.replaceState({}, '', window.location.pathname)
      return
    }

    getActiveIncomingCall()
      .then((pending) => {
        if (pending && callStateRef.current === 'idle') {
          setCurrentCall({
            id: pending.id,
            roomName: pending.room_name,
            type: pending.type === 'video' ? 'video' : 'voice',
            threadId: pending.threadId,
            callerId: pending.callerId,
            callerName: pending.callerName || 'Unknown User',
            callerAvatar: pending.callerAvatar || null,
            callerDepartment: pending.callerDepartment || null,
            startedAt: Date.now(),
          })
          setCallState('ringing')
        }
      })
      .catch(() => {})
  }, [user?.id])

  // Fallback polling (1.5s) while outgoing or ringing + 45s missed-call timeout
  useEffect(() => {
    if ((callState !== 'outgoing' && callState !== 'ringing') || !currentCall?.roomName) return
    const room = currentCall.roomName

    const pollInterval = setInterval(async () => {
      try {
        const res = await getCallSessionStatus(room)
        if (res.status === 'active' && callStateRef.current === 'outgoing') {
          setCurrentCall((prev) => (prev ? { ...prev, startedAt: Date.now() } : prev))
          setCallState('connected')
        } else if (res.status === 'rejected') {
          showTerminalStateThenReset('rejected', 'Panggilan ditolak')
        } else if (res.status === 'missed') {
          showTerminalStateThenReset('missed', 'Tidak ada jawaban')
        } else if (res.status === 'ended') {
          resetToIdle()
        }
      } catch {}
    }, 1500)

    const timeoutTimer = setTimeout(async () => {
      if (callStateRef.current === 'outgoing') {
        await missCallSession(room).catch(() => {})
        showTerminalStateThenReset('missed', 'Tidak ada jawaban')
      } else if (callStateRef.current === 'ringing') {
        resetToIdle()
      }
    }, RING_TIMEOUT_MS)

    return () => {
      clearInterval(pollInterval)
      clearTimeout(timeoutTimer)
    }
  }, [callState, currentCall?.roomName, resetToIdle, showTerminalStateThenReset])

  const startCall = useCallback(
    async (threadId: number, type: 'voice' | 'video', isGroup?: boolean, groupId?: number) => {
      if (!user?.id) return
      if (callStateRef.current !== 'idle') {
        toast.error('Sedang dalam panggilan lain')
        return
      }
      try {
        const uid = typeof user.id === 'string' ? parseInt(user.id, 10) : Number(user.id)
        if (isGroup && groupId) {
          const call = await createGroupCallSession(groupId, uid, type)
          setCurrentCall({
            roomName: call.room_name,
            type,
            isGroup: true,
            callerName: call.recipientName || 'Group Call',
            recipientName: call.recipientName || 'Group Call',
            recipientDepartment: call.recipientDepartment || null,
            startedAt: Date.now(),
          })
          // Group calls enter LiveKit directly while others ring
          setCallState('connected')
        } else {
          const call = await createCallSession(threadId, uid, type)
          setCurrentCall({
            id: call.id,
            roomName: call.room_name,
            type,
            threadId,
            callerId: uid,
            callerName: call.callerName || 'User',
            recipientName: call.recipientName || 'User',
            recipientAvatar: call.recipientAvatar || null,
            recipientDepartment: call.recipientDepartment || null,
            startedAt: Date.now(),
          })
          setCallState('outgoing')
        }
      } catch (err: any) {
        console.error('Failed to start call:', err)
        toast.error('Gagal memulai panggilan. Coba lagi.', { description: err?.message })
        resetToIdle()
      }
    },
    [user?.id, resetToIdle]
  )

  const acceptCall = useCallback(async () => {
    const active = currentCallRef.current
    if (!active || isActionBusy) return
    setIsActionBusy(true)
    setCallState('connecting')
    try {
      const res = await acceptCallSession(active.roomName)
      if (!res.success) {
        toast.error(res.error || 'Panggilan sudah berakhir')
        resetToIdle()
        return
      }
      broadcastSync('accepted_elsewhere', active.roomName)
      setCurrentCall((prev) => (prev ? { ...prev, startedAt: Date.now() } : prev))
      setCallState('connected')
    } catch (err: any) {
      toast.error(err?.message || 'Gagal menerima panggilan')
      resetToIdle()
    } finally {
      setIsActionBusy(false)
    }
  }, [broadcastSync, isActionBusy, resetToIdle])

  const declineCall = useCallback(async () => {
    const active = currentCallRef.current
    if (!active || isActionBusy) return
    setIsActionBusy(true)
    broadcastSync('rejected_elsewhere', active.roomName)
    resetToIdle()
    try {
      await rejectCallSession(active.roomName)
    } catch (err) {
      console.error('Failed to decline call session:', err)
    } finally {
      setIsActionBusy(false)
    }
  }, [broadcastSync, isActionBusy, resetToIdle])

  const endCall = useCallback(async () => {
    const active = currentCallRef.current
    const prevState = callStateRef.current
    if (!active) {
      resetToIdle()
      return
    }
    broadcastSync('ended_elsewhere', active.roomName)
    resetToIdle()
    try {
      if (prevState === 'outgoing') {
        await missCallSession(active.roomName)
      } else {
        const durationSeconds = Math.max(0, Math.floor((Date.now() - active.startedAt) / 1000))
        await endCallSession(active.roomName, durationSeconds)
      }
    } catch (err) {
      console.error('Failed to end call session:', err)
    }
  }, [broadcastSync, resetToIdle])

  const renderGlobalOverlay = () => {
    if (!mounted || typeof document === 'undefined' || !currentCall || callState === 'idle') return null

    if (callState === 'ringing' || callState === 'connecting') {
      return createPortal(
        <IncomingCallScreen
          callerName={currentCall.callerName}
          callerAvatar={currentCall.callerAvatar}
          callerDepartment={currentCall.callerDepartment}
          callType={currentCall.type}
          isGroup={currentCall.isGroup}
          isBusy={isActionBusy || callState === 'connecting'}
          onAccept={acceptCall}
          onDecline={declineCall}
        />,
        document.body
      )
    }

    if (callState === 'outgoing' || callState === 'rejected' || callState === 'missed') {
      const statusLabel =
        callState === 'rejected'
          ? 'Call Declined'
          : callState === 'missed'
            ? 'No Answer'
            : 'Calling...'
      return createPortal(
        <OutgoingCallScreen
          recipientName={currentCall.recipientName || currentCall.callerName}
          recipientAvatar={currentCall.recipientAvatar}
          recipientDepartment={currentCall.recipientDepartment}
          callType={currentCall.type}
          statusLabel={statusLabel}
          onCancel={endCall}
        />,
        document.body
      )
    }

    if (callState === 'connected' || callState === 'reconnecting') {
      return createPortal(
        <LiveKitCallUI
          roomName={currentCall.roomName}
          displayName={`${user?.firstname || ''} ${user?.lastname || ''}`.trim() || 'User'}
          email={user?.email}
          isAudioOnly={currentCall.type === 'voice'}
          remoteName={currentCall.recipientName || currentCall.callerName}
          remoteAvatar={currentCall.recipientAvatar || currentCall.callerAvatar}
          onClose={endCall}
        />,
        document.body
      )
    }

    return null
  }

  return (
    <CallContext.Provider
      value={{
        callState,
        currentCall,
        startCall,
        acceptCall,
        declineCall,
        endCall,
      }}
    >
      {children}
      {renderGlobalOverlay()}
    </CallContext.Provider>
  )
}
