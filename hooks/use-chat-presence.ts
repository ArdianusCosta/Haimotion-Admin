'use client'

import { useEffect, useState, useCallback, useRef } from 'react'
import { pusherClient } from '@/lib/pusher-client'

export function formatLastSeen(iso?: string | null): string {
  if (!iso) return 'Offline'
  const date = new Date(iso)
  if (isNaN(date.getTime())) return 'Offline'
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (diffSec < 60) return 'Last seen just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `Last seen ${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `Last seen ${diffHr}h ago`
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`
}

export function useChatPresence(userId?: number | string | null, subscribeDetails = true) {
  const [pusherOnlineIds, setPusherOnlineIds] = useState<Set<number>>(new Set())
  const [serverOnlineIds, setServerOnlineIds] = useState<Set<number>>(new Set())
  const [lastSeenMap, setLastSeenMap] = useState<Record<number, string>>({})

  const tabIdRef = useRef<string>('')
  if (typeof window !== 'undefined' && !tabIdRef.current) {
    tabIdRef.current = `tab-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`
  }

  const syncFromChannelMembers = useCallback((channel: any) => {
    if (!channel?.members) return
    const ids = new Set<number>()
    channel.members.each((member: any) => {
      const id = Number(member.id)
      if (!isNaN(id) && id > 0) ids.add(id)
    })
    setPusherOnlineIds(ids)
  }, [])

  const sendHeartbeat = useCallback(async (action: 'heartbeat' | 'offline' = 'heartbeat') => {
    if (!userId) return
    try {
      const payload = JSON.stringify({ action, tabId: tabIdRef.current })
      if (action === 'offline' && typeof navigator !== 'undefined' && navigator.sendBeacon) {
        const blob = new Blob([payload], { type: 'application/json' })
        navigator.sendBeacon('/api/chat/presence', blob)
        return
      }
      const res = await fetch('/api/chat/presence', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      })
      if (res.ok && subscribeDetails) {
        const data = await res.json()
        setServerOnlineIds(new Set((data.onlineUserIds || []).map(Number)))
        setLastSeenMap(data.lastSeenMap || {})
      }
    } catch {
      // Non-fatal network blip; next heartbeat/reconnect will recover
    }
  }, [userId, subscribeDetails])

  useEffect(() => {
    if (!userId) return

    const presenceChannel: any = pusherClient.subscribe('presence-chat')

    // If channel was already subscribed (e.g. remount / StrictMode), read members immediately
    if (presenceChannel.subscribed) {
      syncFromChannelMembers(presenceChannel)
    }

    const onSubSucceeded = (members: any) => {
      const ids = new Set<number>()
      members.each((member: any) => {
        const id = Number(member.id)
        if (!isNaN(id) && id > 0) ids.add(id)
      })
      setPusherOnlineIds(ids)
    }

    const onMemberAdded = (member: any) => {
      const id = Number(member.id)
      if (!isNaN(id) && id > 0) {
        setPusherOnlineIds((prev) => new Set(prev).add(id))
      }
    }

    const onMemberRemoved = (member: any) => {
      const id = Number(member.id)
      if (!isNaN(id) && id > 0) {
        setPusherOnlineIds((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        setLastSeenMap((prev) => ({ ...prev, [id]: new Date().toISOString() }))
      }
    }

    const onPresenceSync = (data: { userId: number; online: boolean; lastSeenAt?: string }) => {
      const uid = Number(data.userId)
      if (!uid) return
      setServerOnlineIds((prev) => {
        const next = new Set(prev)
        if (data.online) next.add(uid)
        else next.delete(uid)
        return next
      })
      if (data.lastSeenAt) {
        setLastSeenMap((prev) => ({ ...prev, [uid]: data.lastSeenAt! }))
      }
    }

    const onStateChange = (states: { previous: string; current: string }) => {
      if (states.current === 'connected') {
        syncFromChannelMembers(presenceChannel)
        sendHeartbeat('heartbeat')
      }
    }

    presenceChannel.bind('pusher:subscription_succeeded', onSubSucceeded)
    presenceChannel.bind('pusher:member_added', onMemberAdded)
    presenceChannel.bind('pusher:member_removed', onMemberRemoved)
    presenceChannel.bind('presence:sync', onPresenceSync)
    pusherClient.connection.bind('state_change', onStateChange)

    // Initial heartbeat & periodic refresh
    sendHeartbeat('heartbeat')
    const interval = setInterval(() => {
      sendHeartbeat('heartbeat')
    }, 25_000)

    const onVisibilityOrFocus = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        sendHeartbeat('heartbeat')
        syncFromChannelMembers(presenceChannel)
      }
    }

    const onUnload = () => {
      sendHeartbeat('offline')
    }

    document.addEventListener('visibilitychange', onVisibilityOrFocus)
    window.addEventListener('focus', onVisibilityOrFocus)
    window.addEventListener('pagehide', onUnload)
    window.addEventListener('beforeunload', onUnload)

    return () => {
      // Unbind ONLY our named handlers (never unbind_all!)
      presenceChannel.unbind('pusher:subscription_succeeded', onSubSucceeded)
      presenceChannel.unbind('pusher:member_added', onMemberAdded)
      presenceChannel.unbind('pusher:member_removed', onMemberRemoved)
      presenceChannel.unbind('presence:sync', onPresenceSync)
      pusherClient.connection.unbind('state_change', onStateChange)
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityOrFocus)
      window.removeEventListener('focus', onVisibilityOrFocus)
      window.removeEventListener('pagehide', onUnload)
      window.removeEventListener('beforeunload', onUnload)
    }
  }, [userId, sendHeartbeat, syncFromChannelMembers])

  const onlineUsers = new Set<number>([...pusherOnlineIds, ...serverOnlineIds])
  if (userId) {
    onlineUsers.add(Number(userId))
  }

  return { onlineUsers, lastSeenMap }
}
