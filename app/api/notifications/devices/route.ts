import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth/authorization'
import prisma from '@/lib/prisma'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await requireAuth()
    const uid = Number(user.id)

    const devices = await prisma.pushSubscription.findMany({
      where: { user_id: uid },
      orderBy: { updated_at: 'desc' },
      select: {
        id: true,
        subscription_type: true,
        device: true,
        browser: true,
        is_enabled: true,
        created_at: true,
        updated_at: true,
      },
    })

    return NextResponse.json({ devices })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Unauthorized' }, { status: 401 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth()
    const uid = Number(user.id)
    const { id, is_enabled } = await req.json()

    if (!id || typeof is_enabled !== 'boolean') {
      return NextResponse.json({ error: 'Invalid device update payload' }, { status: 400 })
    }

    const existing = await prisma.pushSubscription.findFirst({
      where: { id: Number(id), user_id: uid },
      select: { id: true },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 })
    }

    const updated = await prisma.pushSubscription.update({
      where: { id: existing.id },
      data: { is_enabled },
      select: {
        id: true,
        subscription_type: true,
        device: true,
        browser: true,
        is_enabled: true,
        updated_at: true,
      },
    })

    return NextResponse.json({ device: updated })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to update device' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth()
    const uid = Number(user.id)
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get('id'))

    if (!id || isNaN(id)) {
      return NextResponse.json({ error: 'Device id is required' }, { status: 400 })
    }

    await prisma.pushSubscription.deleteMany({
      where: { id, user_id: uid },
    })

    return NextResponse.json({ success: true })
  } catch (error: any) {
    return NextResponse.json({ error: error.message || 'Failed to remove device' }, { status: 500 })
  }
}
