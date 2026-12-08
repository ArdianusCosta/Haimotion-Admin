'use client'

import { useEffect, useState, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  savePushSubscription,
  removePushSubscription,
  getPushSubscriptionStatus,
  sendTestNotification,
} from '@/app/actions/notifications'
import { requestNotificationPermission, onForegroundMessage } from '@/lib/firebase/firebase-client'
import { UserNotificationPreferences, DEFAULT_NOTIFICATION_PREFERENCES } from '@/lib/notifications/preferences'
import { toast } from 'sonner'

function getDeviceInfo() {
  let device = 'Desktop'
  let browser = 'Browser'

  if (typeof window !== 'undefined') {
    const ua = navigator.userAgent
    if (/Android/i.test(ua)) device = 'Android Phone'
    else if (/iPhone|iPad|iPod/.test(ua)) device = 'Apple iOS'
    else if (/Macintosh/.test(ua)) device = 'macOS Desktop'
    else if (/Windows/.test(ua)) device = 'Windows PC'

    if (/Chrome/.test(ua) && !/Edg/.test(ua)) browser = 'Chrome'
    else if (/Safari/.test(ua) && !/Chrome/.test(ua)) browser = 'Safari'
    else if (/Edg/.test(ua)) browser = 'Edge'
    else if (/Firefox/.test(ua)) browser = 'Firefox'
  }

  return { device, browser }
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function usePushNotificationStatus() {
  return useQuery({
    queryKey: ['push-notification', 'status'],
    queryFn: async () => await getPushSubscriptionStatus(),
    staleTime: 60000,
  })
}

export function useRegisteredDevices() {
  return useQuery({
    queryKey: ['push-notification', 'devices'],
    queryFn: async () => {
      const res = await fetch('/api/notifications/devices', { cache: 'no-store' })
      if (!res.ok) throw new Error('Failed to load devices')
      const data = await res.json()
      return (data.devices || []) as Array<{
        id: number
        subscription_type: string
        device: string | null
        browser: string | null
        is_enabled: boolean
        created_at: string
        updated_at: string
      }>
    },
  })
}

export function useToggleDevice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, is_enabled }: { id: number; is_enabled: boolean }) => {
      const res = await fetch('/api/notifications/devices', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, is_enabled }),
      })
      if (!res.ok) throw new Error('Failed to update device')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'devices'] })
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'status'] })
    },
  })
}

export function useRemoveDevice() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/notifications/devices?id=${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error('Failed to remove device')
      return res.json()
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'devices'] })
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'status'] })
      toast.success('Perangkat dihapus dari daftar notifikasi')
    },
  })
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: ['notifications', 'preferences'],
    queryFn: async () => {
      const res = await fetch('/api/notifications/preferences', { cache: 'no-store' })
      if (!res.ok) return DEFAULT_NOTIFICATION_PREFERENCES
      const data = await res.json()
      return (data.preferences || DEFAULT_NOTIFICATION_PREFERENCES) as UserNotificationPreferences
    },
  })
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (prefs: Partial<UserNotificationPreferences>) => {
      const res = await fetch('/api/notifications/preferences', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prefs),
      })
      if (!res.ok) throw new Error('Failed to save preferences')
      return res.json()
    },
    onSuccess: (data) => {
      queryClient.setQueryData(['notifications', 'preferences'], data.preferences)
      toast.success('Preferensi notifikasi berhasil disimpan')
    },
    onError: (err: any) => {
      toast.error('Gagal menyimpan preferensi', { description: err?.message })
    },
  })
}

export function useSubscribePush() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      const { device, browser } = getDeviceInfo()

      // 1. Register Service Worker & try standard VAPID Web Push if configured
      let registeredToken: string | null = null
      if (typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) {
        const perm = await Notification.requestPermission()
        if (perm !== 'granted') {
          throw new Error('Izin notifikasi tidak diberikan oleh browser.')
        }

        const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' })
        await navigator.serviceWorker.ready

        try {
          const vapidRes = await fetch('/api/notifications/subscribe', { cache: 'no-store' })
          if (vapidRes.ok) {
            const { vapidPublicKey } = await vapidRes.json()
            if (vapidPublicKey) {
              const existingSub = await registration.pushManager.getSubscription()
              const sub =
                existingSub ||
                (await registration.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
                }))
              const serialized = JSON.stringify(sub.toJSON())
              await savePushSubscription(serialized, device, browser, 'webpush')
              localStorage.setItem('webpush_subscription', serialized)
              registeredToken = serialized
            }
          }
        } catch (webPushErr) {
          console.warn('Standard Web Push registration skipped/failed, falling back to FCM:', webPushErr)
        }
      }

      // 2. Also register Firebase FCM token if available
      try {
        const fcmToken = await requestNotificationPermission()
        if (fcmToken) {
          await savePushSubscription(fcmToken, device, browser, 'fcm')
          if (typeof window !== 'undefined') {
            localStorage.setItem('fcm_push_token', fcmToken)
          }
          registeredToken = fcmToken
        }
      } catch (fcmErr) {
        if (!registeredToken) throw fcmErr
      }

      if (!registeredToken) {
        throw new Error('Browser ini tidak mendukung Web Push atau konfigurasi belum lengkap.')
      }

      return registeredToken
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'status'] })
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'devices'] })
      toast.success('Notifikasi perangkat berhasil diaktifkan!', {
        description: 'Anda akan menerima notifikasi panggilan dan pesan saat web ditutup.',
      })
    },
    onError: (err: any) => {
      console.error('Subscribe push error:', err)
      toast.error('Gagal mengaktifkan notifikasi', {
        description: err?.message || 'Pastikan Anda memberikan izin notifikasi di browser.',
      })
    },
  })
}

export function useUnsubscribePush() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async () => {
      if (typeof window !== 'undefined') {
        const fcmToken = localStorage.getItem('fcm_push_token')
        if (fcmToken) {
          await removePushSubscription(fcmToken)
          localStorage.removeItem('fcm_push_token')
        }
        const webPushSub = localStorage.getItem('webpush_subscription')
        if (webPushSub) {
          await removePushSubscription(webPushSub)
          localStorage.removeItem('webpush_subscription')
        }
      }
      return true
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'status'] })
      queryClient.invalidateQueries({ queryKey: ['push-notification', 'devices'] })
      toast.info('Notifikasi push pada perangkat ini telah dinonaktifkan.')
    },
    onError: (err: any) => {
      toast.error('Gagal menonaktifkan notifikasi', {
        description: err?.message,
      })
    },
  })
}

export function useSendTestPush() {
  return useMutation({
    mutationFn: async () => await sendTestNotification(),
    onSuccess: () => {
      toast.success('Notifikasi uji coba terkirim!', {
        description: 'Periksa status bar HP atau desktop laptop Anda sekarang.',
      })
    },
    onError: (err: any) => {
      toast.error('Gagal mengirim notifikasi uji coba', {
        description: err?.message,
      })
    },
  })
}

export function useForegroundPushListener(onNewNotification?: (payload: any) => void) {
  useEffect(() => {
    let cancelled = false
    const unsubPromise = Promise.resolve(
      onForegroundMessage((payload) => {
        const title = payload?.notification?.title || payload?.data?.title || 'HAISYS'
        const body = payload?.notification?.body || payload?.data?.body || ''
        toast(title, { description: body })
        onNewNotification?.(payload)
      })
    )
    return () => {
      cancelled = true
      unsubPromise
        .then((unsub: unknown) => {
          if (!cancelled && typeof unsub === 'function') {
            ;(unsub as () => void)()
          } else if (typeof unsub === 'function') {
            ;(unsub as () => void)()
          }
        })
        .catch(() => {})
    }
  }, [onNewNotification])
}

export function useForegroundMessages(callback?: (payload: any) => void) {
  useEffect(() => {
    const unsubPromise = Promise.resolve(
      onForegroundMessage((payload) => {
        callback?.(payload)
      })
    )
    return () => {
      unsubPromise
        .then((unsub: unknown) => {
          if (typeof unsub === 'function') {
            ;(unsub as () => void)()
          }
        })
        .catch(() => {})
    }
  }, [callback])
}

export function usePushNotifications(userId?: string | number | null) {
  const [isSupported, setIsSupported] = useState(false)
  const [isSecure, setIsSecure] = useState(false)
  const [permission, setPermission] = useState<NotificationPermission>('default')
  const [token, setToken] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined') return
    setIsSupported('Notification' in window && 'serviceWorker' in navigator)
    setIsSecure(window.isSecureContext)
    if ('Notification' in window) {
      setPermission(Notification.permission)
    }
    const saved = localStorage.getItem('fcm_push_token') || localStorage.getItem('webpush_subscription')
    if (saved) setToken(saved)
  }, [])

  const subscribe = useCallback(
    async (promptUser = true) => {
      if (!userId || typeof window === 'undefined' || !('Notification' in window)) return null
      if (!promptUser && Notification.permission !== 'granted') return null

      const { device, browser } = getDeviceInfo()
      let resolvedToken: string | null = null

      try {
        if ('serviceWorker' in navigator && 'PushManager' in window) {
          const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
          setPermission(perm)
          if (perm !== 'granted') return null

          const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', { scope: '/' })
          await navigator.serviceWorker.ready

          const vapidRes = await fetch('/api/notifications/subscribe', { cache: 'no-store' })
          if (vapidRes.ok) {
            const { vapidPublicKey } = await vapidRes.json()
            if (vapidPublicKey) {
              const existingSub = await registration.pushManager.getSubscription()
              const sub =
                existingSub ||
                (await registration.pushManager.subscribe({
                  userVisibleOnly: true,
                  applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
                }))
              const serialized = JSON.stringify(sub.toJSON())
              await savePushSubscription(serialized, device, browser, 'webpush')
              localStorage.setItem('webpush_subscription', serialized)
              resolvedToken = serialized
            }
          }
        }
      } catch {}

      try {
        const fcmToken = await requestNotificationPermission()
        if (fcmToken) {
          await savePushSubscription(fcmToken, device, browser, 'fcm')
          localStorage.setItem('fcm_push_token', fcmToken)
          resolvedToken = fcmToken
        }
      } catch {}

      if (resolvedToken) setToken(resolvedToken)
      return resolvedToken
    },
    [userId]
  )

  return {
    isSupported,
    isSecureContext: isSecure,
    permission,
    token,
    subscribe,
  }
}
