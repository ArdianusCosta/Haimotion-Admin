import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { DEFAULT_SYSTEM_PERMISSIONS as defaultPermissions } from '@/lib/auth/default-permissions';

export async function GET() {
  try {
    // 1. Seed SystemPermissions (upsert so it's safe to re-run)
    for (const perm of defaultPermissions) {
      await prisma.systemPermission.upsert({
        where: { id: perm.id },
        update: { category: perm.category, name: perm.name, description: perm.description },
        create: perm,
      });
    }

    // 2. Ensure Default Roles Exist
    const adminRole = await prisma.role.upsert({
      where: { name: 'Administrator' },
      update: {},
      create: { name: 'Administrator', description: 'Full access to all system features and settings.' },
    });

    await prisma.role.upsert({
      where: { name: 'Developer' },
      update: {},
      create: { name: 'Developer', description: 'Can manage modules, flows, and API endpoints.' },
    });

    await prisma.role.upsert({
      where: { name: 'Editor' },
      update: {},
      create: { name: 'Editor', description: 'Can edit content but cannot manage users or settings.' },
    });

    await prisma.role.upsert({
      where: { name: 'Viewer' },
      update: {},
      create: { name: 'Viewer', description: 'Read-only access to specific project data.' },
    });

    await prisma.role.upsert({
      where: { name: 'Staff' },
      update: {},
      create: { name: 'Staff', description: 'Standard staff access for day-to-day operations.' },
    });

    // 3. Assign ALL permissions to Administrator role
    await prisma.rolePermission.deleteMany({ where: { role_id: adminRole.id } });
    await prisma.rolePermission.createMany({
      data: defaultPermissions.map(p => ({
        role_id: adminRole.id,
        permission: p.id
      }))
    });

    // 4. Create / upsert the Admin user account
    const adminEmail = 'admin@haimotion.com';
    const hashedPassword = await bcrypt.hash('Admin@123', 12);

    const adminUser = await prisma.user.upsert({
      where: { email: adminEmail },
      update: {
        role_id: adminRole.id,
        status: 'active',
      },
      create: {
        email: adminEmail,
        firstname: 'Admin',
        lastname: 'HaiMotion',
        name: 'Admin HaiMotion',
        password: hashedPassword,
        avatar: '',
        status: 'active',
        role_id: adminRole.id,
      }
    });

    // 5. Also assign the first existing user to Administrator (if not already)
    const firstUser = await prisma.user.findFirst({
      where: { status: { not: 'resign' } },
      orderBy: { id: 'asc' },
    });

    if (firstUser && firstUser.id !== adminUser.id) {
      await prisma.user.update({
        where: { id: firstUser.id },
        data: { role_id: adminRole.id }
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Database seeded successfully',
      data: {
        permissionsSeeded: defaultPermissions.length,
        adminRoleId: adminRole.id,
        adminUserId: adminUser.id,
        adminEmail,
        adminPassword: 'Admin@123',
        firstUserAssigned: firstUser ? { id: firstUser.id, email: firstUser.email } : null
      }
    });
  } catch (error: any) {
    console.error('Seeding error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
