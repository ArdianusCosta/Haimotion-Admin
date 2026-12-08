import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth/authorization'
import prisma from '@/lib/prisma'
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  parseNotificationPreferences,
} from '@/lib/notifications/preferences'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireAuth()
    const uid = Number(user.id)

    const pref = await prisma.userPreference.findUnique({
      where: { user_id: uid },
      select: { notification_preferences: true },
    })

    return NextResponse.json({
      preferences: parseNotificationPreferences(pref?.notification_preferences),
    })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Unauthorized' }, { status: 401 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth()
    const uid = Number(user.id)
    const body = await req.json()

    const existing = await prisma.userPreference.findUnique({
      where: { user_id: uid },
      select: { notification_preferences: true },
    })

    const current = parseNotificationPreferences(existing?.notification_preferences)
    const merged = {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      ...current,
      ...body,
      categories: {
        ...DEFAULT_NOTIFICATION_PREFERENCES.categories,
        ...current.categories,
        ...(body.categories || {}),
      },
    }

    await prisma.userPreference.upsert({
      where: { user_id: uid },
      update: { notification_preferences: JSON.stringify(merged) },
      create: {
        user_id: uid,
        notification_preferences: JSON.stringify(merged),
      },
    })

    return NextResponse.json({ preferences: merged })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to save preferences' }, { status: 500 })
  }
}
