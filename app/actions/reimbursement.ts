'use server'

import prisma from '@/lib/prisma'
import { requireAuth, requirePermission, hasPermission } from '@/lib/auth/authorization'
import { logActivity } from '@/lib/activity-log'
import { PostingEngine } from '@/lib/finance-posting-engine'
import type {
  ReimbursementFilters,
  ReimbursementRecord,
  ReimbursementStatus,
  ReimbursementSummary,
  SupportingDoc,
} from '@/types/reimbursement'

const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100

function parseDocs(raw?: string | null): SupportingDoc[] {
  if (!raw) return []
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function generateReimbursementNumber(): Promise<string> {
  const year = new Date().getFullYear()
  const prefix = `RMB-${year}-`
  const last = await prisma.financeReimbursement.findFirst({
    where: { reimbursement_number: { startsWith: prefix } },
    orderBy: { reimbursement_number: 'desc' },
    select: { reimbursement_number: true },
  })
  const parsed = last ? parseInt(last.reimbursement_number.slice(prefix.length), 10) : 0
  return `${prefix}${String((Number.isNaN(parsed) ? 0 : parsed) + 1).padStart(4, '0')}`
}

export async function getReimbursements(filters?: ReimbursementFilters) {
  const user = await requireAuth()
  const uid = Number(user.id)
  const canViewAll =
    user.role_id === 1 ||
    (user.role?.name || '').toLowerCase().includes('admin') ||
    hasPermission(user, 'finance.view') ||
    hasPermission(user, 'finance.update')

  const where: any = {}
  if (!canViewAll) {
    where.OR = [{ employee_id: uid }, { submitted_by: uid }]
  } else if (filters?.employeeId) {
    where.employee_id = Number(filters.employeeId)
  }

  if (filters?.status && filters.status !== 'ALL') {
    where.status = filters.status
  }
  if (filters?.category && filters.category !== 'ALL') {
    where.category = filters.category
  }
  if (filters?.from || filters?.to) {
    where.expense_date = {}
    if (filters.from) where.expense_date.gte = new Date(`${filters.from}T00:00:00.000Z`)
    if (filters.to) where.expense_date.lte = new Date(`${filters.to}T23:59:59.999Z`)
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim()
    where.AND = [
      ...(where.AND || []),
      {
        OR: [
          { reimbursement_number: { contains: q } },
          { employee_name: { contains: q } },
          { description: { contains: q } },
          { category: { contains: q } },
        ],
      },
    ]
  }

  const [rows, users, expenseCoas, liquidAccounts, categories] = await Promise.all([
    prisma.financeReimbursement.findMany({
      where,
      orderBy: [{ created_at: 'desc' }, { id: 'desc' }],
    }),
    prisma.user.findMany({
      where: { status: { not: 'resign' } },
      select: { id: true, firstname: true, lastname: true, name: true, jabatan: true },
      orderBy: { firstname: 'asc' },
    }),
    prisma.chartOfAccount.findMany({
      where: { is_active: true, classification: 'EXPENSE' },
      orderBy: { account_code: 'asc' },
      select: { id: true, account_code: true, account_name: true },
    }),
    prisma.financeAccount.findMany({
      where: { type: { in: ['Bank', 'Cash'] } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, type: true, balance: true, coa_id: true },
    }),
    prisma.financeCategory.findMany({
      where: { type: 'Expense' },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    }),
  ])

  const userNameMap = new Map<number, string>()
  for (const u of users) {
    const label = u.name || `${u.firstname} ${u.lastname || ''}`.trim()
    userNameMap.set(Number(u.id), label)
  }
  const coaMap = new Map(expenseCoas.map((c) => [c.id, `${c.account_code} - ${c.account_name}`]))
  const accMap = new Map(liquidAccounts.map((a) => [a.id, a.name]))

  const records: ReimbursementRecord[] = rows.map((r) => ({
    id: r.id,
    reimbursement_number: r.reimbursement_number,
    employee_id: r.employee_id,
    employee_name: r.employee_name,
    submission_date: r.submission_date.toISOString().slice(0, 10),
    expense_date: r.expense_date.toISOString().slice(0, 10),
    category: r.category,
    category_id: r.category_id,
    coa_id: r.coa_id,
    coa_label: r.coa_id ? coaMap.get(r.coa_id) ?? null : null,
    description: r.description,
    amount: round2(r.amount),
    payment_method: r.payment_method,
    receipt_url: r.receipt_url,
    supporting_docs: parseDocs(r.supporting_docs),
    notes: r.notes,
    status: r.status as ReimbursementStatus,
    submitted_by: r.submitted_by,
    submitted_by_name: r.submitted_by ? userNameMap.get(r.submitted_by) ?? null : null,
    reviewed_by: r.reviewed_by,
    reviewed_by_name: r.reviewed_by ? userNameMap.get(r.reviewed_by) ?? null : null,
    approved_by: r.approved_by,
    approved_by_name: r.approved_by ? userNameMap.get(r.approved_by) ?? null : null,
    rejection_reason: r.rejection_reason,
    approval_date: r.approval_date ? r.approval_date.toISOString() : null,
    paid_by: r.paid_by,
    paid_by_name: r.paid_by ? userNameMap.get(r.paid_by) ?? null : null,
    payment_date: r.payment_date ? r.payment_date.toISOString().slice(0, 10) : null,
    payment_reference: r.payment_reference,
    account_id: r.account_id,
    account_name: r.account_id ? accMap.get(r.account_id) ?? null : null,
    journal_entry_id: r.journal_entry_id,
    created_at: r.created_at.toISOString(),
    updated_at: r.updated_at.toISOString(),
  }))

  const summary: ReimbursementSummary = {
    totalCount: records.length,
    totalAmount: round2(records.reduce((s, r) => s + r.amount, 0)),
    pendingCount: records.filter((r) => ['Submitted', 'Under Review'].includes(r.status)).length,
    pendingAmount: round2(
      records.filter((r) => ['Submitted', 'Under Review'].includes(r.status)).reduce((s, r) => s + r.amount, 0)
    ),
    approvedCount: records.filter((r) => ['Approved', 'Processing Payment'].includes(r.status)).length,
    approvedAmount: round2(
      records.filter((r) => ['Approved', 'Processing Payment'].includes(r.status)).reduce((s, r) => s + r.amount, 0)
    ),
    rejectedCount: records.filter((r) => r.status === 'Rejected').length,
    rejectedAmount: round2(records.filter((r) => r.status === 'Rejected').reduce((s, r) => s + r.amount, 0)),
    paidCount: records.filter((r) => r.status === 'Paid').length,
    paidAmount: round2(records.filter((r) => r.status === 'Paid').reduce((s, r) => s + r.amount, 0)),
    outstandingAmount: round2(
      records
        .filter((r) => ['Submitted', 'Under Review', 'Approved', 'Processing Payment'].includes(r.status))
        .reduce((s, r) => s + r.amount, 0)
    ),
  }

  return {
    records,
    summary,
    employees: users.map((u) => ({
      id: Number(u.id),
      name: u.name || `${u.firstname} ${u.lastname || ''}`.trim(),
      jabatan: u.jabatan || '',
    })),
    expenseCoas,
    liquidAccounts,
    categories,
    canApprove: canViewAll && (user.role_id === 1 || hasPermission(user, 'finance.update')),
  }
}

export async function createReimbursement(input: {
  employee_id?: number
  submission_date?: string
  expense_date: string
  category: string
  category_id?: number | null
  coa_id?: number | null
  description: string
  amount: number
  payment_method: string
  receipt_url?: string | null
  supporting_docs?: SupportingDoc[]
  notes?: string | null
  submitImmediately?: boolean
}) {
  const user = await requireAuth()
  const uid = Number(user.id)
  const employeeId = Number(input.employee_id || uid)
  const empUser = await prisma.user.findUnique({
    where: { id: employeeId },
    select: { id: true, firstname: true, lastname: true, name: true },
  })
  if (!empUser) throw new Error('Karyawan tidak ditemukan.')

  const employeeName = empUser.name || `${empUser.firstname} ${empUser.lastname || ''}`.trim()
  const amount = round2(input.amount)
  if (amount <= 0) throw new Error('Nominal reimbursement harus lebih besar dari 0.')

  const number = await generateReimbursementNumber()
  const status: ReimbursementStatus = input.submitImmediately ? 'Submitted' : 'Draft'

  const created = await prisma.financeReimbursement.create({
    data: {
      reimbursement_number: number,
      employee_id: employeeId,
      employee_name: employeeName,
      submission_date: input.submission_date ? new Date(`${input.submission_date}T00:00:00.000Z`) : new Date(),
      expense_date: new Date(`${input.expense_date}T00:00:00.000Z`),
      category: input.category.trim(),
      category_id: input.category_id ?? null,
      coa_id: input.coa_id ?? null,
      description: input.description.trim(),
      amount,
      payment_method: input.payment_method.trim() || 'Transfer Bank',
      receipt_url: input.receipt_url || null,
      supporting_docs: input.supporting_docs?.length ? JSON.stringify(input.supporting_docs) : null,
      notes: input.notes?.trim() || null,
      status,
      submitted_by: input.submitImmediately ? uid : null,
    },
  })

  await logActivity({
    userId: uid,
    activityType: 'create',
    description: `Created reimbursement ${created.reimbursement_number} (${employeeName} - Rp ${amount.toLocaleString('id-ID')})`,
  }).catch(() => {})

  return created
}

export async function updateReimbursement(
  id: number,
  input: {
    employee_id?: number
    expense_date?: string
    category?: string
    category_id?: number | null
    coa_id?: number | null
    description?: string
    amount?: number
    payment_method?: string
    receipt_url?: string | null
    supporting_docs?: SupportingDoc[]
    notes?: string | null
    submitImmediately?: boolean
  }
) {
  const user = await requireAuth()
  const uid = Number(user.id)
  const existing = await prisma.financeReimbursement.findUnique({ where: { id } })
  if (!existing) throw new Error('Data reimbursement tidak ditemukan.')

  if (!['Draft', 'Rejected'].includes(existing.status)) {
    throw new Error('Hanya pengajuan berstatus Draft atau Rejected yang dapat diubah.')
  }

  const canManageAll = user.role_id === 1 || hasPermission(user, 'finance.update')
  if (!canManageAll && existing.employee_id !== uid && existing.submitted_by !== uid) {
    throw new Error('Anda tidak memiliki izin mengubah pengajuan ini.')
  }

  const nextStatus: ReimbursementStatus = input.submitImmediately ? 'Submitted' : (existing.status as ReimbursementStatus)
  const updated = await prisma.financeReimbursement.update({
    where: { id },
    data: {
      ...(input.expense_date ? { expense_date: new Date(`${input.expense_date}T00:00:00.000Z`) } : {}),
      ...(input.category ? { category: input.category.trim() } : {}),
      ...(input.category_id !== undefined ? { category_id: input.category_id } : {}),
      ...(input.coa_id !== undefined ? { coa_id: input.coa_id } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.amount !== undefined ? { amount: round2(input.amount) } : {}),
      ...(input.payment_method !== undefined ? { payment_method: input.payment_method.trim() } : {}),
      ...(input.receipt_url !== undefined ? { receipt_url: input.receipt_url } : {}),
      ...(input.supporting_docs !== undefined
        ? { supporting_docs: input.supporting_docs.length ? JSON.stringify(input.supporting_docs) : null }
        : {}),
      ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
      status: nextStatus,
      ...(input.submitImmediately ? { submitted_by: uid, rejection_reason: null } : {}),
    },
  })

  return updated
}

export async function transitionReimbursementStatus(
  id: number,
  action: 'submit' | 'review' | 'approve' | 'reject' | 'processing_payment' | 'cancel',
  payload?: { reason?: string }
) {
  const user = await requireAuth()
  const uid = Number(user.id)
  const existing = await prisma.financeReimbursement.findUnique({ where: { id } })
  if (!existing) throw new Error('Data reimbursement tidak ditemukan.')

  if (['review', 'approve', 'reject', 'processing_payment'].includes(action)) {
    requirePermission(user, 'finance.update')
  } else {
    const canManageAll = user.role_id === 1 || hasPermission(user, 'finance.update')
    if (!canManageAll && existing.employee_id !== uid && existing.submitted_by !== uid) {
      throw new Error('Unauthorized')
    }
  }

  let data: Record<string, any> = {}
  switch (action) {
    case 'submit':
      if (!['Draft', 'Rejected'].includes(existing.status)) {
        throw new Error('Status saat ini tidak dapat dikirim ulang.')
      }
      data = { status: 'Submitted', submitted_by: uid, rejection_reason: null }
      break
    case 'review':
      if (existing.status !== 'Submitted') {
        throw new Error('Hanya pengajuan berstatus Submitted yang dapat direview.')
      }
      data = { status: 'Under Review', reviewed_by: uid }
      break
    case 'approve':
      if (!['Submitted', 'Under Review'].includes(existing.status)) {
        throw new Error('Hanya pengajuan Submitted / Under Review yang dapat disetujui.')
      }
      data = {
        status: 'Approved',
        reviewed_by: existing.reviewed_by ?? uid,
        approved_by: uid,
        approval_date: new Date(),
        rejection_reason: null,
      }
      break
    case 'reject':
      if (!['Submitted', 'Under Review', 'Approved'].includes(existing.status)) {
        throw new Error('Pengajuan tidak dapat ditolak pada status ini.')
      }
      if (!payload?.reason?.trim()) {
        throw new Error('Alasan penolakan wajib diisi.')
      }
      data = {
        status: 'Rejected',
        reviewed_by: existing.reviewed_by ?? uid,
        rejection_reason: payload.reason.trim(),
      }
      break
    case 'processing_payment':
      if (existing.status !== 'Approved') {
        throw new Error('Hanya pengajuan Approved yang dapat diproses pembayarannya.')
      }
      data = { status: 'Processing Payment' }
      break
    case 'cancel':
      if (existing.status === 'Paid') {
        throw new Error('Reimbursement yang sudah dibayar tidak dapat dibatalkan.')
      }
      data = { status: 'Cancelled' }
      break
  }

  const updated = await prisma.financeReimbursement.update({ where: { id }, data })

  await prisma.financeAuditLog.create({
    data: {
      event_type: `REIMBURSEMENT_${action.toUpperCase()}`,
      entity_type: 'FinanceReimbursement',
      entity_id: id,
      actor_id: uid,
      description: `${existing.reimbursement_number}: ${existing.status} -> ${updated.status}${payload?.reason ? ` (${payload.reason})` : ''}`,
    },
  }).catch(() => {})

  return updated
}

export async function payReimbursement(
  id: number,
  input: {
    accountId: number
    paymentDate: string
    paymentReference?: string
  }
) {
  const user = await requireAuth()
  requirePermission(user, 'finance.update')
  const uid = Number(user.id)

  const result = await prisma.$transaction(async (tx) => {
    const existing = await tx.financeReimbursement.findUnique({ where: { id } })
    if (!existing) throw new Error('Data reimbursement tidak ditemukan.')
    if (existing.status === 'Paid' || existing.journal_entry_id) {
      throw new Error('Reimbursement ini sudah dibayar dan tercatat di jurnal (anti double-posting).')
    }
    if (!['Approved', 'Processing Payment'].includes(existing.status)) {
      throw new Error('Reimbursement harus berstatus Approved atau Processing Payment sebelum dibayar.')
    }

    const account = await tx.financeAccount.findUnique({ where: { id: Number(input.accountId) } })
    if (!account) throw new Error('Akun Kas/Bank pembayar tidak ditemukan.')

    // Resolve Expense COA (selected COA or first active EXPENSE COA — never hardcoded)
    let expenseCoaId = existing.coa_id
    if (!expenseCoaId) {
      const fallbackExpCoa = await tx.chartOfAccount.findFirst({
        where: { is_active: true, classification: 'EXPENSE' },
        orderBy: { account_code: 'asc' },
        select: { id: true },
      })
      if (!fallbackExpCoa) {
        throw new Error('Akun Chart of Accounts (Beban) belum tersedia. Silakan buat akun beban terlebih dahulu.')
      }
      expenseCoaId = fallbackExpCoa.id
    }

    // Resolve Cash/Bank COA from FinanceAccount.coa_id or active ASSET liquid COA
    let liquidCoaId = account.coa_id
    if (!liquidCoaId) {
      const fallbackAssetCoa = await tx.chartOfAccount.findFirst({
        where: { is_active: true, classification: 'ASSET' },
        orderBy: { account_code: 'asc' },
        select: { id: true },
      })
      if (!fallbackAssetCoa) {
        throw new Error('Akun Chart of Accounts (Kas/Bank) belum tertaut.')
      }
      liquidCoaId = fallbackAssetCoa.id
    }

    const payDate = input.paymentDate ? new Date(`${input.paymentDate}T00:00:00.000Z`) : new Date()
    const payRef = input.paymentReference?.trim() || existing.reimbursement_number

    // 1. Deduct liquid account balance & record FinanceTransaction
    await tx.financeAccount.update({
      where: { id: account.id },
      data: { balance: { decrement: existing.amount } },
    })

    await tx.financeTransaction.create({
      data: {
        date: payDate,
        description: `Reimbursement ${existing.reimbursement_number} - ${existing.employee_name}: ${existing.description}`,
        type: 'Expense',
        amount: existing.amount,
        account_id: account.id,
        reference: payRef,
        created_by: uid,
      },
    })

    // 2. Record paid FinanceExpense so Profit & Loss / Expenses by Category stay accurate
    await tx.financeExpense.create({
      data: {
        date: existing.expense_date,
        description: `[Reimbursement] ${existing.description}`,
        category: existing.category,
        category_id: existing.category_id,
        amount: existing.amount,
        vendor: existing.employee_name,
        status: 'Paid',
        receipt_url: existing.receipt_url,
        account_id: account.id,
        notes: `Ref: ${existing.reimbursement_number} | PayRef: ${payRef}`,
        created_by: uid,
      },
    })

    // 3. Post balanced double-entry Journal via PostingEngine
    const journal = await PostingEngine.postJournal(tx, {
      entryDate: payDate,
      sourceType: 'OPERATIONAL_EXPENSE',
      sourceId: existing.id,
      idempotencyKey: `RMB-PAY-${existing.id}`,
      referenceNo: payRef,
      description: `Pembayaran Reimbursement ${existing.reimbursement_number} (${existing.employee_name})`,
      createdBy: uid,
      lines: [
        {
          coa_id: expenseCoaId,
          debit: existing.amount,
          credit: 0,
          line_memo: `Beban Reimbursement: ${existing.description}`.slice(0, 255),
        },
        {
          coa_id: liquidCoaId,
          debit: 0,
          credit: existing.amount,
          line_memo: `Pembayaran via ${account.name} (${payRef})`.slice(0, 255),
        },
      ],
    })

    // 4. Mark Reimbursement as Paid
    const updated = await tx.financeReimbursement.update({
      where: { id: existing.id },
      data: {
        status: 'Paid',
        paid_by: uid,
        payment_date: payDate,
        payment_reference: payRef,
        account_id: account.id,
        journal_entry_id: journal.id,
      },
    })

    // 5. Audit Trail
    await tx.financeAuditLog.create({
      data: {
        event_type: 'REIMBURSEMENT_PAID',
        entity_type: 'FinanceReimbursement',
        entity_id: existing.id,
        actor_id: uid,
        description: `Paid ${existing.reimbursement_number} Rp ${existing.amount.toLocaleString('id-ID')} via ${account.name} (JE: ${journal.entry_number})`,
      },
    })

    return updated
  })

  await logActivity({
    userId: uid,
    activityType: 'update',
    description: `Paid reimbursement ${result.reimbursement_number} (Rp ${result.amount.toLocaleString('id-ID')})`,
  }).catch(() => {})

  return result
}
