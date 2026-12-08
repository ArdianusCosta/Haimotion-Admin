// HAISYS Unified Push & Firebase Messaging Service Worker
// Location: /public/firebase-messaging-sw.js

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Import Firebase scripts for FCM compatibility
importScripts('https://www.gstatic.com/firebasejs/11.7.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/11.7.1/firebase-messaging-compat.js')

firebase.initializeApp({
  apiKey: 'AIzaSyAg0-WW4W1vIAv1LtQ07F5t9FrafeyVYhE',
  authDomain: 'haimotion-system-erp.firebaseapp.com',
  projectId: 'haimotion-system-erp',
  storageBucket: 'haimotion-system-erp.firebasestorage.app',
  messagingSenderId: '500400584470',
  appId: '1:500400584470:web:c92a64ea5f7124d91ac237',
})

const messaging = firebase.messaging()

function handleDismissCall(roomName) {
  if (!roomName) return Promise.resolve()
  return self.registration
    .getNotifications({ tag: `call-${roomName}` })
    .then((notifications) => {
      notifications.forEach((n) => n.close())
    })
}

function displayNotification(title, body, data, notification) {
  if (data?.type === 'call_dismiss' || data?.dismiss_call === 'true') {
    return handleDismissCall(data?.room_name || data?.roomName)
  }

  const isCall =
    data?.type === 'call_incoming' ||
    data?.type === 'call' ||
    data?.is_call === 'true'

  const notifTitle = title || data?.title || (isCall ? 'Panggilan Masuk' : 'HAISYS')
  const notifBody = body || data?.body || (isCall ? 'Panggilan masuk di HAISYS Messenger' : '')

  const vibratePattern = isCall
    ? [500, 200, 500, 200, 700, 300, 700]
    : [200, 100, 200]

  const link =
    data?.link ||
    (isCall
      ? `/messenger?call=${data?.room_name || ''}&type=${data?.call_type || 'voice'}`
      : '/')

  const options = {
    body: notifBody,
    icon: notification?.icon || data?.icon || '/haisys-favicon.png',
    badge: '/haisys-favicon.png',
    timestamp: Date.now(),
    tag: isCall
      ? `call-${data?.room_name || 'incoming'}`
      : `${data?.type || 'general'}-${data?.taskId || data?.payrollId || ''}`,
    renotify: true,
    requireInteraction: isCall,
    vibrate: vibratePattern,
    data: {
      link,
      isCall,
      roomName: data?.room_name,
      callType: data?.call_type,
      ...data,
    },
    actions: isCall
      ? [
          { action: 'answer', title: 'Jawab Panggilan' },
          { action: 'decline', title: 'Tolak' },
        ]
      : [
          { action: 'open', title: 'Buka' },
          { action: 'dismiss', title: 'Tutup' },
        ],
  }

  return self.registration.showNotification(notifTitle, options)
}

// 1. Native Web Push & VAPID / FCM background wakeup
self.addEventListener('push', (event) => {
  let payload = {}
  if (event.data) {
    try {
      payload = event.data.json()
    } catch (e) {
      payload = { notification: { title: 'HAISYS', body: event.data.text() } }
    }
  }

  const notification = payload.notification || {}
  const data = payload.data || {}
  const title = notification.title || data.title
  const body = notification.body || data.body

  event.waitUntil(displayNotification(title, body, data, notification))
})

// 2. Firebase onBackgroundMessage fallback
messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || {}
  const data = payload.data || {}
  return displayNotification(
    notification.title || data.title,
    notification.body || data.body,
    data,
    notification
  )
})

// 3. Handle notification click & deep linking
self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  if (event.action === 'dismiss' || event.action === 'decline') return

  const rawLink = event.notification?.data?.link || '/'
  const targetUrl = rawLink.startsWith('http')
    ? rawLink
    : new URL(rawLink, self.location.origin).href

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin) && 'focus' in client) {
          return client.focus().then(() => {
            if ('navigate' in client) {
              return client.navigate(targetUrl)
            }
          })
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
    })
  )
})
