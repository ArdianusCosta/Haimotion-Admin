import { NextResponse } from 'next/server'
import prisma from '@/lib/prisma'
import bcrypt from 'bcryptjs'
import { requireAuth, requirePermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import { cleanUserName, hasResignTag } from '@/lib/utils'
import { syncUserWithEmployee } from '@/lib/hr/sync-user-employee'

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    const resolvedParams = await params
    const id = parseInt(resolvedParams.id)
    if (isNaN(id)) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })

    const currentUserId = Number(user.id)
    const isSelf = currentUserId === id
    if (!isSelf) {
      requirePermission(user, 'users.update');
    }

    const data = await request.json()
    
    const updateData: any = {}
    if (data.firstname !== undefined) {
      if (hasResignTag(data.firstname) && data.status === undefined) {
        updateData.status = 'resign'
      }
      updateData.firstname = cleanUserName(data.firstname)
    }
    if (data.lastname !== undefined) {
      if (hasResignTag(data.lastname) && data.status === undefined) {
        updateData.status = 'resign'
      }
      updateData.lastname = cleanUserName(data.lastname)
    }
    if (data.jabatan !== undefined) updateData.jabatan = data.jabatan?.trim() || null
    if (data.email !== undefined) updateData.email = data.email
    if (data.notification_email !== undefined) updateData.notification_email = data.notification_email
    if (data.password) {
      const hashedPassword = await bcrypt.hash(data.password, 10);
      updateData.password = hashedPassword;
      
      // Update better-auth Account password if it exists
      await prisma.account.updateMany({
        where: { userId: id },
        data: { password: hashedPassword }
      });
    }
    if (data.nik !== undefined) updateData.nik = data.nik || null
    if (data.address !== undefined) updateData.address = data.address || null
    if (data.avatar !== undefined) updateData.avatar = data.avatar || ''
    if (!isSelf) {
      if (data.role_id !== undefined) updateData.role_id = data.role_id === null ? null : parseInt(data.role_id)
      if (data.status !== undefined) updateData.status = data.status
    } else if (data.role_id !== undefined || data.status !== undefined) {
      // Allow self-update of role/status only if user has users.update permission
      try {
        requirePermission(user, 'users.update')
        if (data.role_id !== undefined) updateData.role_id = data.role_id === null ? null : parseInt(data.role_id)
        if (data.status !== undefined) updateData.status = data.status
      } catch {
        // Ignore role_id/status fields for regular self-service profile updates
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData
    })
    
    await syncUserWithEmployee({
      id: updatedUser.id,
      email: updatedUser.email,
      firstname: updatedUser.firstname,
      lastname: updatedUser.lastname,
      jabatan: updatedUser.jabatan,
      status: updatedUser.status,
      nik: updatedUser.nik,
      address: updatedUser.address,
    }).catch((e) => console.warn('syncUserWithEmployee failed:', e))

    await logActivity({
      userId: currentUserId,
      activityType: 'update',
      description: `Updated user: ${updatedUser.firstname} ${updatedUser.lastname}`
    });

    return NextResponse.json(updatedUser)
  } catch (error: any) {
    console.error('Error updating user:', error)
    const msg = error?.message || 'Failed to update user'
    const status = msg.startsWith('Forbidden') ? 403 : msg === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: msg }, { status })
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireAuth();
    requirePermission(user, 'users.delete');
    const resolvedParams = await params
    const id = parseInt(resolvedParams.id)
    if (isNaN(id)) return NextResponse.json({ error: 'Invalid ID' }, { status: 400 })

    const deletedUser = await prisma.user.delete({
      where: { id }
    })
    
    await syncUserWithEmployee({
      id: updatedUser.id,
      email: updatedUser.email,
      firstname: updatedUser.firstname,
      lastname: updatedUser.lastname,
      jabatan: updatedUser.jabatan,
      status: updatedUser.status,
      nik: updatedUser.nik,
      address: updatedUser.address,
    }).catch((e) => console.warn('syncUserWithEmployee failed:', e))

    await logActivity({
      userId: user.id,
      activityType: 'delete',
      description: `Deleted user: ${deletedUser.firstname} ${deletedUser.lastname}`
    });

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error deleting user:', error)
    return NextResponse.json({ error: 'Failed to delete user' }, { status: 500 })
  }
}
