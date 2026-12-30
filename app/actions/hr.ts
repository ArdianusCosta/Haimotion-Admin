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

// Helper: match fingerprint Nama / User ID to HrEmployee & User
async function buildEmployeeMatcher() {
  const [hrEmployees, users] = await Promise.all([
    prisma.hrEmployee.findMany({
      select: { id: true, user_id: true, name: true, nickname: true, full_name_ktp: true, employee_code: true, department: true }
    }),
    prisma.user.findMany({
      select: { id: true, name: true, email: true }
    })
  ])

  const norm = (v?: string | null) => (v || '').trim().toLowerCase().replace(/\s+/g, ' ')

  return (rawName?: string | null, rawUserId?: string | number | null) => {
    const q = norm(rawName)
    let matchedHr: (typeof hrEmployees)[number] | undefined
    if (q) {
      matchedHr =
        hrEmployees.find(e => norm(e.nickname) === q || norm(e.name) === q || norm(e.full_name_ktp) === q) ||
        hrEmployees.find(e => {
          const n = norm(e.name)
          const nick = norm(e.nickname)
          const full = norm(e.full_name_ktp)
          const qFirst = q.split(' ')[0]
          return (
            (n && (n.includes(q) || q.includes(n) || (qFirst.length >= 3 && n.split(' ')[0] === qFirst))) ||
            (nick && (nick.includes(q) || q.includes(nick))) ||
            (full && (full.includes(q) || q.includes(full)))
          )
        })
    }
    let userId: number | null = matchedHr?.user_id ?? null
    if (!userId && q) {
      const matchedUser = users.find(u => {
        const un = norm(u.name)
        return un === q || un.includes(q) || q.includes(un)
      })
      if (matchedUser) userId = matchedUser.id
    }
    if (!userId && rawUserId && !isNaN(Number(rawUserId))) {
      const byId = users.find(u => u.id === Number(rawUserId))
      if (byId) userId = byId.id
    }
    return {
      hrEmployeeId: matchedHr?.id ?? null,
      userId,
      matchedName: matchedHr?.name || (rawName ? String(rawName).trim() : null),
      department: matchedHr?.department || null
    }
  }
}

function parsePeriodParts(period?: string | null, dateVal?: Date | string | null) {
  if (period && /^\d{4}-\d{2}$/.test(period.trim())) {
    const [y, m] = period.trim().split('-').map(Number)
    return { period: period.trim(), year: y, month: m }
  }
  if (dateVal) {
    const d = new Date(dateVal)
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear()
      const m = d.getMonth() + 1
      return { period: `${y}-${String(m).padStart(2, '0')}`, year: y, month: m }
    }
  }
  return { period: null, year: null, month: null }
}

// -----------------------------------------------------------------------------
// ATTENDANCE & LEAVES (FULL CRUD & APPROVALS)
// -----------------------------------------------------------------------------
export async function getAttendances(filters?: {
  period?: string
  year?: number
  month?: number
  abnormalOnly?: boolean
}) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  const where: any = {}
  if (filters?.period && filters.period !== 'ALL') {
    where.period = filters.period
  } else if (filters?.year && filters?.month) {
    where.year = filters.year
    where.month = filters.month
  } else if (filters?.year) {
    where.year = filters.year
  }
  if (filters?.abnormalOnly) {
    where.is_abnormal = true
  }
  return prisma.hrAttendance.findMany({
    where,
    orderBy: [{ date: 'desc' }, { id: 'desc' }],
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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)
  const matchEmployee = await buildEmployeeMatcher()

  if (!Array.isArray(data) || data.length === 0) {
    return { count: 0, period: null }
  }

  // Group periods + source_format so re-importing the same month replaces stale rows cleanly
  const scopeSet = new Map<string, { period: string; sourceFormat: string }>()
  const prepared: any[] = []

  for (const item of data) {
    const rawDate = item.date
    const parsedDate = rawDate ? new Date(rawDate) : null
    if (!parsedDate || isNaN(parsedDate.getTime())) continue

    const parts = parsePeriodParts(item.period, parsedDate)
    const matched = matchEmployee(item.employee_name || item.nama, item.fingerprint_user_id || item.employee_id)
    const empName = (item.employee_name || item.nama || matched.matchedName || 'Karyawan').trim()
    const sourceFormat = String(item.source_format || 'daily_excel')

    if (parts.period) {
      scopeSet.set(`${parts.period}::${sourceFormat}`, { period: parts.period, sourceFormat })
    }

    const lateMinutes = Number(item.late_minutes || 0) || 0
    const earlyLeaveMinutes = Number(item.early_leave_minutes || 0) || 0
    const totalAbnormal = Number(item.total_abnormal_minutes ?? (lateMinutes + earlyLeaveMinutes)) || 0

    prepared.push({
      employee_id: matched.userId,
      hr_employee_id: matched.hrEmployeeId,
      fingerprint_user_id: item.fingerprint_user_id ? String(item.fingerprint_user_id) : null,
      employee_name: empName,
      department: item.department || matched.department || null,
      period: parts.period,
      year: parts.year,
      month: parts.month,
      date: parsedDate,
      time_in: item.time_in || null,
      time_out: item.time_out || null,
      late_minutes: lateMinutes,
      early_leave_minutes: earlyLeaveMinutes,
      total_abnormal_minutes: totalAbnormal,
      is_abnormal: Boolean(item.is_abnormal || lateMinutes > 0 || earlyLeaveMinutes > 0 || item.status === 'Absent' || item.status === 'Late'),
      source_format: sourceFormat,
      status: item.status || 'Present',
      approval_status: item.approval_status || 'Approved',
      notes: item.notes || null,
    })
  }

  for (const scope of scopeSet.values()) {
    await prisma.hrAttendance.deleteMany({
      where: { period: scope.period, source_format: scope.sourceFormat }
    })
  }

  const result = prepared.length > 0
    ? await prisma.hrAttendance.createMany({ data: prepared, skipDuplicates: true })
    : { count: 0 }

  // Sync absent_dates / late_dates into existing HrAttendanceSummary rows for the imported periods
  const periods = Array.from(new Set(prepared.map(p => p.period).filter(Boolean)))
  for (const p of periods) {
    const monthRows = await prisma.hrAttendance.findMany({
      where: { period: p, is_abnormal: true },
      orderBy: { date: 'asc' }
    })
    const byKey = new Map<string, { absentDays: number[]; lateDays: number[] }>()
    for (const r of monthRows) {
      const key = r.hr_employee_id
        ? `hr:${r.hr_employee_id}`
        : `name:${(r.employee_name || '').trim().toLowerCase()}`
      if (!byKey.has(key)) byKey.set(key, { absentDays: [], lateDays: [] })
      const bucket = byKey.get(key)!
      const dayNum = new Date(r.date).getDate()
      if ((r.status || '').toLowerCase() === 'absent') {
        if (!bucket.absentDays.includes(dayNum)) bucket.absentDays.push(dayNum)
      } else if ((r.late_minutes || 0) > 0 || (r.early_leave_minutes || 0) > 0 || (r.status || '').toLowerCase() === 'late') {
        if (!bucket.lateDays.includes(dayNum)) bucket.lateDays.push(dayNum)
      }
    }

    const summaries = await prisma.hrAttendanceSummary.findMany({ where: { period: p } })
    for (const sum of summaries) {
      const key = sum.hr_employee_id
        ? `hr:${sum.hr_employee_id}`
        : `name:${(sum.employee_name || '').trim().toLowerCase()}`
      const bucket = byKey.get(key)
      if (bucket) {
        await prisma.hrAttendanceSummary.update({
          where: { id: sum.id },
          data: {
            absent_dates: bucket.absentDays.length > 0 ? bucket.absentDays.sort((a, b) => a - b).join(',') : sum.absent_dates,
            late_dates: bucket.lateDays.length > 0 ? bucket.lateDays.sort((a, b) => a - b).join(',') : sum.late_dates,
            late_count: bucket.lateDays.length > 0 ? bucket.lateDays.length : sum.late_count,
          }
        })
      }
    }
  }

  await logActivity({
    userId: uid,
    activityType: 'import',
    description: `Imported ${result.count} attendance records (${periods.join(', ') || 'mixed period'})`
  })

  return { count: result.count, period: periods[0] || null }
}

// -----------------------------------------------------------------------------
// ATTENDANCE SUMMARY CRUD
// -----------------------------------------------------------------------------
export async function getAttendanceSummaries(filters?: {
  period?: string
  year?: number
  month?: number
}) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  const where: any = {}
  if (filters?.period && filters.period !== 'ALL') {
    where.period = filters.period
  } else if (filters?.year && filters?.month) {
    where.year = filters.year
    where.month = filters.month
  } else if (filters?.year) {
    where.year = filters.year
  }
  return prisma.hrAttendanceSummary.findMany({
    where,
    orderBy: [{ period: 'desc' }, { employee_name: 'asc' }, { created_at: 'desc' }],
    include: { employee: true }
  })
}

export async function createAttendanceSummary(data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = Number(auth.id)
  const matchEmployee = await buildEmployeeMatcher()

  if (!Array.isArray(data) || data.length === 0) {
    return { count: 0, period: null }
  }

  const periods = Array.from(new Set(data.map(d => String(d.period || '').trim()).filter(Boolean)))
  // Load existing abnormal attendance rows for these periods to enrich absent_dates & late_dates
  const abnormalRows = periods.length > 0
    ? await prisma.hrAttendance.findMany({
        where: { period: { in: periods }, is_abnormal: true },
        orderBy: { date: 'asc' }
      })
    : []

  const abMap = new Map<string, { absentDays: number[]; lateDays: number[] }>()
  for (const r of abnormalRows) {
    const key = `${r.period}::${r.hr_employee_id ? `hr:${r.hr_employee_id}` : `name:${(r.employee_name || '').trim().toLowerCase()}`}`
    if (!abMap.has(key)) abMap.set(key, { absentDays: [], lateDays: [] })
    const b = abMap.get(key)!
    const dayNum = new Date(r.date).getDate()
    if ((r.status || '').toLowerCase() === 'absent') {
      if (!b.absentDays.includes(dayNum)) b.absentDays.push(dayNum)
    } else if ((r.late_minutes || 0) > 0 || (r.early_leave_minutes || 0) > 0 || (r.status || '').toLowerCase() === 'late') {
      if (!b.lateDays.includes(dayNum)) b.lateDays.push(dayNum)
    }
  }

  // Replace existing summaries for the same imported periods to prevent duplicates
  if (periods.length > 0) {
    await prisma.hrAttendanceSummary.deleteMany({
      where: { period: { in: periods } }
    })
  }

  const mapped = data.map(item => {
    const period = String(item.period || new Date().toISOString().slice(0, 7)).trim()
    const parts = parsePeriodParts(period, null)
    const matched = matchEmployee(item.employee_name || item.nama, item.fingerprint_user_id || item.employee_id)
    const empName = (item.employee_name || item.nama || matched.matchedName || 'Karyawan').trim()
    const lookupKey = `${period}::${matched.hrEmployeeId ? `hr:${matched.hrEmployeeId}` : `name:${empName.toLowerCase()}`}`
    const ab = abMap.get(lookupKey)

    const stdDays = item.attendance_days_standard != null ? Number(item.attendance_days_standard) : 22
    const actDays = item.attendance_days_actual != null ? Number(item.attendance_days_actual) : 0
    const pct = item.percentage != null
      ? Number(item.percentage)
      : (stdDays > 0 ? Math.round((actDays / stdDays) * 1000) / 10 : 0)

    const lateDaysStr = item.late_dates || (ab && ab.lateDays.length > 0 ? ab.lateDays.sort((a, b) => a - b).join(',') : null)
    const absentDaysStr = item.absent_dates || (ab && ab.absentDays.length > 0 ? ab.absentDays.sort((a, b) => a - b).join(',') : null)
    const lateCountVal = item.late_count != null
      ? Number(item.late_count)
      : (ab && ab.lateDays.length > 0 ? ab.lateDays.length : ((Number(item.late_minutes || 0) > 0 || Number(item.late_hours || 0) > 0) ? 1 : 0))

    return {
      employee_id: matched.userId,
      hr_employee_id: matched.hrEmployeeId,
      fingerprint_user_id: item.fingerprint_user_id ? String(item.fingerprint_user_id) : null,
      employee_name: empName,
      period,
      year: parts.year,
      month: parts.month,
      department: item.department || matched.department || null,
      work_hours_standard: item.work_hours_standard != null ? Number(item.work_hours_standard) : null,
      work_hours_actual: item.work_hours_actual != null ? Number(item.work_hours_actual) : null,
      late_hours: Number(item.late_hours || 0),
      late_minutes: Number(item.late_minutes || 0),
      late_count: lateCountVal,
      late_dates: lateDaysStr,
      early_leave_hours: Number(item.early_leave_hours || 0),
      early_leave_minutes: Number(item.early_leave_minutes || 0),
      overtime_normal: Number(item.overtime_normal || 0),
      overtime_special: Number(item.overtime_special || 0),
      attendance_days_standard: stdDays,
      attendance_days_actual: actDays,
      business_trip_days: Number(item.business_trip_days || 0),
      absent_days: Number(item.absent_days || 0),
      absent_dates: absentDaysStr,
      leave_days: Number(item.leave_days || 0),
      percentage: pct,
      shift_schedule: item.shift_schedule || null,
      status: item.status || 'Approved',
      notes: item.notes || null,
    }
  })

  const result = await prisma.hrAttendanceSummary.createMany({
    data: mapped,
    skipDuplicates: true,
  })

  await logActivity({
    userId: uid,
    activityType: 'import',
    description: `Imported ${result.count} attendance summaries for period ${periods.join(', ')}`
  })

  return { count: result.count, period: periods[0] || null }
}

export async function getAttendanceForPayroll(params: {
  hrEmployeeId?: number
  employeeId?: number
  employeeName?: string
  period: string
}) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  const period = String(params.period || '').trim()
  if (!period) return { found: false }

  const summaries = await prisma.hrAttendanceSummary.findMany({
    where: { period }
  })

  const norm = (v?: string | null) => (v || '').trim().toLowerCase()
  const targetName = norm(params.employeeName)

  const summary =
    summaries.find(s => params.hrEmployeeId && s.hr_employee_id === Number(params.hrEmployeeId)) ||
    summaries.find(s => params.employeeId && s.employee_id === Number(params.employeeId)) ||
    (targetName
      ? summaries.find(s => {
          const sn = norm(s.employee_name)
          return sn === targetName || sn.includes(targetName) || targetName.includes(sn)
        })
      : undefined)

  // Also check abnormal daily attendance rows for exact dates
  const dailyRows = await prisma.hrAttendance.findMany({
    where: { period },
    orderBy: { date: 'asc' }
  })

  const empDaily = dailyRows.filter(r => {
    if (params.hrEmployeeId && r.hr_employee_id === Number(params.hrEmployeeId)) return true
    if (params.employeeId && r.employee_id === Number(params.employeeId)) return true
    if (targetName) {
      const rn = norm(r.employee_name)
      return rn === targetName || rn.includes(targetName) || targetName.includes(rn)
    }
    return false
  })

  const absentDayNums: number[] = []
  const lateDayNums: number[] = []
  for (const r of empDaily) {
    const dNum = new Date(r.date).getDate()
    const st = (r.status || '').toLowerCase()
    if (st === 'absent') {
      if (!absentDayNums.includes(dNum)) absentDayNums.push(dNum)
    } else if ((r.late_minutes || 0) > 0 || (r.early_leave_minutes || 0) > 0 || st === 'late') {
      if (!lateDayNums.includes(dNum)) lateDayNums.push(dNum)
    }
  }

  if (!summary && empDaily.length === 0) {
    return { found: false }
  }

  const activeDays = Math.max(1, Math.round(summary?.attendance_days_standard || 22))
  const absentDays = summary?.absent_days ?? absentDayNums.length
  const absentDates = summary?.absent_dates || absentDayNums.sort((a, b) => a - b).join(',')
  const lateDates = summary?.late_dates || lateDayNums.sort((a, b) => a - b).join(',')
  const lateCount = summary?.late_count ?? (lateDayNums.length > 0 ? lateDayNums.length : 0)

  return {
    found: true,
    activeDays,
    absentDays,
    absentDates,
    lateCount,
    lateDates,
    leaveDays: summary?.leave_days ?? 0,
    businessTripDays: summary?.business_trip_days ?? 0,
    actualDays: summary?.attendance_days_actual ?? 0,
    percentage: summary?.percentage ?? 0,
    lateMinutes: summary?.late_minutes ?? 0,
  }
}

export async function generatePayrollsFromAttendance(period: string) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = Number(auth.id)
  const cleanPeriod = String(period || '').trim()
  if (!/^\d{4}-\d{2}$/.test(cleanPeriod)) {
    throw new Error('Format periode tidak valid. Gunakan YYYY-MM (contoh: 2026-11).')
  }

  const [yy, mm] = cleanPeriod.split('-').map(Number)
  const startDate = new Date(yy, mm - 1, 1)
  const endDate = new Date(yy, mm, 0)

  const [summaries, dailyRows, hrEmployees, existingPayrolls, salaryCategory] = await Promise.all([
    prisma.hrAttendanceSummary.findMany({ where: { period: cleanPeriod } }),
    prisma.hrAttendance.findMany({ where: { period: cleanPeriod, is_abnormal: true }, orderBy: { date: 'asc' } }),
    prisma.hrEmployee.findMany({ where: { status: 'Active' } }),
    prisma.hrPayroll.findMany({
      where: { period: cleanPeriod, deleted_at: null },
      select: { hr_employee_id: true, employee_name: true }
    }),
    prisma.financeCategory.findFirst({ where: { name: { contains: 'Gaji' } } })
  ])

  if (summaries.length === 0 && dailyRows.length === 0) {
    throw new Error(`Belum ada data kehadiran untuk periode ${cleanPeriod}. Silakan import data kehadiran terlebih dahulu.`)
  }

  const existingHrIds = new Set(existingPayrolls.map(p => p.hr_employee_id).filter(Boolean))
  const existingNames = new Set(existingPayrolls.map(p => (p.employee_name || '').trim().toLowerCase()))
  const norm = (v?: string | null) => (v || '').trim().toLowerCase()

  let createdCount = 0
  let skippedCount = 0

  for (const emp of hrEmployees) {
    if (existingHrIds.has(emp.id) || existingNames.has(norm(emp.name))) {
      skippedCount++
      continue
    }

    const empNameNorm = norm(emp.name)
    const empNickNorm = norm(emp.nickname)
    const sum = summaries.find(s =>
      s.hr_employee_id === emp.id ||
      norm(s.employee_name) === empNameNorm ||
      (empNickNorm && norm(s.employee_name) === empNickNorm)
    )

    const empAb = dailyRows.filter(r =>
      r.hr_employee_id === emp.id ||
      norm(r.employee_name) === empNameNorm ||
      (empNickNorm && norm(r.employee_name) === empNickNorm)
    )

    // Skip if employee has neither attendance summary nor daily records in this period
    if (!sum && empAb.length === 0) {
      skippedCount++
      continue
    }

    const absentNums: number[] = []
    const lateNums: number[] = []
    for (const r of empAb) {
      const d = new Date(r.date).getDate()
      if ((r.status || '').toLowerCase() === 'absent') {
        if (!absentNums.includes(d)) absentNums.push(d)
      } else if ((r.late_minutes || 0) > 0 || (r.early_leave_minutes || 0) > 0 || (r.status || '').toLowerCase() === 'late') {
        if (!lateNums.includes(d)) lateNums.push(d)
      }
    }

    const activeDays = Math.max(1, Math.round(sum?.attendance_days_standard || 22))
    const absentDays = sum?.absent_days ?? absentNums.length
    const absentDates = sum?.absent_dates || absentNums.sort((a, b) => a - b).join(',') || null
    const lateDates = sum?.late_dates || lateNums.sort((a, b) => a - b).join(',') || null
    const lateCount = sum?.late_count ?? lateNums.length

    const basicSalary = Number(emp.thp || 0)
    const calc = computePayrollFields({
      activeDays,
      basicSalary,
      absentDays,
      lateCount,
      otherDeduction: 0,
      bonus: 0,
      transferStatus: 'Pending',
    })

    const payroll = await prisma.hrPayroll.create({
      data: {
        employee_id: emp.user_id || null,
        hr_employee_id: emp.id,
        employee_code: emp.employee_code || null,
        nickname: emp.nickname || null,
        employee_name: emp.name,
        employment_status: emp.employment_status || null,
        division: emp.department || null,
        position: emp.position || null,
        birth_date: emp.birth_date || null,
        join_date: emp.join_date || null,
        end_date: emp.end_date || null,
        payroll_start_date: startDate,
        payroll_end_date: endDate,
        period: cleanPeriod,
        active_days: calc.activeDays,
        basic_salary: calc.basicSalary,
        prorate_rate: calc.prorateRate,
        absent_days: calc.absentDays,
        absent_dates: absentDates,
        absent_deduction: calc.absentDeduction,
        late_count: calc.lateCount,
        late_dates: lateDates,
        late_deduction: calc.lateDeduction,
        other_deduction: 0,
        bonus: 0,
        allowance: 0,
        total_deduction: calc.totalDeduction,
        deduction: calc.totalDeduction,
        net_pay: calc.netPay,
        bank_account: emp.bank_account || null,
        transfer_status: 'Pending',
        status: 'Pending',
        notes: `Auto-generated dari Kehadiran (${cleanPeriod})`,
      }
    })

    if (calc.netPay > 0) {
      try {
        await prisma.financeExpense.create({
          data: {
            date: new Date(),
            description: `Gaji Karyawan: ${emp.name} (Periode ${cleanPeriod})`,
            category: salaryCategory?.name || 'Gaji & Upah',
            category_id: salaryCategory?.id || null,
            amount: calc.netPay,
            vendor: emp.name,
            status: 'Pending',
            payroll_id: payroll.id,
            created_by: uid,
          }
        })
      } catch (err) {
        console.error('Failed to sync FinanceExpense during generatePayrollsFromAttendance:', err)
      }
    }

    createdCount++
  }

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Generated ${createdCount} payroll records from attendance for period ${cleanPeriod} (skipped ${skippedCount})`
  })

  return { createdCount, skippedCount, period: cleanPeriod }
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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
  const uid = Number(auth.id)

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
function computePayrollFields(input: any) {
  const activeDays = Math.max(1, Number(input.activeDays ?? input.active_days ?? 22) || 22)
  const basicSalary = Math.max(0, Number(input.basicSalary ?? input.basic_salary ?? 0) || 0)
  const prorateRate = Math.round(basicSalary / activeDays)
  const absentDays = Math.max(0, Number(input.absentDays ?? input.absent_days ?? 0) || 0)
  const absentDeduction = Math.round(absentDays * (basicSalary / activeDays))
  const lateCount = Math.max(0, Number(input.lateCount ?? input.late_count ?? 0) || 0)
  const lateDeduction = lateCount * 5000
  const otherDeduction = Math.max(0, Number(input.otherDeduction ?? input.other_deduction ?? input.deduction ?? 0) || 0)
  const bonus = Math.max(0, Number(input.bonus ?? input.allowance ?? 0) || 0)
  const totalDeduction = absentDeduction + lateDeduction + otherDeduction
  const netPay = Math.max(0, basicSalary - totalDeduction + bonus)
  const rawTransfer = (input.transferStatus ?? input.transfer_status ?? '').trim()
  const rawStatus = (input.status ?? '').trim()
  const transferStatus = rawTransfer || (rawStatus === 'Paid' ? 'Done' : 'Pending')
  const status = transferStatus === 'Done' || rawStatus === 'Paid' ? 'Paid' : (rawStatus || 'Pending')

  return {
    activeDays,
    basicSalary,
    prorateRate,
    absentDays,
    absentDeduction,
    lateCount,
    lateDeduction,
    otherDeduction,
    bonus,
    totalDeduction,
    netPay,
    transferStatus,
    status,
  }
}

export async function getPayrolls(filters?: { onlyDeleted?: boolean; period?: string }) {
  const user = await requireAuth()
  requirePermission(user, 'hr.view')
  const where: any = filters?.onlyDeleted
    ? { deleted_at: { not: null } }
    : { deleted_at: null }

  if (filters?.period && filters.period !== 'All') {
    where.period = filters.period
  }

  return prisma.hrPayroll.findMany({
    where,
    orderBy: [{ period: 'desc' }, { created_at: 'desc' }],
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
      deleted_at: null,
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
    selectedPayroll = await prisma.hrPayroll.findFirst({
      where: { id: payrollId, deleted_at: null },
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

  const now = new Date()
  await prisma.financeExpense.updateMany({
    where: { payroll_id: id, deleted_at: null },
    data: { deleted_at: now },
  }).catch(() => {})

  await prisma.hrPayroll.update({
    where: { id },
    data: { deleted_at: now, deleted_by: uid },
  })

  await logActivity({
    userId: uid,
    activityType: 'delete',
    description: `Soft-deleted payslip #${id} (${existing.employee_name || existing.employee?.name || 'Karyawan'} - ${existing.period})`,
  })

  return { success: true }
}

export async function createPayroll(data: any) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = Number(auth.id)

  let hrEmp: any = null
  if (data.hrEmployeeId) {
    hrEmp = await prisma.hrEmployee.findUnique({ where: { id: Number(data.hrEmployeeId) } })
  } else if (data.employeeCode) {
    hrEmp = await prisma.hrEmployee.findFirst({ where: { employee_code: String(data.employeeCode) } })
  }

  let userEmployeeId: number | null = data.employeeId ? parseInt(String(data.employeeId), 10) : null
  if (userEmployeeId && isNaN(userEmployeeId)) userEmployeeId = null
  if (!userEmployeeId && hrEmp?.user_id) {
    userEmployeeId = hrEmp.user_id
  }
  if (!userEmployeeId && (hrEmp?.login_email || hrEmp?.email)) {
    const u = await prisma.user.findFirst({
      where: { email: { in: [hrEmp.login_email, hrEmp.email].filter(Boolean) } },
      select: { id: true }
    })
    if (u) userEmployeeId = u.id
  }

  const employeeUser = userEmployeeId
    ? await prisma.user.findUnique({ where: { id: userEmployeeId } })
    : null

  const calc = computePayrollFields(data)
  const displayName = (data.employeeName ?? hrEmp?.name ?? employeeUser?.name ?? 'Karyawan').trim()

  const payroll = await prisma.hrPayroll.create({
    data: {
      employee_id: userEmployeeId,
      hr_employee_id: hrEmp?.id ?? (data.hrEmployeeId ? Number(data.hrEmployeeId) : null),
      employee_code: (data.employeeCode ?? hrEmp?.employee_code ?? '').trim() || null,
      nickname: (data.nickname ?? hrEmp?.nickname ?? '').trim() || null,
      employee_name: displayName,
      employment_status: (data.employmentStatus ?? hrEmp?.employment_status ?? '').trim() || null,
      division: (data.division ?? hrEmp?.department ?? '').trim() || null,
      position: (data.position ?? hrEmp?.position ?? '').trim() || null,
      birth_date: parseDateSafe(data.birthDate ?? hrEmp?.birth_date),
      join_date: parseDateSafe(data.joinDate ?? hrEmp?.join_date),
      end_date: parseDateSafe(data.endDate ?? hrEmp?.end_date),
      payroll_start_date: parseDateSafe(data.payrollStartDate),
      payroll_end_date: parseDateSafe(data.payrollEndDate),
      period: String(data.period || new Date().toISOString().slice(0, 7)),
      active_days: calc.activeDays,
      basic_salary: calc.basicSalary,
      prorate_rate: calc.prorateRate,
      absent_days: calc.absentDays,
      absent_dates: (data.absentDates ?? '').toString().trim() || null,
      absent_deduction: calc.absentDeduction,
      late_count: calc.lateCount,
      late_dates: (data.lateDates ?? '').toString().trim() || null,
      late_deduction: calc.lateDeduction,
      other_deduction: calc.otherDeduction,
      bonus: calc.bonus,
      allowance: calc.bonus,
      total_deduction: calc.totalDeduction,
      deduction: calc.totalDeduction,
      net_pay: calc.netPay,
      bank_account: (data.bankAccount ?? hrEmp?.bank_account ?? '').trim() || null,
      transfer_status: calc.transferStatus,
      status: calc.status,
      payment_date: calc.status === 'Paid' ? (parseDateSafe(data.paymentDate) || new Date()) : null,
      notes: (data.notes ?? '').trim() || null,
    },
    include: { employee: true },
  })

  // Otomatis sinkron ke Pengeluaran Finance
  if (calc.netPay > 0) {
    try {
      const category = await prisma.financeCategory.findFirst({
        where: { name: { contains: 'Gaji' } }
      })
      await prisma.financeExpense.create({
        data: {
          date: payroll.payment_date || new Date(),
          description: `Gaji Karyawan: ${displayName} (Periode ${payroll.period})`,
          category: category?.name || 'Gaji & Upah',
          category_id: category?.id || null,
          amount: calc.netPay,
          vendor: displayName,
          status: calc.status === 'Paid' ? 'Paid' : 'Pending',
          payroll_id: payroll.id,
          created_by: uid
        }
      })

      if (calc.status === 'Paid') {
        try {
          const salaryCoaId = await PostingEngine.resolveCOAId(prisma, COA_CODES.BEBAN_GAJI)
          const bankCoaId = await PostingEngine.resolveCOAId(prisma, COA_CODES.BANK_MANDIRI)
          await PostingEngine.postJournal(prisma, {
            entryDate: payroll.payment_date || new Date(),
            sourceType: 'PAYROLL_PAYMENT',
            sourceId: payroll.id,
            postingType: 'ORIGINAL',
            eventId: `PAY-${payroll.id}`,
            referenceNo: `PAYROLL-${payroll.period}-${payroll.id}`,
            description: `Pembayaran Gaji Karyawan: ${displayName} (Periode ${payroll.period})`,
            lines: [
              { coa_id: salaryCoaId, debit: calc.netPay, credit: 0, line_memo: `Beban Gaji ${displayName}` },
              { coa_id: bankCoaId, debit: 0, credit: calc.netPay, line_memo: `Pencairan via Rekening Payroll (${payroll.bank_account || 'Mandiri'})` }
            ],
            createdBy: uid
          })
        } catch (postErr) {
          console.error('Error posting journal on createPayroll:', postErr)
        }
      }
    } catch (err) {
      console.error('Error auto-creating finance expense for payroll:', err)
    }
  }

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created payroll for ${displayName} period ${payroll.period} (Net: Rp ${calc.netPay.toLocaleString('id-ID')})`
  })

  if (String(payroll.status).toLowerCase() === 'paid' && userEmployeeId) {
    notifyPayroll({
      employeeId: userEmployeeId,
      period: payroll.period,
      netPay: calc.netPay,
      status: payroll.status,
      payrollId: payroll.id,
    }).catch(err => console.warn('Payroll create notification error:', err))
  }

  return payroll
}

export async function updatePayroll(data: {
  id: number
  status?: string
  transferStatus?: string
  paymentProof?: string | null
  paymentDate?: string | null
  notes?: string | null
  syncToFinance?: boolean
  activeDays?: number
  basicSalary?: number
  absentDays?: number
  absentDates?: string
  lateCount?: number
  lateDates?: string
  otherDeduction?: number
  bonus?: number
  bankAccount?: string
  payrollStartDate?: string
  payrollEndDate?: string
}) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = Number(auth.id)

  const existing = await prisma.hrPayroll.findUnique({
    where: { id: data.id },
    include: { employee: true }
  })
  if (!existing) throw new Error('Payroll record not found.')

  const calc = computePayrollFields({
    activeDays: data.activeDays ?? existing.active_days,
    basicSalary: data.basicSalary ?? existing.basic_salary,
    absentDays: data.absentDays ?? existing.absent_days,
    lateCount: data.lateCount ?? existing.late_count,
    otherDeduction: data.otherDeduction ?? existing.other_deduction,
    bonus: data.bonus ?? existing.bonus ?? existing.allowance,
    transferStatus: data.transferStatus ?? (data.status === 'Paid' ? 'Done' : data.status === 'Pending' ? 'Pending' : existing.transfer_status),
    status: data.status ?? existing.status,
  })

  let paymentDateVal: Date | null = existing.payment_date
  if (data.paymentDate) {
    paymentDateVal = new Date(data.paymentDate)
  } else if (calc.status === 'Paid') {
    paymentDateVal = existing.payment_date || new Date()
  }

  const displayName = existing.employee_name || existing.employee?.name || 'Karyawan'

  const updated = await prisma.hrPayroll.update({
    where: { id: data.id },
    data: {
      active_days: calc.activeDays,
      basic_salary: calc.basicSalary,
      prorate_rate: calc.prorateRate,
      absent_days: calc.absentDays,
      absent_dates: data.absentDates !== undefined ? data.absentDates : existing.absent_dates,
      absent_deduction: calc.absentDeduction,
      late_count: calc.lateCount,
      late_dates: data.lateDates !== undefined ? data.lateDates : existing.late_dates,
      late_deduction: calc.lateDeduction,
      other_deduction: calc.otherDeduction,
      bonus: calc.bonus,
      allowance: calc.bonus,
      total_deduction: calc.totalDeduction,
      deduction: calc.totalDeduction,
      net_pay: calc.netPay,
      bank_account: data.bankAccount !== undefined ? data.bankAccount : existing.bank_account,
      payroll_start_date: data.payrollStartDate !== undefined ? parseDateSafe(data.payrollStartDate) : existing.payroll_start_date,
      payroll_end_date: data.payrollEndDate !== undefined ? parseDateSafe(data.payrollEndDate) : existing.payroll_end_date,
      transfer_status: calc.transferStatus,
      status: calc.status,
      payment_proof: data.paymentProof !== undefined ? data.paymentProof : existing.payment_proof,
      payment_date: paymentDateVal,
      notes: data.notes !== undefined ? data.notes : existing.notes
    },
    include: { employee: true }
  })

  // Sinkronkan relasi ke FinanceExpense & General Ledger
  if (updated.net_pay > 0) {
    try {
      const existingExpense = await prisma.financeExpense.findFirst({
        where: { payroll_id: updated.id, deleted_at: null }
      })
      const category = await prisma.financeCategory.findFirst({
        where: { name: { contains: 'Gaji' } }
      })

      if (existingExpense) {
        await prisma.financeExpense.update({
          where: { id: existingExpense.id },
          data: {
            amount: updated.net_pay,
            date: paymentDateVal || existingExpense.date,
            status: updated.status === 'Paid' ? 'Paid' : 'Pending',
          }
        })
      } else if (data.syncToFinance !== false && updated.status === 'Paid') {
        await prisma.financeExpense.create({
          data: {
            date: paymentDateVal || new Date(),
            description: `Gaji Karyawan: ${displayName} (Periode ${updated.period})`,
            category: category?.name || 'Gaji & Upah',
            category_id: category?.id || null,
            amount: updated.net_pay,
            vendor: displayName,
            status: 'Paid',
            payroll_id: updated.id,
            created_by: uid
          }
        })
      }

      if (data.syncToFinance !== false && updated.status === 'Paid') {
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
            description: `Pembayaran Gaji Karyawan: ${displayName} (Periode ${updated.period})`,
            lines: [
              { coa_id: salaryCoaId, debit: updated.net_pay, credit: 0, line_memo: `Beban Gaji ${displayName}` },
              { coa_id: bankCoaId, debit: 0, credit: updated.net_pay, line_memo: `Pencairan via Rekening Payroll (${updated.bank_account || 'Mandiri'})` }
            ],
            createdBy: uid
          })
        } catch (postErr) {
          console.error('Error posting double-entry journal for payroll:', postErr)
        }
      }
    } catch (err) {
      console.error('Error syncing payroll to finance expense:', err)
    }
  }

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Updated payroll for ${displayName} (${updated.period}) -> ${calc.status} / ${calc.transferStatus}`
  })

  if (calc.status !== existing.status && String(updated.status).toLowerCase() === 'paid' && updated.employee_id) {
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
  const uid = Number(auth.id)

  const existing = await prisma.hrPayroll.findUnique({
    where: { id },
    include: { employee: true }
  })
  if (!existing) throw new Error('Payroll record not found.')

  const now = new Date()
  const displayName = existing.employee_name || existing.employee?.name || 'Karyawan'

  // Soft delete linked FinanceExpense (agar data lama tetap bisa direstore)
  await prisma.financeExpense.updateMany({
    where: { payroll_id: id, deleted_at: null },
    data: { deleted_at: now }
  }).catch(() => {})

  // Jika sudah pernah diposting ke General Ledger Finance, buat Jurnal Pembalik (Reversal)
  try {
    const postedJournal = await prisma.journalEntry.findFirst({
      where: { source_type: 'PAYROLL_PAYMENT', source_id: id, posting_type: 'ORIGINAL', status: 'POSTED' },
      include: { lines: true, reversed_by: true }
    })
    if (postedJournal && !postedJournal.reversed_by) {
      await PostingEngine.postJournal(prisma, {
        entryDate: now,
        sourceType: 'PAYROLL_PAYMENT',
        sourceId: id,
        postingType: 'REVERSAL',
        eventId: `REV-PAY-${id}-${now.getTime()}`,
        referenceNo: `REV-${postedJournal.reference_no || id}`,
        description: `Pembalikan Jurnal Payroll (Soft Delete): ${displayName} (${existing.period})`,
        lines: postedJournal.lines.map((l: any) => ({
          coa_id: l.coa_id,
          debit: Number(l.credit),
          credit: Number(l.debit),
          line_memo: `Reversal: ${l.line_memo || ''}`
        })),
        createdBy: uid
      })
    }
  } catch (revErr) {
    console.error('Error reversing payroll journal on soft delete:', revErr)
  }

  await prisma.hrPayroll.update({
    where: { id },
    data: { deleted_at: now, deleted_by: uid }
  })

  await logActivity({
    userId: uid,
    activityType: 'soft_delete',
    description: `Soft-deleted payroll #${id} (${displayName} - ${existing.period}) & synced Finance reversal`
  })

  return { success: true }
}

export async function restorePayroll(id: number) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.update')
  const uid = Number(auth.id)

  const existing = await prisma.hrPayroll.findUnique({
    where: { id },
    include: { employee: true }
  })
  if (!existing) throw new Error('Payroll record not found.')

  const displayName = existing.employee_name || existing.employee?.name || 'Karyawan'

  await prisma.hrPayroll.update({
    where: { id },
    data: { deleted_at: null, deleted_by: null }
  })

  // Pulihkan relasi FinanceExpense
  await prisma.financeExpense.updateMany({
    where: { payroll_id: id, deleted_at: { not: null } },
    data: { deleted_at: null }
  }).catch(() => {})

  await logActivity({
    userId: uid,
    activityType: 'restore',
    description: `Restored payroll #${id} (${displayName} - ${existing.period}) & restored Finance link`
  })

  return { success: true }
}

export async function importPayrolls(rows: any[]) {
  const auth = await requireAuth()
  requirePermission(auth, 'hr.create')
  const uid = Number(auth.id)

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error('Tidak ada baris payroll untuk diimpor.')
  }

  let imported = 0
  for (const row of rows) {
    const hrEmp = row.employeeCode
      ? await prisma.hrEmployee.findFirst({ where: { employee_code: String(row.employeeCode) } })
      : await prisma.hrEmployee.findFirst({
          where: {
            OR: [
              row.employeeName ? { name: String(row.employeeName) } : undefined,
              row.nickname ? { nickname: String(row.nickname) } : undefined,
            ].filter(Boolean) as any[]
          }
        })

    let userEmployeeId: number | null = hrEmp?.user_id ?? null
    if (!userEmployeeId && (hrEmp?.login_email || hrEmp?.email)) {
      const u = await prisma.user.findFirst({
        where: {
          email: {
            in: [hrEmp.login_email, hrEmp.email].filter((e): e is string => Boolean(e)),
          },
        },
        select: { id: true }
      })
      if (u) userEmployeeId = u.id
    }

    const calc = computePayrollFields(row)
    const displayName = (row.employeeName || hrEmp?.name || row.nickname || 'Karyawan').trim()
    const period = String(row.period || new Date().toISOString().slice(0, 7))

    const created = await prisma.hrPayroll.create({
      data: {
        employee_id: userEmployeeId,
        hr_employee_id: hrEmp?.id ?? null,
        employee_code: (row.employeeCode || hrEmp?.employee_code || '').trim() || null,
        nickname: (row.nickname || hrEmp?.nickname || '').trim() || null,
        employee_name: displayName,
        employment_status: (row.employmentStatus || hrEmp?.employment_status || '').trim() || null,
        division: (row.division || hrEmp?.department || '').trim() || null,
        position: (row.position || hrEmp?.position || '').trim() || null,
        birth_date: parseDateSafe(row.birthDate || hrEmp?.birth_date),
        join_date: parseDateSafe(row.joinDate || hrEmp?.join_date),
        end_date: parseDateSafe(row.endDate || hrEmp?.end_date),
        payroll_start_date: parseDateSafe(row.payrollStartDate),
        payroll_end_date: parseDateSafe(row.payrollEndDate),
        period,
        active_days: calc.activeDays,
        basic_salary: calc.basicSalary,
        prorate_rate: calc.prorateRate,
        absent_days: calc.absentDays,
        absent_dates: row.absentDates ? String(row.absentDates) : null,
        absent_deduction: calc.absentDeduction,
        late_count: calc.lateCount,
        late_dates: row.lateDates ? String(row.lateDates) : null,
        late_deduction: calc.lateDeduction,
        other_deduction: calc.otherDeduction,
        bonus: calc.bonus,
        allowance: calc.bonus,
        total_deduction: calc.totalDeduction,
        deduction: calc.totalDeduction,
        net_pay: calc.netPay,
        bank_account: (row.bankAccount || hrEmp?.bank_account || '').trim() || null,
        transfer_status: calc.transferStatus,
        status: calc.status,
        payment_date: calc.status === 'Paid' ? new Date() : null,
        notes: row.notes ? String(row.notes) : null,
      }
    })

    if (calc.netPay > 0) {
      await prisma.financeExpense.create({
        data: {
          date: created.payment_date || new Date(),
          description: `Gaji Karyawan: ${displayName} (Periode ${period})`,
          category: 'Gaji & Upah',
          amount: calc.netPay,
          vendor: displayName,
          status: calc.status === 'Paid' ? 'Paid' : 'Pending',
          payroll_id: created.id,
          created_by: uid,
        }
      }).catch(() => {})
    }
    imported++
  }

  await logActivity({
    userId: uid,
    activityType: 'import',
    description: `Imported ${imported} payroll records (Payroll 2026 format)`
  })

  return { imported }
}

export async function exportPayrollsCsv() {
  const user = await requireAuth()
  requirePermission(user, 'hr.export')
  const payrolls = await prisma.hrPayroll.findMany({
    where: { deleted_at: null },
    orderBy: [{ period: 'desc' }, { created_at: 'desc' }],
    include: { employee: true }
  })
  
  const header = 'ID,ID Karyawan,Nama Panggilan,Nama Lengkap,Status Karyawan,Divisi,Jabatan,Period,Hari Aktif,Gaji Pokok,Prorate/Hari,Pot Tidak Masuk (Hari),Detail Alfa,Pot Alfa,Pot Telat (Hari),Detail Telat,Pot Telat 5k,Kasbon,Bonus,Jumlah Potongan,Total Gaji Bersih,Nomor Rekening,Status Transfer,Payment Date,Notes\n'
  const rows = payrolls.map(p => 
    `${p.id},"${p.employee_code || ''}","${p.nickname || ''}","${p.employee_name || p.employee?.name || ''}","${p.employment_status || ''}","${p.division || ''}","${p.position || ''}",${p.period},${p.active_days},${p.basic_salary},${p.prorate_rate},${p.absent_days},"${(p.absent_dates || '').replace(/"/g, '""')}",${p.absent_deduction},${p.late_count},"${(p.late_dates || '').replace(/"/g, '""')}",${p.late_deduction},${p.other_deduction},${p.bonus || p.allowance},${p.total_deduction || p.deduction},${p.net_pay},"${(p.bank_account || '').replace(/"/g, '""')}",${p.transfer_status || p.status},"${p.payment_date ? p.payment_date.toISOString().slice(0, 10) : ''}","${(p.notes || '').replace(/"/g, '""')}"`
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
    userId: Number(auth.id),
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
    userId: Number(auth.id),
    activityType: 'create',
    description: `Created candidate ${candidate.name} for ${candidate.role_applied}`
  })
  
  return candidate;
}
