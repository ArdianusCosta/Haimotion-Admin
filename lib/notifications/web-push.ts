import * as webpush from 'web-push'

let vapidConfigured = false

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true
  const publicKey = (
    process.env.VAPID_PUBLIC_KEY ||
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    ''
  ).trim()
  const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim()
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@haimotion.com').trim()

  if (!publicKey || !privateKey) {
    return false
  }

  webpush.setVapidDetails(subject, publicKey, privateKey)
  vapidConfigured = true
  return true
}

export function getPublicVapidKey(): string | null {
  const key = (
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    process.env.VAPID_PUBLIC_KEY ||
    ''
  ).trim()
  return key || null
}

export async function sendWebPushBatch({
  subscriptions,
  payload,
}: {
  subscriptions: Array<{ id: number; token: string }>
  payload: Record<string, any>
}) {
  if (subscriptions.length === 0 || !ensureVapidConfigured()) {
    return { successCount: 0, failureCount: 0, invalidTokens: [] as string[] }
  }

  let successCount = 0
  let failureCount = 0
  const invalidTokens: string[] = []
  const jsonPayload = JSON.stringify(payload)

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        const pushSub = JSON.parse(sub.token)
        if (!pushSub?.endpoint) {
          invalidTokens.push(sub.token)
          failureCount++
          return
        }
        await webpush.sendNotification(pushSub, jsonPayload, {
          TTL: payload?.data?.type === 'call_incoming' ? 45 : 86400,
          urgency: payload?.data?.type === 'call_incoming' ? 'high' : 'normal',
        })
        successCount++
      } catch (err: any) {
        failureCount++
        const statusCode = err?.statusCode
        if (statusCode === 404 || statusCode === 410) {
          invalidTokens.push(sub.token)
        }
      }
    })
  )

  return { successCount, failureCount, invalidTokens }
}
