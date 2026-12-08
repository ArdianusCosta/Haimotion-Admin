export type NotificationCategoryKey =
  | 'messenger'
  | 'chat_mentions'
  | 'voice_calls'
  | 'video_calls'
  | 'missed_calls'
  | 'task_assignments'
  | 'task_deadlines'
  | 'crm_activities'
  | 'finance_approvals'
  | 'hr_notifications'
  | 'attendance'
  | 'announcements'
  | 'system'

export interface UserNotificationPreferences {
  globalEnabled: boolean
  dndEnabled: boolean
  soundEnabled: boolean
  desktopPushEnabled: boolean
  mobilePushEnabled: boolean
  quietHoursEnabled: boolean
  quietStart: string // "HH:mm"
  quietEnd: string   // "HH:mm"
  allowCallsDuringQuiet: boolean
  hideSensitivePreviews: boolean
  categories: Record<NotificationCategoryKey, boolean>
}

export const DEFAULT_NOTIFICATION_PREFERENCES: UserNotificationPreferences = {
  globalEnabled: true,
  dndEnabled: false,
  soundEnabled: true,
  desktopPushEnabled: true,
  mobilePushEnabled: true,
  quietHoursEnabled: false,
  quietStart: '22:00',
  quietEnd: '07:00',
  allowCallsDuringQuiet: true,
  hideSensitivePreviews: true,
  categories: {
    messenger: true,
    chat_mentions: true,
    voice_calls: true,
    video_calls: true,
    missed_calls: true,
    task_assignments: true,
    task_deadlines: true,
    crm_activities: true,
    finance_approvals: true,
    hr_notifications: true,
    attendance: true,
    announcements: true,
    system: true,
  },
}

export function parseNotificationPreferences(raw?: string | null): UserNotificationPreferences {
  if (!raw) return DEFAULT_NOTIFICATION_PREFERENCES
  try {
    const parsed = JSON.parse(raw)
    return {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...parsed,
      categories: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
        ...(parsed.categories || {}),
      },
    }
  } catch {
    return DEFAULT_NOTIFICATION_PREFERENCES
  }
}

export function mapTypeToCategory(type: string, callType?: string): NotificationCategoryKey {
  switch (type) {
    case 'chat_message':
      return 'messenger'
    case 'chat_mention':
    case 'task_mention':
    case 'task_comment':
      return 'chat_mentions'
    case 'call_incoming':
      return callType === 'video' ? 'video_calls' : 'voice_calls'
    case 'call_missed':
      return 'missed_calls'
    case 'task_assigned':
    case 'task_updated':
      return 'task_assignments'
    case 'task_deadline':
    case 'calendar_reminder':
    case 'calendar_event':
    case 'meeting_invite':
      return 'task_deadlines'
    case 'crm_activity':
      return 'crm_activities'
    case 'finance_approval':
      return 'finance_approvals'
    case 'payroll':
    case 'hr_notification':
      return 'hr_notifications'
    case 'attendance':
      return 'attendance'
    case 'announcement':
      return 'announcements'
    default:
      return 'system'
  }
}

export function isWithinQuietHours(prefs: UserNotificationPreferences, now = new Date()): boolean {
  if (!prefs.quietHoursEnabled) return false
  const [sh, sm] = (prefs.quietStart || '22:00').split(':').map(Number)
  const [eh, em] = (prefs.quietEnd || '07:00').split(':').map(Number)
  if (isNaN(sh) || isNaN(sm) || isNaN(eh) || isNaN(em)) return false

  const currentMins = now.getHours() * 60 + now.getMinutes()
  const startMins = sh * 60 + sm
  const endMins = eh * 60 + em

  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins < endMins
  }
  // Overnight (e.g. 22:00 -> 07:00)
  return currentMins >= startMins || currentMins < endMins
}

export function shouldDispatchPush(
  prefs: UserNotificationPreferences,
  type: string,
  callType?: string
): boolean {
  if (!prefs.globalEnabled) return false
  if (prefs.dndEnabled) return false

  const category = mapTypeToCategory(type, callType)
  if (prefs.categories[category] === false) return false

  if (isWithinQuietHours(prefs)) {
    if (type === 'call_incoming' && prefs.allowCallsDuringQuiet) {
      return true
    }
    return false
  }

  return true
}

export function sanitizePushPreview(
  type: string,
  title: string,
  body: string,
  hideSensitivePreviews: boolean
): { title: string; body: string } {
  if (!hideSensitivePreviews) return { title, body }
  if (type === 'finance_approval') {
    return {
      title: 'HAISYS Finance',
      body: 'Ada persetujuan Finance baru yang memerlukan tinjauan Anda.',
    }
  }
  if (type === 'payroll') {
    return {
      title: 'HAISYS Payroll',
      body: 'Ada pembaruan slip gaji atau penggajian Anda. Buka aplikasi untuk melihat detail.',
    }
  }
  return { title, body }
}
