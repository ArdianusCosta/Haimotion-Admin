'use server'

import prisma from '@/lib/prisma'
import { requireAuth, requirePermission, hasPermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import { PostingEngine, COA_CODES } from '@/lib/finance-posting-engine'
import { notifyPayroll } from './notifications'
import { INITIAL_HR_EMPLOYEES, type HrEmployeeSeedRow } from '@/lib/hr/initial-employees'

function parseDateSafe(val?: string | Date | null): Date | null {
  if (!val) return null
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val
  const trimmed = String(val).trim()
  if (!trimmed) return null
  const d = new Date(trimmed)
  return isNaN(d.getTime()) ? null : d
}

function formatDateStr(d?: Date | null): string {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  if (isNaN(dt.getTime())) return ''
  return dt.toISOString().split('T')[0]
}

function mapHrEmployee(e: any) {
  return {
    id: e.id,
    userId: e.user_id ?? null,
    employeeCode: e.employee_code ?? '',
    nickname: e.nickname ?? '',
    fullNameKtp: e.full_name_ktp ?? '',
    name: e.name ?? '',
    thp: Number(e.thp ?? 0),
    status: e.status ?? 'Active',
    employmentStatus: e.employment_status ?? '',
    department: e.department ?? '',
    position: e.position ?? '',
    rankLevel: e.rank_level ?? '',
    workSchedule: e.work_schedule ?? '',
    joinDate: formatDateStr(e.join_date),
    endDate: formatDateStr(e.end_date),
    email: e.email ?? '',
    loginEmail: e.login_email ?? '',
    companyGmail: e.company_gmail ?? '',
    personalEmail: e.personal_email ?? '',
    role: e.role ?? 'Employee',
    gender: e.gender ?? '',
    nationality: e.nationality ?? 'WNI',
    nik: e.nik ?? '',
    birthPlace: e.birth_place ?? '',
    birthDate: formatDateStr(e.birth_date),
    maritalStatus: e.marital_status ?? '',
    religion: e.religion ?? '',
    education: e.education ?? '',
    phone: e.phone ?? '',
    emergencyPhone: e.emergency_phone ?? '',
    address: e.address ?? '',
    bankAccount: e.bank_account ?? '',
    sourceTimestamp: e.source_timestamp ?? '',
    salary: Number(e.thp ?? 0),
  }
}

function buildEmployeeData(data: any) {
  const thpRaw = data.thp ?? data.salary ?? 0
  const thpNum = typeof thpRaw === 'number' ? thpRaw : Number(String(thpRaw).replace(/[^\d.-]/g, '')) || 0
  return {
    employee_code: (data.employeeCode ?? data.employee_code ?? '').trim() || null,
    nickname: (data.nickname ?? '').trim() || null,
    full_name_ktp: (data.fullNameKtp ?? data.full_name_ktp ?? '').trim() || null,
    name: (data.name ?? data.fullNameKtp ?? data.full_name_ktp ?? data.nickname ?? 'Unnamed').trim(),
    thp: thpNum,
    status: (data.status ?? 'Active').trim() || 'Active',
    employment_status: (data.employmentStatus ?? data.employment_status ?? '').trim() || null,
    department: (data.department ?? 'General').trim() || 'General',
    position: (data.position ?? '').trim() || null,
    rank_level: (data.rankLevel ?? data.rank_level ?? '').trim() || null,
    work_schedule: (data.workSchedule ?? data.work_schedule ?? '').trim() || null,
    join_date: parseDateSafe(data.joinDate ?? data.join_date),
    end_date: parseDateSafe(data.endDate ?? data.end_date),
    email: (data.email ?? data.loginEmail ?? data.login_email ?? '').trim() || null,
    login_email: (data.loginEmail ?? data.login_email ?? '').trim() || null,
    company_gmail: (data.companyGmail ?? data.company_gmail ?? '').trim() || null,
    personal_email: (data.personalEmail ?? data.personal_email ?? '').trim() || null,
    role: (data.role ?? 'Employee').trim() || 'Employee',
    gender: (data.gender ?? '').trim() || null,
    nationality: (data.nationality ?? 'WNI').trim() || null,
    nik: (data.nik ?? '').trim() || null,
    birth_place: (data.birthPlace ?? data.birth_place ?? '').trim() || null,
    birth_date: parseDateSafe(data.birthDate ?? data.birth_date),
    marital_status: (data.maritalStatus ?? data.marital_status ?? '').trim() || null,
    religion: (data.religion ?? '').trim() || null,
    education: (data.education ?? '').trim() || null,
    phone: (data.phone ?? '').trim() || null,
    emergency_phone: (data.emergencyPhone ?? data.emergency_phone ?? '').trim() || null,
    address: (data.address ?? '').trim() || null,
    bank_account: (data.bankAccount ?? data.bank_account ?? '').trim() || null,
    source_timestamp: (data.sourceTimestamp ?? data.source_timestamp ?? '').trim() || null,
  }
}

async function ensureHrEmployeesSeeded() {
  const count = await prisma.hrEmployee.count()
  if (count === 0 && INITIAL_HR_EMPLOYEES.length > 0) {
    await prisma.hrEmployee.createMany({
      data: INITIAL_HR_EMPLOYEES.map(row => buildEmployeeData(row)),
    })
  }
}

// -----------------------------------------------------------------------------
// OVERVIEW & SUMMARY
// -----------------------------------------------------------------------------
export async function getHrOverview() {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  await ensureHrEmployeesSeeded()
  const [activeEmployeesCount, totalUsersCount, pendingLeaves, newCandidates] = await Promise.all([
    prisma.hrEmployee.count({ where: { status: 'Active' } }),
    prisma.user.count(),
    prisma.hrLeaveRequest.count({ where: { status: 'Pending' } }),
    prisma.hrCandidate.count({ where: { status: 'Applied' } })
  ])
  
  return {
    totalEmployees: activeEmployeesCount || totalUsersCount,
    activeLeaveRequests: pendingLeaves,
    openRoles: 3,
    newCandidates
  }
}

// -----------------------------------------------------------------------------
// EMPLOYEES DIRECTORY (32-field NEW Data Karyawan)
// -----------------------------------------------------------------------------
export async function getEmployees(filters?: { search?: string; status?: string }) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  await ensureHrEmployeesSeeded()

  const where: any = {}
  if (filters?.status && filters.status !== 'All') {
    where.status = filters.status
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim()
    where.OR = [
      { name: { contains: q } },
      { full_name_ktp: { contains: q } },
      { nickname: { contains: q } },
      { employee_code: { contains: q } },
      { email: { contains: q } },
      { login_email: { contains: q } },
      { department: { contains: q } },
      { position: { contains: q } },
      { phone: { contains: q } },
      { nik: { contains: q } },
    ]
  }

  const rows = await prisma.hrEmployee.findMany({
    where,
    orderBy: [{ status: 'asc' }, { id: 'asc' }],
  })

  return rows.map(mapHrEmployee)
}

export async function createEmployee(data: any) {
  const user = await requireAuth()
  requirePermission(user, 'hr.create')
  const payload = buildEmployeeData(data)
  const created = await prisma.hrEmployee.create({ data: payload })
  await logActivity({
    userId: user.id,
    activityType: 'hr_employee_created',
    description: `Menambahkan karyawan baru: ${created.name}${created.employee_code ? ` (${created.employee_code})` : ''} - ${created.department}`,
  })
  return mapHrEmployee(created)
}

export async function updateEmployee(id: number, data: any) {
  const user = await requireAuth()
  requirePermission(user, 'hr.update')
  const payload = buildEmployeeData(data)
  const updated = await prisma.hrEmployee.update({
    where: { id },
    data: payload,
  })
  await logActivity({
    userId: user.id,
    activityType: 'hr_employee_updated',
    description: `Memperbarui data karyawan: ${updated.name}${updated.employee_code ? ` (${updated.employee_code})` : ''} [${updated.status}]`,
  })
  return mapHrEmployee(updated)
}

export async function deleteEmployee(id: number) {
  const user = await requireAuth()
  requirePermission(user, 'hr.delete')
  const existing = await prisma.hrEmployee.findUnique({ where: { id } })
  if (!existing) throw new Error('Employee not found')
  await prisma.hrEmployee.delete({ where: { id } })
  await logActivity({
    userId: user.id,
    activityType: 'hr_employee_deleted',
    description: `Menghapus data karyawan: ${existing.name}${existing.employee_code ? ` (${existing.employee_code})` : ''}`,
  })
  return { success: true }
}

export async function importEmployees(rows: HrEmployeeSeedRow[]) {
  const user = await requireAuth()
  requirePermission(user, 'hr.create')
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Tidak ada baris data karyawan untuk diimpor.')
  }

  let imported = 0
  let updated = 0

  for (const row of rows) {
    const payload = buildEmployeeData(row)
    if (!payload.name || payload.name === 'Unnamed') continue

    if (payload.employee_code) {
      const existing = await prisma.hrEmployee.findFirst({
        where: { employee_code: payload.employee_code },
      })
      if (existing) {
        await prisma.hrEmployee.update({ where: { id: existing.id }, data: payload })
        updated++
        continue
      }
    }

    await prisma.hrEmployee.create({ data: payload })
    imported++
  }

  await logActivity({
    userId: user.id,
    activityType: 'hr_employee_imported',
    description: `Mengimpor data karyawan (${imported} baru, ${updated} diperbarui dari ${rows.length} baris)`,
  })

  return { imported, updated, total: imported + updated }
}

// -----------------------------------------------------------------------------
// ATTENDANCE & LEAVES (FULL CRUD & APPROVALS)
// -----------------------------------------------------------------------------
export async function getAttendances() {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  return prisma.hrAttendance.findMany({
    orderBy: { date: 'desc' },
    include: { employee: true }
  })
}

export async function createAttendance(data: {
  employeeId: number
  date: string | Date
  timeIn?: string | null
  timeOut?: string | null
  status: string
  approvalStatus?: string
  attachment?: string | null
  notes?: string | null
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = parseInt(auth.id, 10)

  const attendance = await prisma.hrAttendance.create({
    data: {
      employee_id: Number(data.employeeId),
      date: new Date(data.date),
      time_in: data.timeIn || null,
      time_out: data.timeOut || null,
      status: data.status || 'Present',
      approval_status: data.approvalStatus || (['Sick', 'Permit', 'Sakit', 'Izin'].includes(data.status) ? 'Pending' : 'Approved'),
      attachment: data.attachment || null,
      notes: data.notes || null,
    },
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created attendance record for employee ${data.employeeId} on ${data.date}`
  })

  return attendance
}

export async function updateAttendance(id: number, data: {
  employeeId?: number
  date?: string | Date
  timeIn?: string | null
  timeOut?: string | null
  status?: string
  approvalStatus?: string
  attachment?: string | null
  notes?: string | null
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const updateData: any = {}
  if (data.employeeId !== undefined) updateData.employee_id = Number(data.employeeId)
  if (data.date !== undefined) updateData.date = new Date(data.date)
  if (data.timeIn !== undefined) updateData.time_in = data.timeIn
  if (data.timeOut !== undefined) updateData.time_out = data.timeOut
  if (data.status !== undefined) updateData.status = data.status
  if (data.approvalStatus !== undefined) updateData.approval_status = data.approvalStatus
  if (data.attachment !== undefined) updateData.attachment = data.attachment
  if (data.notes !== undefined) updateData.notes = data.notes

  const attendance = await prisma.hrAttendance.update({
    where: { id },
    data: updateData,
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated attendance record ${id}`
  })

  return attendance
}

export async function updateAttendanceApproval(id: number, approval_status: string) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const attendance = await prisma.hrAttendance.update({
    where: { id },
    data: { approval_status },
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated attendance approval for ${id} to ${approval_status}`
  })

  return attendance
}

export async function deleteAttendance(id: number) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.delete')
  const uid = parseInt(auth.id, 10)

  await prisma.hrAttendance.delete({
    where: { id }
  })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Deleted attendance record ${id}`
  })

  return { success: true }
}

export async function importAttendances(data: any[]) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  
  const mapped = data.map(item => ({
    employee_id: parseInt(String(item.employee_id)),
    date: new Date(item.date),
    time_in: item.time_in,
    time_out: item.time_out,
    status: item.status,
    notes: item.notes || null,
  }))

  const result = await prisma.hrAttendance.createMany({
    data: mapped,
    skipDuplicates: true,
  })
  
  await logActivity({
    userId: parseInt(auth.id, 10),
    activityType: 'import',
    description: `Imported ${result.count} attendance records`
  })
  
  return result;
}

// -----------------------------------------------------------------------------
// ATTENDANCE SUMMARY CRUD
// -----------------------------------------------------------------------------
export async function getAttendanceSummaries() {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  return prisma.hrAttendanceSummary.findMany({
    orderBy: { created_at: 'desc' },
    include: { employee: true }
  })
}

export async function createAttendanceSummary(data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = parseInt(auth.id, 10)

  const summary = await prisma.hrAttendanceSummary.create({
    data: {
      employee_id: Number(data.employeeId),
      period: data.period,
      department: data.department || null,
      work_hours_standard: data.workHoursStandard ? parseFloat(data.workHoursStandard) : null,
      work_hours_actual: data.workHoursActual ? parseFloat(data.workHoursActual) : null,
      late_hours: data.lateHours ? parseInt(data.lateHours) : 0,
      late_minutes: data.lateMinutes ? parseInt(data.lateMinutes) : 0,
      early_leave_hours: data.earlyLeaveHours ? parseInt(data.earlyLeaveHours) : 0,
      early_leave_minutes: data.earlyLeaveMinutes ? parseInt(data.earlyLeaveMinutes) : 0,
      overtime_normal: data.overtimeNormal ? parseFloat(data.overtimeNormal) : 0,
      overtime_special: data.overtimeSpecial ? parseFloat(data.overtimeSpecial) : 0,
      attendance_days_standard: data.attendanceDaysStandard ? parseFloat(data.attendanceDaysStandard) : 0,
      attendance_days_actual: data.attendanceDaysActual ? parseFloat(data.attendanceDaysActual) : 0,
      business_trip_days: data.businessTripDays ? parseInt(data.businessTripDays) : 0,
      absent_days: data.absentDays ? parseInt(data.absentDays) : 0,
      leave_days: data.leaveDays ? parseInt(data.leaveDays) : 0,
      percentage: data.percentage ? parseFloat(data.percentage) : null,
      status: data.status || 'Approved',
      notes: data.notes || null,
    },
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created attendance summary for employee ${data.employeeId} period ${data.period}`
  })

  return summary
}

export async function updateAttendanceSummary(id: number, data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const updateData: any = {}
  if (data.employeeId !== undefined) updateData.employee_id = Number(data.employeeId)
  if (data.period !== undefined) updateData.period = data.period
  if (data.department !== undefined) updateData.department = data.department
  if (data.workHoursStandard !== undefined) updateData.work_hours_standard = parseFloat(data.workHoursStandard)
  if (data.workHoursActual !== undefined) updateData.work_hours_actual = parseFloat(data.workHoursActual)
  if (data.lateHours !== undefined) updateData.late_hours = parseInt(data.lateHours)
  if (data.lateMinutes !== undefined) updateData.late_minutes = parseInt(data.lateMinutes)
  if (data.earlyLeaveHours !== undefined) updateData.early_leave_hours = parseInt(data.earlyLeaveHours)
  if (data.earlyLeaveMinutes !== undefined) updateData.early_leave_minutes = parseInt(data.earlyLeaveMinutes)
  if (data.overtimeNormal !== undefined) updateData.overtime_normal = parseFloat(data.overtimeNormal)
  if (data.overtimeSpecial !== undefined) updateData.overtime_special = parseFloat(data.overtimeSpecial)
  if (data.attendanceDaysStandard !== undefined) updateData.attendance_days_standard = parseFloat(data.attendanceDaysStandard)
  if (data.attendanceDaysActual !== undefined) updateData.attendance_days_actual = parseFloat(data.attendanceDaysActual)
  if (data.businessTripDays !== undefined) updateData.business_trip_days = parseInt(data.businessTripDays)
  if (data.absentDays !== undefined) updateData.absent_days = parseInt(data.absentDays)
  if (data.leaveDays !== undefined) updateData.leave_days = parseInt(data.leaveDays)
  if (data.percentage !== undefined) updateData.percentage = parseFloat(data.percentage)
  if (data.status !== undefined) updateData.status = data.status
  if (data.notes !== undefined) updateData.notes = data.notes

  const summary = await prisma.hrAttendanceSummary.update({
    where: { id },
    data: updateData,
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated attendance summary ${id}`
  })

  return summary
}

export async function deleteAttendanceSummary(id: number) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.delete')
  const uid = parseInt(auth.id, 10)

  await prisma.hrAttendanceSummary.delete({
    where: { id }
  })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Deleted attendance summary ${id}`
  })

  return { success: true }
}

export async function importAttendanceSummaries(data: any[]) {
  const user = await requireAuth()
  requirePermission(user, 'hr.create')
  
  const mapped = data.map(item => ({
    employee_id: parseInt(String(item.employee_id)),
    period: item.period || '',
    department: item.department || null,
    work_hours_standard: item.work_hours_standard || null,
    work_hours_actual: item.work_hours_actual || null,
    late_hours: item.late_hours || null,
    late_minutes: item.late_minutes || null,
    early_leave_hours: item.early_leave_hours || null,
    early_leave_minutes: item.early_leave_minutes || null,
    overtime_normal: item.overtime_normal || null,
    overtime_special: item.overtime_special || null,
    attendance_days_standard: item.attendance_days_standard || null,
    attendance_days_actual: item.attendance_days_actual || null,
    business_trip_days: item.business_trip_days || null,
    absent_days: item.absent_days || null,
    leave_days: item.leave_days || null,
    percentage: item.percentage || null,
  }))

  return prisma.hrAttendanceSummary.createMany({
    data: mapped,
    skipDuplicates: true,
  })
}

// -----------------------------------------------------------------------------
// LEAVE REQUESTS (FULL CRUD & APPROVALS)
// -----------------------------------------------------------------------------
export async function getLeaves() {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  return prisma.hrLeaveRequest.findMany({
    orderBy: { start_date: 'desc' },
    include: { employee: true }
  })
}

export async function createLeaveRequest(data: {
  employeeId: number
  type: string
  startDate: string | Date
  endDate: string | Date
  reason: string
  attachment?: string | null
  status?: string
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = parseInt(auth.id, 10)

  // Selalu set status pengajuan baru ke 'Pending' untuk masuk antrean approval
  const leave = await prisma.hrLeaveRequest.create({
    data: {
      employee_id: Number(data.employeeId),
      type: data.type,
      start_date: new Date(data.startDate),
      end_date: new Date(data.endDate),
      reason: data.reason,
      attachment: data.attachment || null,
      status: 'Pending'
    },
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created leave request (${data.type}) for employee ${data.employeeId}`
  })

  return leave
}

export async function updateLeaveRequest(id: number, data: {
  employeeId?: number
  type?: string
  startDate?: string | Date
  endDate?: string | Date
  reason?: string
  attachment?: string | null
  status?: string
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const existing = await prisma.hrLeaveRequest.findUnique({
    where: { id }
  })
  if (!existing) {
    throw new Error('Permohonan tidak ditemukan')
  }

  const updateData: any = {}
  if (data.employeeId !== undefined) updateData.employee_id = Number(data.employeeId)
  if (data.type !== undefined) updateData.type = data.type
  if (data.startDate !== undefined) updateData.start_date = new Date(data.startDate)
  if (data.endDate !== undefined) updateData.end_date = new Date(data.endDate)
  if (data.reason !== undefined) updateData.reason = data.reason
  if (data.attachment !== undefined) updateData.attachment = data.attachment
  
  // Status hanya boleh diubah jika status sebelumnya masih 'Pending'
  const isExistingPending = (existing.status || 'Pending').toLowerCase() === 'pending'
  if (data.status !== undefined && isExistingPending) {
    updateData.status = data.status
  }

  const leave = await prisma.hrLeaveRequest.update({
    where: { id },
    data: updateData,
    include: { employee: true }
  })

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated leave request ${id}`
  })

  return leave
}

export async function updateLeaveStatus(id: number, status: string) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const existing = await prisma.hrLeaveRequest.findUnique({
    where: { id }
  })
  if (!existing) {
    throw new Error('Permohonan tidak ditemukan')
  }

  // Jika sudah disetujui atau ditolak, status tidak dapat diubah kembali
  const isExistingPending = (existing.status || 'Pending').toLowerCase() === 'pending'
  if (!isExistingPending) {
    throw new Error(`Permohonan telah berstatus "${existing.status}" dan statusnya sudah terkunci tidak dapat diubah lagi.`)
  }

  const leave = await prisma.hrLeaveRequest.update({
    where: { id },
    data: { status },
    include: { employee: true }
  })
  
  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated leave request ${id} to ${status}`
  })
  
  return leave;
}

export async function deleteLeaveRequest(id: number) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.delete')
  const uid = parseInt(auth.id, 10)

  await prisma.hrLeaveRequest.delete({
    where: { id }
  })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Deleted leave request ${id}`
  })

  return { success: true }
}

// -----------------------------------------------------------------------------
// PAYROLL
// -----------------------------------------------------------------------------
export async function getPayrolls() {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  return prisma.hrPayroll.findMany({
    orderBy: { created_at: 'desc' },
    include: { employee: true }
  })
}

export async function getMyPayslips(payrollId?: number) {
  const user = await requireAuth()
  const uid = Number(user.id)
  const canViewAll = hasPermission(user, 'hr.view')

  const myPayrolls = await prisma.hrPayroll.findMany({
    where: {
      employee_id: uid,
      status: 'Paid',
    },
    include: {
      employee: {
        select: {
          id: true,
          firstname: true,
          lastname: true,
          email: true,
          nik: true,
          role: { select: { name: true } },
        },
      },
    },
    orderBy: [{ period: 'desc' }, { created_at: 'desc' }],
  })

  let selectedPayroll = payrollId
    ? myPayrolls.find((p) => p.id === payrollId) || null
    : myPayrolls[0] || null

  if (!selectedPayroll && payrollId && canViewAll) {
    selectedPayroll = await prisma.hrPayroll.findUnique({
      where: { id: payrollId },
      include: {
        employee: {
          select: {
            id: true,
            firstname: true,
            lastname: true,
            email: true,
            nik: true,
            role: { select: { name: true } },
          },
        },
      },
    })
  }

  return JSON.parse(JSON.stringify({
    payslips: myPayrolls,
    selected: selectedPayroll,
  }))
}

export async function deleteMyPayslip(payrollId: number) {
  const auth = await requireAuth()
  const uid = Number(auth.id)
  const id = Number(payrollId)
  if (!Number.isFinite(id) || id <= 0) {
    throw new Error('ID slip gaji tidak valid.')
  }

  const existing = await prisma.hrPayroll.findUnique({
    where: { id },
    include: { employee: true },
  })
  if (!existing) {
    throw new Error('Slip gaji tidak ditemukan.')
  }

  const canDelete = Number(existing.employee_id) === uid || hasPermission(auth, 'hr.delete')
  if (!canDelete) {
    throw new Error('Anda tidak memiliki izin untuk menghapus slip gaji ini.')
  }

  await prisma.financeExpense.deleteMany({
    where: { payroll_id: id, status: 'Pending' },
  }).catch(() => {})

  await prisma.hrPayroll.delete({ where: { id } })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Deleted payslip #${id} (${existing.employee?.name || 'Karyawan'} - ${existing.period})`,
  })

  return { success: true }
}

export async function createPayroll(data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = parseInt(auth.id, 10)

  const employee = await prisma.user.findUnique({
    where: { id: parseInt(data.employeeId, 10) }
  })
  const netPay = data.basicSalary + (data.allowance || 0) - (data.deduction || 0)

  const payroll = await prisma.hrPayroll.create({
    data: {
      employee_id: parseInt(data.employeeId, 10),
      period: data.period,
      basic_salary: data.basicSalary,
      allowance: data.allowance || 0,
      deduction: data.deduction || 0,
      net_pay: netPay,
      status: data.status || 'Pending'
    }
  })

  // Otomatis masukkan ke antrean Pengeluaran di Finance
  if (netPay > 0) {
    try {
      const category = await prisma.financeCategory.findFirst({
        where: { name: { contains: 'Gaji' } }
      })
      await prisma.financeExpense.create({
        data: {
          date: new Date(),
          description: `Gaji Karyawan: ${employee?.name || 'Karyawan'} (Periode ${data.period})`,
          category: 'Salaries',
          category_id: category?.id || null,
          amount: netPay,
          vendor: employee?.name || 'Karyawan',
          status: 'Pending',
          payroll_id: payroll.id,
          created_by: uid
        }
      })
    } catch (err) {
      console.error('Error auto-creating finance expense for payroll:', err)
    }
  }

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created payroll for employee ${data.employeeId} period ${data.period}`
  })

  if (String(payroll.status).toLowerCase() === 'paid') {
    notifyPayroll({
      employeeId: parseInt(data.employeeId, 10),
      period: data.period,
      netPay,
      status: payroll.status,
      payrollId: payroll.id,
    }).catch(err => console.warn('Payroll create notification error:', err))
  }

  return payroll;
}

export async function updatePayroll(data: {
  id: number
  status: string
  paymentProof?: string | null
  paymentDate?: string | null
  notes?: string | null
  syncToFinance?: boolean
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = parseInt(auth.id, 10)

  const existing = await prisma.hrPayroll.findUnique({
    where: { id: data.id },
    include: { employee: true }
  })
  if (!existing) throw new Error('Payroll record not found.')

  let paymentDateVal: Date | null = null
  if (data.paymentDate) {
    paymentDateVal = new Date(data.paymentDate)
  } else if (data.status === 'Paid') {
    paymentDateVal = existing.payment_date || new Date()
  }

  const updated = await prisma.hrPayroll.update({
    where: { id: data.id },
    data: {
      status: data.status,
      payment_proof: data.paymentProof !== undefined ? data.paymentProof : existing.payment_proof,
      payment_date: paymentDateVal,
      notes: data.notes !== undefined ? data.notes : existing.notes
    },
    include: { employee: true }
  })

  // Optional: Sync to Finance Expenses if marked as Paid
  if (data.syncToFinance && data.status === 'Paid' && updated.net_pay > 0) {
    try {
      const categoryName = 'Gaji & Upah'
      const category = await prisma.financeCategory.findFirst({
        where: { name: { contains: 'Gaji' } }
      })

      const createdExpense = await prisma.financeExpense.create({
        data: {
          date: paymentDateVal || new Date(),
          description: `Gaji Karyawan: ${updated.employee.name || 'Karyawan'} (Periode ${updated.period})`,
          category: category?.name || categoryName,
          category_id: category?.id || null,
          amount: updated.net_pay,
          vendor: updated.employee.name || 'Karyawan',
          status: 'Paid',
          created_by: uid
        }
      })

      // Posting Double-Entry General Ledger untuk Payroll
      try {
        const salaryCoaId = await PostingEngine.resolveCOAId(prisma, COA_CODES.BEBAN_GAJI)
        const bankCoaId = await PostingEngine.resolveCOAId(prisma, COA_CODES.BANK_MANDIRI)
        await PostingEngine.postJournal(prisma, {
          entryDate: paymentDateVal || new Date(),
          sourceType: 'PAYROLL_PAYMENT',
          sourceId: updated.id,
          postingType: 'ORIGINAL',
          eventId: `PAY-${updated.id}`,
          referenceNo: `PAYROLL-${updated.period}-${updated.id}`,
          description: `Pembayaran Gaji Karyawan: ${updated.employee.name} (Periode ${updated.period})`,
          lines: [
            { coa_id: salaryCoaId, debit: updated.net_pay, credit: 0, line_memo: `Beban Gaji ${updated.employee.name}` },
            { coa_id: bankCoaId, debit: 0, credit: updated.net_pay, line_memo: `Pencairan via Rekening Payroll Mandiri` }
          ],
          createdBy: uid
        })
      } catch (postErr) {
        console.error('Error posting double-entry journal for payroll:', postErr)
      }
    } catch (err) {
      console.error('Error syncing payroll to finance expense:', err)
    }
  }

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated payroll status for ${updated.employee.name} (${updated.period}) to ${data.status}`
  })

  if (data.status && data.status !== existing.status && String(updated.status).toLowerCase() === 'paid') {
    notifyPayroll({
      employeeId: updated.employee_id,
      period: updated.period,
      netPay: updated.net_pay,
      status: updated.status,
      payrollId: updated.id,
    }).catch(err => console.warn('Payroll update notification error:', err))
  }

  return updated
}

export async function deletePayroll(id: number) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.delete')
  const uid = parseInt(auth.id, 10)

  const existing = await prisma.hrPayroll.findUnique({
    where: { id },
    include: { employee: true }
  })
  if (!existing) throw new Error('Payroll record not found.')

  // Juga hapus dari antrean pengeluaran finance jika masih Pending
  await prisma.financeExpense.deleteMany({
    where: { payroll_id: id, status: 'Pending' }
  }).catch(() => {})

  await prisma.hrPayroll.delete({ where: { id } })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Deleted payroll record for ${existing.employee.name} period ${existing.period}`
  })

  return { success: true }
}

export async function exportPayrollsCsv() {
  const user = await requireAuth()
  requirePermission(user, 'hr.export')
  const payrolls = await prisma.hrPayroll.findMany({
    orderBy: { created_at: 'desc' },
    include: { employee: true }
  })
  
  const header = 'ID,Employee Name,Period,Basic Salary,Allowance,Deduction,Net Pay,Status,Payment Date,Notes,Payment Proof\n'
  const rows = payrolls.map(p => 
    `${p.id},"${p.employee?.name || ''}",${p.period},${p.basic_salary},${p.allowance},${p.deduction},${p.net_pay},${p.status},"${p.payment_date ? p.payment_date.toISOString().slice(0, 10) : ''}","${(p.notes || '').replace(/"/g, '""')}","${p.payment_proof || ''}"`
  ).join('\n')
  
  return header + rows
}

// -----------------------------------------------------------------------------
// RECRUITMENT (ATS)
// -----------------------------------------------------------------------------
export async function getCandidates(filters?: { search?: string }) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  
  const where: any = {}
  if (filters?.search) {
    where.OR = [
      { name: { contains: filters.search } },
      { role_applied: { contains: filters.search } }
    ]
  }
  
  return prisma.hrCandidate.findMany({
    where,
    orderBy: { applied_date: 'desc' }
  })
}

export async function updateCandidateStatus(id: number, status: string) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const candidate = await prisma.hrCandidate.update({
    where: { id },
    data: { status }
  })
  
  await logActivity({
    userId: parseInt(auth.id, 10),
    activityType: 'update',
    description: `Updated candidate ${candidate.name} status to ${status}`
  })
  
  return candidate;
}

export async function createCandidate(data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const candidate = await prisma.hrCandidate.create({
    data: {
      name: data.name,
      email: data.email,
      role_applied: data.roleApplied,
      applied_date: data.appliedDate ? new Date(data.appliedDate) : new Date(),
      rating: data.rating || 0,
      status: data.status || 'Applied'
    }
  })
  
  await logActivity({
    userId: parseInt(auth.id, 10),
    activityType: 'create',
    description: `Created candidate ${candidate.name} for ${candidate.role_applied}`
  })
  
  return candidate;
}
