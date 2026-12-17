import crypto from 'crypto'
import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import bcrypt from 'bcryptjs'
import { requireAuth, requirePermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import { cleanUserName, hasResignTag } from '@/lib/utils'
import { syncUserWithEmployee } from '@/lib/hr/sync-user-employee'

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    requirePermission(user, 'users.view');
    
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '10')
    const skip = (page - 1) * limit
    
    const search = searchParams.get('search') || ''
    const role = searchParams.get('role') || 'all'
    const status = searchParams.get('status') || 'all'

    const whereClause: any = {}
    if (search) {
      whereClause.OR = [
        { firstname: { contains: search } },
        { lastname: { contains: search } },
        { jabatan: { contains: search } },
        { email: { contains: search } }
      ]
    }
    if (role !== 'all') {
      whereClause.role_id = parseInt(role)
    }
    if (status !== 'all') {
      whereClause.status = status
    }
    
    // Cari role id yang merupakan admin
    const adminRoles = await prisma.role.findMany({ where: { name: { contains: 'Admin' } }, select: { id: true } })
    const adminRoleIds = adminRoles.map(r => r.id)

    const [users, totalFiltered, totalAll, admins, employees, resigned] = await Promise.all([
      prisma.user.findMany({
        where: whereClause,
        take: limit,
        skip: skip,
        orderBy: {
          date_created: 'desc'
        },
        include: { role: true }
      }),
      prisma.user.count({ where: whereClause }),
      prisma.user.count(),
      prisma.user.count({ where: { role_id: { in: adminRoleIds.length ? adminRoleIds : [-1] } } }),
      prisma.user.count({ where: { role_id: { notIn: adminRoleIds.length ? adminRoleIds : [-1] } } }),
      prisma.user.count({ where: { status: 'resign' } })
    ])
    
    return NextResponse.json({
      data: users,
      pagination: {
        total: totalFiltered,
        page,
        limit,
        totalPages: Math.ceil(totalFiltered / limit)
      },
      counts: {
        total: totalAll,
        admins,
        employees,
        resigned
      }
    })
  } catch (error) {
    console.error('Error fetching users:', error)
    return NextResponse.json({ error: 'Failed to fetch users' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    requirePermission(user, 'users.create');
    
    const data = await request.json()
    const email = String(data.email || '').trim().toLowerCase()
    if (!email || !data.firstname?.trim()) {
      return NextResponse.json({ error: 'First name and email are required' }, { status: 400 })
    }

    const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } })
    if (existingUser) {
      return NextResponse.json({ error: `Email ${email} is already registered` }, { status: 409 })
    }
    
    // Default password if not provided
    const password = data.password || 'password123'
    const hashedPassword = await bcrypt.hash(password, 10)
    // Default avatar if not provided
    const avatar = data.avatar || ''
    
    // Clean resign tag from names and determine status
    const hasResign = hasResignTag(data.firstname) || hasResignTag(data.lastname)
    const cleanedFirstname = cleanUserName(data.firstname)
    const cleanedLastname = cleanUserName(data.lastname || '')
    const fullName = `${cleanedFirstname} ${cleanedLastname}`.trim()
    const userStatus = data.status || (hasResign ? 'resign' : 'active')
    
    const newUser = await prisma.user.create({
      data: {
        firstname: cleanedFirstname,
        lastname: cleanedLastname,
        name: fullName,
        jabatan: data.jabatan?.trim() || null,
        email,
        notification_email: data.notification_email || null,
        password: hashedPassword,
        role_id: data.role_id ? parseInt(data.role_id, 10) : null,
        avatar: avatar,
        nik: data.nik || null,
        address: data.address || null,
        status: userStatus
      }
    })
    
    // Create better-auth account so the user can login
    await prisma.account.create({
      data: {
        id: crypto.randomUUID(),
        accountId: String(newUser.id),
        providerId: 'credential',
        userId: Number(newUser.id),
        password: hashedPassword,
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    });

    await syncUserWithEmployee({
      id: newUser.id,
      email: newUser.email,
      firstname: newUser.firstname,
      lastname: newUser.lastname,
      jabatan: newUser.jabatan,
      status: newUser.status,
      nik: newUser.nik,
      address: newUser.address,
    }).catch((e) => console.warn('syncUserWithEmployee failed:', e))

    await logActivity({
      userId: user.id,
      activityType: 'create',
      description: `Created user: ${newUser.firstname} ${newUser.lastname}`
    });

    return NextResponse.json(newUser, { status: 201 })
  } catch (error: any) {
    console.error('Error creating user:', error)
    const msg = String(error?.message || '')
    if (msg.includes('Unauthorized')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    if (msg.includes('Forbidden')) {
      return NextResponse.json({ error: msg }, { status: 403 })
    }
    if (error?.code === 'P2002') {
      return NextResponse.json({ error: 'Email already exists' }, { status: 409 })
    }
    return NextResponse.json({ error: msg || 'Failed to create user' }, { status: 500 })
  }
}
