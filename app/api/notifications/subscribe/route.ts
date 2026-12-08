import { NextRequest, NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth/auth'
import prisma from '@/lib/prisma'
import { getPublicVapidKey } from '@/lib/notifications/web-push'

// GET /api/notifications/subscribe — Return public VAPID key for standard Web Push
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({
    vapidPublicKey: getPublicVapidKey(),
  })
}

// POST /api/notifications/subscribe — Save FCM or WebPush subscription for authenticated user
export async function POST(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { token, subscriptionType, device, browser } = await req.json()
    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'Valid subscription token is required' }, { status: 400 })
    }

    const userId = Number(session.user.id)
    const subType = subscriptionType === 'webpush' ? 'webpush' : 'fcm'

    const existing = await prisma.pushSubscription.findFirst({
      where: {
        user_id: userId,
        token,
      },
    })

    if (existing) {
      await prisma.pushSubscription.update({
        where: { id: existing.id },
        data: {
          subscription_type: subType,
          device: device || existing.device,
          browser: browser || existing.browser,
          is_enabled: true,
          updated_at: new Date(),
        },
      })
    } else {
      await prisma.pushSubscription.create({
        data: {
          user_id: userId,
          token,
          subscription_type: subType,
          device: device || null,
          browser: browser || null,
          is_enabled: true,
        },
      })
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Subscribe error:', error)
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}

// DELETE /api/notifications/subscribe — Remove subscription token for authenticated user
export async function DELETE(req: NextRequest) {
  try {
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { token } = await req.json()
    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 })
    }

    const userId = Number(session.user.id)

    await prisma.pushSubscription.deleteMany({
      where: {
        user_id: userId,
        token,
      },
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Unsubscribe error:', error)
    return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 })
  }
}
