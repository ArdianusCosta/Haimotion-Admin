import { NextResponse } from 'next/server'
import { getUserSession } from '@/lib/auth/authorization'
import { pusherServer } from '@/lib/pusher'

interface UserPresenceEntry {
  tabs: Map<string, number>
  lastSeenAt: number
}

const PRESENCE_TTL_MS = 65_000

const globalForPresence = globalThis as unknown as {
  __haisysChatPresence?: Map<number, UserPresenceEntry>
}

function getPresenceStore(): Map<number, UserPresenceEntry> {
  if (!globalForPresence.__haisysChatPresence) {
    globalForPresence.__haisysChatPresence = new Map()
  }
  return globalForPresence.__haisysChatPresence
}

function sweepAndSnapshot() {
  const store = getPresenceStore()
  const now = Date.now()
  const onlineUserIds: number[] = []
  const lastSeenMap: Record<number, string> = {}

  for (const [userId, entry] of store.entries()) {
    for (const [tabId, ts] of entry.tabs.entries()) {
      if (now - ts > PRESENCE_TTL_MS) {
        entry.tabs.delete(tabId)
      }
    }
    if (entry.tabs.size > 0) {
      onlineUserIds.push(userId)
    }
    lastSeenMap[userId] = new Date(entry.lastSeenAt).toISOString()
  }

  return { onlineUserIds, lastSeenMap }
}

export async function GET() {
  const sessionUser = await getUserSession()
  if (!sessionUser?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  return NextResponse.json(sweepAndSnapshot())
}

export async function POST(req: Request) {
  const sessionUser = await getUserSession()
  if (!sessionUser?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const uid = Number(sessionUser.id)

  let body: { action?: 'heartbeat' | 'offline'; tabId?: string } = {}
  try {
    const text = await req.text()
    if (text) body = JSON.parse(text)
  } catch {
    body = {}
  }

  const action = body.action || 'heartbeat'
  const tabId = (body.tabId || 'default').slice(0, 64)
  const store = getPresenceStore()
  const now = Date.now()

  const existing = store.get(uid) || { tabs: new Map<string, number>(), lastSeenAt: now }
  const wasOnline = Array.from(existing.tabs.values()).some((ts) => now - ts <= PRESENCE_TTL_MS)

  if (action === 'offline') {
    existing.tabs.delete(tabId)
    existing.lastSeenAt = now
  } else {
    existing.tabs.set(tabId, now)
    existing.lastSeenAt = now
  }
  store.set(uid, existing)

  const snapshot = sweepAndSnapshot()
  const isNowOnline = snapshot.onlineUserIds.includes(uid)

  if (wasOnline !== isNowOnline) {
    pusherServer
      .trigger('presence-chat', 'presence:sync', {
        userId: uid,
        online: isNowOnline,
        lastSeenAt: snapshot.lastSeenMap[uid],
      })
      .catch(() => {})
  }

  return NextResponse.json(snapshot)
}
