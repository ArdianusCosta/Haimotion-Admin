import prisma from '@/lib/prisma';

/**
 * Links and synchronizes a User record with a matching HrEmployee record
 * (by user_id, login_email, or email).
 */
export async function syncUserWithEmployee(user: {
  id: number | string;
  email: string;
  firstname?: string;
  lastname?: string | null;
  jabatan?: string | null;
  status?: string;
  nik?: string | null;
  address?: string | null;
}) {
  const uid = Number(user.id);
  const emailLower = (user.email || '').trim().toLowerCase();
  if (!uid || !emailLower) return null;

  const existingEmp = await prisma.hrEmployee.findFirst({
    where: {
      OR: [
        { user_id: uid },
        { login_email: emailLower },
        { email: emailLower },
      ],
    },
  });

  if (!existingEmp) return null;

  const fullName = `${user.firstname || ''} ${user.lastname || ''}`.trim();
  const mappedStatus =
    user.status === 'resign'
      ? 'Resign'
      : existingEmp.status === 'Cut'
        ? 'Cut'
        : 'Active';

  return prisma.hrEmployee.update({
    where: { id: existingEmp.id },
    data: {
      user_id: uid,
      login_email: existingEmp.login_email || emailLower,
      ...(fullName ? { name: fullName } : {}),
      ...(user.jabatan !== undefined && user.jabatan ? { position: user.jabatan } : {}),
      ...(user.nik ? { nik: user.nik } : {}),
      ...(user.address ? { address: user.address } : {}),
      status: mappedStatus,
    },
  });
}

/**
 * Batch-syncs all HrEmployee records with existing User accounts.
 * Links user_id on HrEmployee and updates User.jabatan / status where needed.
 */
export async function syncAllUsersAndEmployees() {
  const [users, employees] = await Promise.all([
    prisma.user.findMany({
      select: {
        id: true,
        email: true,
        firstname: true,
        lastname: true,
        jabatan: true,
        status: true,
        nik: true,
        address: true,
      },
    }),
    prisma.hrEmployee.findMany(),
  ]);

  const userById = new Map<number, (typeof users)[number]>();
  const userByEmail = new Map<string, (typeof users)[number]>();
  for (const u of users) {
    userById.set(Number(u.id), u);
    if (u.email) userByEmail.set(u.email.trim().toLowerCase(), u);
  }

  let linkedCount = 0;
  let updatedUsersCount = 0;

  for (const emp of employees) {
    const matchedUser =
      (emp.user_id ? userById.get(emp.user_id) : undefined) ||
      (emp.login_email ? userByEmail.get(emp.login_email.trim().toLowerCase()) : undefined) ||
      (emp.email ? userByEmail.get(emp.email.trim().toLowerCase()) : undefined);

    if (!matchedUser) continue;

    const uid = Number(matchedUser.id);
    if (emp.user_id !== uid || !emp.login_email) {
      await prisma.hrEmployee.update({
        where: { id: emp.id },
        data: {
          user_id: uid,
          login_email: emp.login_email || matchedUser.email,
        },
      });
      linkedCount++;
    }

    const userUpdates: Record<string, any> = {};
    if (!matchedUser.jabatan && emp.position) {
      userUpdates.jabatan = emp.position;
    }
    if (!matchedUser.nik && emp.nik) {
      userUpdates.nik = emp.nik;
    }
    if (!matchedUser.address && emp.address) {
      userUpdates.address = emp.address;
    }
    if (Object.keys(userUpdates).length > 0) {
      await prisma.user.update({
        where: { id: uid },
        data: userUpdates,
      });
      updatedUsersCount++;
    }
  }

  return {
    totalEmployees: employees.length,
    totalUsers: users.length,
    linkedCount,
    updatedUsersCount,
  };
}
