import prisma from '@/lib/prisma';

export interface SyncUserEmployeeInput {
  id: number | string;
  email: string;
  firstname?: string;
  lastname?: string | null;
  jabatan?: string | null;
  status?: string;
  nik?: string | null;
  address?: string | null;
  roleName?: string | null;
  employee_code?: string | null;
  nickname?: string | null;
  full_name_ktp?: string | null;
  employment_status?: string | null;
  department?: string | null;
  position?: string | null;
  rank_level?: string | null;
  join_date?: string | null;
  end_date?: string | null;
  company_gmail?: string | null;
  personal_email?: string | null;
  gender?: string | null;
  nationality?: string | null;
  birth_place?: string | null;
  birth_date?: string | null;
  marital_status?: string | null;
  religion?: string | null;
  education?: string | null;
  phone?: string | null;
  emergency_phone?: string | null;
  bank_account?: string | null;
  thp?: number | string | null;
  createIfMissing?: boolean;
}

function toOptionalDate(val?: string | null): Date | null | undefined {
  if (val === undefined) return undefined;
  if (!val) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Links and synchronizes a User record with a matching HrEmployee record
 * (by user_id, login_email, or email), creating one when `createIfMissing` is true.
 */
export async function syncUserWithEmployee(user: SyncUserEmployeeInput) {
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

  const fullName = `${user.firstname || ''} ${user.lastname || ''}`.trim();
  const resolvedPosition = user.position !== undefined ? user.position : user.jabatan;

  const extraFields: Record<string, any> = {};
  if (user.employee_code !== undefined) extraFields.employee_code = user.employee_code?.trim() || null;
  if (user.nickname !== undefined) extraFields.nickname = user.nickname?.trim() || null;
  if (user.full_name_ktp !== undefined) extraFields.full_name_ktp = user.full_name_ktp?.trim() || null;
  if (user.employment_status !== undefined) extraFields.employment_status = user.employment_status?.trim() || null;
  if (user.department !== undefined && user.department?.trim()) extraFields.department = user.department.trim();
  if (resolvedPosition !== undefined) extraFields.position = resolvedPosition?.trim() || null;
  if (user.rank_level !== undefined) extraFields.rank_level = user.rank_level?.trim() || null;
  if (user.join_date !== undefined) extraFields.join_date = toOptionalDate(user.join_date);
  if (user.end_date !== undefined) extraFields.end_date = toOptionalDate(user.end_date);
  if (user.company_gmail !== undefined) extraFields.company_gmail = user.company_gmail?.trim() || null;
  if (user.personal_email !== undefined) extraFields.personal_email = user.personal_email?.trim() || null;
  if (user.gender !== undefined) extraFields.gender = user.gender?.trim() || null;
  if (user.nationality !== undefined) extraFields.nationality = user.nationality?.trim() || null;
  if (user.nik !== undefined) extraFields.nik = user.nik?.trim() || null;
  if (user.birth_place !== undefined) extraFields.birth_place = user.birth_place?.trim() || null;
  if (user.birth_date !== undefined) extraFields.birth_date = toOptionalDate(user.birth_date);
  if (user.marital_status !== undefined) extraFields.marital_status = user.marital_status?.trim() || null;
  if (user.religion !== undefined) extraFields.religion = user.religion?.trim() || null;
  if (user.education !== undefined) extraFields.education = user.education?.trim() || null;
  if (user.phone !== undefined) extraFields.phone = user.phone?.trim() || null;
  if (user.emergency_phone !== undefined) extraFields.emergency_phone = user.emergency_phone?.trim() || null;
  if (user.address !== undefined) extraFields.address = user.address?.trim() || null;
  if (user.bank_account !== undefined) extraFields.bank_account = user.bank_account?.trim() || null;
  if (user.thp !== undefined && user.thp !== null && user.thp !== '') {
    const parsedThp = Number(user.thp);
    if (Number.isFinite(parsedThp)) extraFields.thp = parsedThp;
  }

  if (!existingEmp) {
    if (!user.createIfMissing) return null;
    const mappedStatus = user.status === 'resign' ? 'Resign' : 'Active';
    return prisma.hrEmployee.create({
      data: {
        user_id: uid,
        name: fullName || user.full_name_ktp?.trim() || emailLower,
        email: emailLower,
        login_email: emailLower,
        department: user.department?.trim() || 'General',
        role: user.roleName?.trim() || 'Staff',
        status: mappedStatus,
        ...extraFields,
      },
    });
  }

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
      ...(user.roleName ? { role: user.roleName } : {}),
      status: mappedStatus,
      ...extraFields,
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
