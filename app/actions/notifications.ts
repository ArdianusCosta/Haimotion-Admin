'use server'

import prisma from '@/lib/prisma'
import { pusherServer } from '@/lib/pusher'
import { sendPushNotification } from '@/lib/firebase/firebase-admin'
import { sendWebPushBatch } from '@/lib/notifications/web-push'
import {
  parseNotificationPreferences,
  shouldDispatchPush,
  sanitizePushPreview,
} from '@/lib/notifications/preferences'
import { requireAuth } from '@/lib/auth/authorization'
import { sendEmail, buildNotificationEmailHtml } from '@/lib/email/mailer'

// ============ NOTIFICATION TYPES ============
export type NotificationType =
  | 'task_assigned'
  | 'task_updated'
  | 'task_deadline'
  | 'task_comment'
  | 'task_mention'
  | 'chat_message'
  | 'chat_mention'
  | 'calendar_event'
  | 'calendar_reminder'
  | 'meeting_invite'
  | 'finance_approval'
  | 'crm_activity'
  | 'hr_notification'
  | 'attendance'
  | 'announcement'
  | 'payroll'
  | 'call_incoming'
  | 'call_missed'
  | 'call_dismiss'
  | 'general'

// ============ CORE: Send Notification to Users ============

/**
 * Send a notification to one or more users.
 * This saves to DB and sends push via FCM.
 * 
 * Use this from any server action or API route to trigger notifications.
 */
export async function sendNotification({
  userIds,
  title,
  body,
  icon,
  link,
  type = 'general',
  data,
}: {
  userIds: number[]
  title: string
  body: string
  icon?: string
  link?: string
  type?: NotificationType
  data?: Record<string, string>
}) {
  if (userIds.length === 0) return
  const uniqueUserIds = Array.from(new Set(userIds.map(Number).filter((id) => !isNaN(id) && id > 0)))
  if (uniqueUserIds.length === 0) return

  try {
    // 0. Silent call dismissal push (does not create a DB notification row)
    if (type === 'call_dismiss') {
      const subs = await prisma.pushSubscription.findMany({
        where: { user_id: { in: uniqueUserIds }, is_enabled: true },
        select: { id: true, token: true, subscription_type: true },
      })
      const webSubs = subs.filter((s) => s.subscription_type === 'webpush')
      const fcmTokens = subs.filter((s) => s.subscription_type !== 'webpush').map((s) => s.token)
      const invalidTokens: string[] = []

      if (webSubs.length > 0) {
        const res = await sendWebPushBatch({
          subscriptions: webSubs,
          payload: { notification: { title, body }, data: { type, ...data } },
        })
        invalidTokens.push(...res.invalidTokens)
      }
      if (fcmTokens.length > 0) {
        const res = await sendPushNotification({ tokens: fcmTokens, title, body, link, data: { type, ...data } })
        invalidTokens.push(...res.invalidTokens)
      }
      if (invalidTokens.length > 0) {
        await prisma.pushSubscription.deleteMany({ where: { token: { in: invalidTokens } } })
      }
      return
    }

    // 0b. Deduplicate identical notifications sent within the last 10 seconds
    const recentDupes = await prisma.notification.findMany({
      where: {
        user_id: { in: uniqueUserIds },
        type,
        title,
        body,
        created_at: { gte: new Date(Date.now() - 10_000) },
      },
      select: { user_id: true },
    })
    const dupeUserSet = new Set(recentDupes.map((d) => d.user_id))
    const targetUserIds = uniqueUserIds.filter((uid) => !dupeUserSet.has(uid))
    if (targetUserIds.length === 0) return

    // 1. Save notifications to DB
    await prisma.notification.createMany({
      data: targetUserIds.map((userId) => ({
        user_id: userId,
        title,
        body,
        icon: icon || null,
        link: link || null,
        type,
        data: data ? JSON.stringify(data) : null,
      })),
    })

    // 1b. Real-time broadcast via Pusher
    try {
      await Promise.allSettled(
        targetUserIds.map((uid) =>
          pusherServer.trigger(`private-user-${uid}`, 'notification:new', {
            title,
            body,
            link: link || '/chat',
            type,
            created_at: new Date().toISOString()
          })
        )
      )
    } catch (pushErr) {
      console.warn('Pusher notification broadcast skipped/failed:', pushErr)
    }

    // 1c. Send Email Notification via SMTP (skip real-time call rings)
    if (type !== 'call_incoming') {
      try {
        const recipients = await prisma.user.findMany({
          where: {
            id: { in: targetUserIds },
            status: { not: 'resign' },
          },
          select: {
            id: true,
            firstname: true,
            lastname: true,
            email: true,
            notification_email: true,
          },
        })

        const emailTasks = recipients
          .map((u) => {
            const targetEmail = (u.notification_email || u.email || '').trim()
            if (!targetEmail || !targetEmail.includes('@') || targetEmail.includes('placeholder')) {
              return null
            }
            const recipientName = `${u.firstname || ''} ${u.lastname || ''}`.trim() || undefined
            const html = buildNotificationEmailHtml({
              title,
              body,
              link,
              recipientName,
            })
            return sendEmail({
              to: targetEmail,
              subject: `[HaiMotion] ${title}`,
              html,
              text: `${title}\n\n${body}`,
            })
          })
          .filter(Boolean)

        if (emailTasks.length > 0) {
          Promise.allSettled(emailTasks).catch((err) =>
            console.warn('Email notification dispatch warning:', err)
          )
        }
      } catch (emailErr) {
        console.warn('Email notification skipped/failed:', emailErr)
      }
    }

    // 2. Apply user notification preferences, DND, Quiet Hours & fetch enabled subscriptions
    const userPrefsRows = await prisma.userPreference.findMany({
      where: { user_id: { in: targetUserIds } },
      select: { user_id: true, notification_preferences: true },
    })
    const prefMap = new Map(userPrefsRows.map((r) => [r.user_id, parseNotificationPreferences(r.notification_preferences)]))

    const pushUserIds = targetUserIds.filter((uid) => {
      const prefs = prefMap.get(uid) || parseNotificationPreferences(null)
      return shouldDispatchPush(prefs, type, data?.call_type)
    })
    if (pushUserIds.length === 0) return

    const subscriptions = await prisma.pushSubscription.findMany({
      where: {
        user_id: { in: pushUserIds },
        is_enabled: true,
      },
      select: { id: true, user_id: true, token: true, subscription_type: true, device: true },
    })

    if (subscriptions.length === 0) return

    // Filter desktop/mobile device preference & sanitize sensitive Finance/Payroll lock-screen previews
    const filteredSubs = subscriptions.filter((sub) => {
      const prefs = prefMap.get(sub.user_id) || parseNotificationPreferences(null)
      const isMobile = /android|ios|iphone|ipad|mobile/i.test(sub.device || '')
      if (isMobile && !prefs.mobilePushEnabled) return false
      if (!isMobile && !prefs.desktopPushEnabled) return false
      return true
    })
    if (filteredSubs.length === 0) return

    const anyHideSensitive = pushUserIds.some((uid) => {
      const prefs = prefMap.get(uid) || parseNotificationPreferences(null)
      return prefs.hideSensitivePreviews
    })
    const safePreview = sanitizePushPreview(type, title, body, anyHideSensitive)

    const webSubs = filteredSubs.filter((s) => s.subscription_type === 'webpush')
    const fcmTokens = filteredSubs.filter((s) => s.subscription_type !== 'webpush').map((s) => s.token)
    const invalidTokens: string[] = []

    // 3a. Dispatch standard VAPID Web Push
    if (webSubs.length > 0) {
      const webRes = await sendWebPushBatch({
        subscriptions: webSubs,
        payload: {
          notification: {
            title: safePreview.title,
            body: safePreview.body,
            icon: icon || '/haisys-favicon.png',
          },
          data: {
            type,
            link: link || '/',
            title: safePreview.title,
            body: safePreview.body,
            ...data,
          },
        },
      })
      invalidTokens.push(...webRes.invalidTokens)
    }

    // 3b. Dispatch Firebase Cloud Messaging
    if (fcmTokens.length > 0) {
      const fcmRes = await sendPushNotification({
        tokens: fcmTokens,
        title: safePreview.title,
        body: safePreview.body,
        icon,
        link,
        data: { type, ...data },
      })
      invalidTokens.push(...fcmRes.invalidTokens)
    }

    // 4. Cleanup expired/invalid subscriptions
    if (invalidTokens.length > 0) {
      await prisma.pushSubscription.deleteMany({
        where: { token: { in: invalidTokens } },
      })
    }
  } catch (error) {
    console.error('sendNotification error:', error)
    // Don't throw — notification failure shouldn't break the main action
  }
}

// ============ HELPERS FOR SPECIFIC EVENTS ============

/** Notify when a task is assigned */
export async function notifyTaskAssigned({
  assigneeIds,
  taskTitle,
  assignerName,
  taskId,
  projectId,
}: {
  assigneeIds: number[]
  taskTitle: string
  assignerName: string
  taskId: number
  projectId?: number
}) {
  await sendNotification({
    userIds: assigneeIds,
    title: '📋 Task Baru',
    body: `${assignerName} assign kamu ke task "${taskTitle}"`,
    link: projectId ? `/projects?task=${taskId}` : `/tasks?task=${taskId}`,
    type: 'task_assigned',
    data: { taskId: String(taskId) },
  })
}

/** Notify when someone comments on a task */
export async function notifyTaskComment({
  userIds,
  commenterName,
  taskTitle,
  commentPreview,
  taskId,
}: {
  userIds: number[]
  commenterName: string
  taskTitle: string
  commentPreview: string
  taskId: number
}) {
  await sendNotification({
    userIds,
    title: `💬 Komentar di "${taskTitle}"`,
    body: `${commenterName}: ${commentPreview.substring(0, 100)}`,
    link: `/tasks?task=${taskId}`,
    type: 'task_comment',
    data: { taskId: String(taskId) },
  })
}

/** Notify when someone mentions a user */
export async function notifyMention({
  userIds,
  mentionerName,
  context,
  link,
}: {
  userIds: number[]
  mentionerName: string
  context: string
  link: string
}) {
  await sendNotification({
    userIds,
    title: '🔔 Kamu di-mention',
    body: `${mentionerName} mention kamu di ${context}`,
    link,
    type: 'task_mention',
  })
}

/** Notify for new chat message */
export async function notifyChatMessage({
  userIds,
  senderName,
  messagePreview,
  chatLink,
  isGroup,
  groupName,
}: {
  userIds: number[]
  senderName: string
  messagePreview: string
  chatLink: string
  isGroup?: boolean
  groupName?: string
}) {
  const title = isGroup ? `💬 ${groupName}` : `💬 ${senderName}`
  const body = isGroup
    ? `${senderName}: ${messagePreview.substring(0, 100)}`
    : messagePreview.substring(0, 100)

  await sendNotification({
    userIds,
    title,
    body,
    link: chatLink,
    type: 'chat_message',
  })
}

/** Notify for calendar event */
export async function notifyCalendarEvent({
  userIds,
  eventTitle,
  organizerName,
  eventTime,
  eventId,
}: {
  userIds: number[]
  eventTitle: string
  organizerName: string
  eventTime: string
  eventId: number
}) {
  await sendNotification({
    userIds,
    title: '📅 Event Baru',
    body: `${organizerName} mengundang kamu ke "${eventTitle}" pada ${eventTime}`,
    link: `/calendar?event=${eventId}`,
    type: 'calendar_event',
    data: { eventId: String(eventId) },
  })
}

/** Notify for meeting invite */
export async function notifyMeetingInvite({
  userIds,
  meetingTitle,
  organizerName,
  meetingId,
}: {
  userIds: number[]
  meetingTitle: string
  organizerName: string
  meetingId: number
}) {
  await sendNotification({
    userIds,
    title: '🎥 Meeting Invitation',
    body: `${organizerName} mengundang kamu ke meeting "${meetingTitle}"`,
    link: `/meetings?id=${meetingId}`,
    type: 'meeting_invite',
    data: { meetingId: String(meetingId) },
  })
}

/** Notify employee when payroll is created or paid */
export async function notifyPayroll({
  employeeId,
  period,
  netPay,
  status,
  payrollId,
}: {
  employeeId: number
  period: string
  netPay: number
  status: string
  payrollId: number
}) {
  const formattedAmount = `Rp ${Math.round(netPay || 0).toLocaleString('id-ID')}`
  const isPaid = status.toLowerCase() === 'paid'
  await sendNotification({
    userIds: [employeeId],
    title: isPaid ? `💰 Gaji Periode ${period} Sudah Dibayarkan` : `📄 Slip Payroll Periode ${period}`,
    body: isPaid
      ? `Pembayaran gaji kamu untuk periode ${period} sebesar ${formattedAmount} telah diproses (Paid).`
      : `Data payroll kamu untuk periode ${period} sebesar ${formattedAmount} telah dibuat dengan status ${status}.`,
    link: `/slip-gaji?id=${payrollId}`,
    type: 'payroll',
    data: { payrollId: String(payrollId), period, status },
  })
}

// ============ GET NOTIFICATIONS ============

/** Get unread count for a user */
export async function getUnreadCount(userId: number): Promise<number> {
  return prisma.notification.count({
    where: { user_id: userId, is_read: false },
  })
}

/** Get notifications for a user */
export async function getNotifications(userId: number, page = 1, limit = 20) {
  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { user_id: userId } }),
    prisma.notification.count({ where: { user_id: userId, is_read: false } }),
  ])

  return { notifications, total, unreadCount, page, limit }
}

/** Mark notification as read */
export async function markAsRead(notificationId: number, userId: number) {
  await prisma.notification.updateMany({
    where: { id: notificationId, user_id: userId },
    data: { is_read: true, read_at: new Date() },
  })
}

/** Mark all notifications as read */
export async function markAllAsRead(userId: number) {
  await prisma.notification.updateMany({
    where: { user_id: userId, is_read: false },
    data: { is_read: true, read_at: new Date() },
  })
}

// ============ PUSH SUBSCRIPTION MANAGEMENT ============

/**
 * Save or update a Web Push / FCM device token for the current user.
 */
export async function savePushSubscription(
  token: string,
  device?: string,
  browser?: string,
  subscriptionType: 'fcm' | 'webpush' = 'fcm'
) {
  const user = await requireAuth()
  const userId = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

  if (!token) throw new Error('Token push notification wajib diisi')

  const existing = await prisma.pushSubscription.findFirst({
    where: { user_id: userId, token }
  })

  if (existing) {
    await prisma.pushSubscription.update({
      where: { id: existing.id },
      data: {
        subscription_type: subscriptionType,
        device: device || existing.device,
        browser: browser || existing.browser,
        is_enabled: true,
        updated_at: new Date()
      }
    })
  } else {
    await prisma.pushSubscription.create({
      data: {
        user_id: userId,
        token,
        subscription_type: subscriptionType,
        device: device || null,
        browser: browser || null,
        is_enabled: true,
      }
    })
  }

  return { success: true }
}

/**
 * Remove a device push subscription token.
 */
export async function removePushSubscription(token: string) {
  const user = await requireAuth()
  const userId = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

  if (!token) return { success: true }

  await prisma.pushSubscription.deleteMany({
    where: { user_id: userId, token }
  })

  return { success: true }
}

/**
 * Check if the current user has registered push notification devices.
 */
export async function getPushSubscriptionStatus() {
  const user = await requireAuth()
  const userId = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

  const count = await prisma.pushSubscription.count({
    where: { user_id: userId, is_enabled: true }
  })

  return { hasActiveSubscription: count > 0, deviceCount: count }
}

/**
 * Dismiss stale incoming call push notification when answered, declined, or ended.
 */
export async function dismissCallNotification({
  userIds,
  roomName,
}: {
  userIds: number[]
  roomName: string
}) {
  if (userIds.length === 0) return
  await sendNotification({
    userIds,
    title: 'Panggilan Selesai',
    body: '',
    type: 'call_dismiss',
    data: {
      room_name: roomName,
      dismiss_call: 'true',
    },
  })
}

/**
 * Notify recipient about a missed call.
 */
export async function notifyMissedCall({
  recipientUserId,
  callerName,
  callType,
}: {
  recipientUserId: number
  callerName: string
  callType: 'voice' | 'video'
}) {
  await sendNotification({
    userIds: [recipientUserId],
    title: `Panggilan Tak Terjawab`,
    body: `Anda melewatkan ${callType === 'video' ? 'Video Call' : 'Panggilan Suara'} dari ${callerName}.`,
    link: '/messenger',
    type: 'call_missed',
    data: { call_type: callType, callerName },
  })
}

/**
 * Trigger an incoming call push notification (Voice / Video Call).
 */
export async function notifyIncomingCall({
  recipientUserIds,
  callerName,
  callType,
  roomName,
  isGroup = false,
}: {
  recipientUserIds: number[]
  callerName: string
  callType: 'voice' | 'video'
  roomName: string
  isGroup?: boolean
}) {
  if (recipientUserIds.length === 0) return

  const typeLabel = callType === 'video' ? 'Video Call' : 'Panggilan Suara'
  const title = `Panggilan Masuk: ${callerName}`
  const body = `${callerName} memanggil Anda via ${typeLabel} ${isGroup ? '(Grup)' : ''}. Klik untuk menjawab.`
  const link = `/messenger?call=${roomName}&type=${callType}`

  await sendNotification({
    userIds: recipientUserIds,
    title,
    body,
    link,
    type: 'call_incoming',
    data: {
      room_name: roomName,
      call_type: callType,
      callerName,
      isGroup: String(isGroup),
      is_call: 'true',
    },
  })
}

/**
 * Send a test push notification to the logged-in user.
 */
export async function sendTestNotification() {
  const user = await requireAuth()
  const userId = typeof user.id === 'string' ? parseInt(user.id, 10) : user.id

  await sendNotification({
    userIds: [userId],
    title: 'Uji Coba Notifikasi HaiMotion',
    body: 'Notifikasi berhasil terhubung! HP dan laptop Anda kini siap menerima notifikasi panggilan dan pesan secara langsung.',
    link: '/messenger',
    type: 'general',
    data: { test: 'true' }
  })

  return { success: true }
}

