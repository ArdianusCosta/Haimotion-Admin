import * as XLSX from 'xlsx'
import prisma from '@/lib/prisma'
import { extractZipEntries } from '@/lib/zip-reader'
import type {
  AccountClassification,
  JournalPostingType,
  JournalSourceType,
  NormalBalance,
} from '@prisma/client'

export interface UploadedFinanceFile {
  name: string
  buffer: Buffer
}

export interface FinanceImportOptions {
  resetBeforeImport?: boolean
  excludeKeywords?: string[]
  actorId?: number | null
}

export interface FinanceImportSummary {
  resetPerformed: boolean
  payrollPreservedCount: number
  filesProcessed: string[]
  skippedSummaryFiles: string[]
  excludedRowsCount: number
  coaUpserted: number
  accountsUpserted: number
  journalEntriesImported: number
  journalLinesImported: number
  transactionsImported: number
  expensesImported: number
  invoicesImported: number
  paymentsImported: number
}

const round2 = (v: number) => Math.round((Number(v) || 0) * 100) / 100

function parseDateValue(val: unknown): Date {
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return new Date(Date.UTC(val.getUTCFullYear(), val.getUTCMonth(), val.getUTCDate()))
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    const utcMs = Math.round((val - 25569) * 86400 * 1000)
    const d = new Date(utcMs)
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  }
  const str = String(val ?? '').trim()
  if (!str) return new Date()
  const isoMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (isoMatch) {
    return new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T00:00:00.000Z`)
  }
  const parsed = new Date(str)
  if (!Number.isNaN(parsed.getTime())) {
    return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()))
  }
  return new Date()
}

function parseNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0
  const str = String(val ?? '').trim()
  if (!str) return 0
  const num = Number(str.replace(/[^\d.-]/g, ''))
  return Number.isFinite(num) ? num : 0
}

function inferCoaMeta(code: string): {
  classification: AccountClassification
  normalBalance: NormalBalance
} {
  const prefix = (code || '').trim().charAt(0)
  switch (prefix) {
    case '1':
      return { classification: 'ASSET', normalBalance: 'DEBIT' }
    case '2':
      return { classification: 'LIABILITY', normalBalance: 'CREDIT' }
    case '3':
      return { classification: 'EQUITY', normalBalance: 'CREDIT' }
    case '4':
      return { classification: 'REVENUE', normalBalance: 'CREDIT' }
    case '5':
    case '6':
    case '7':
    default:
      return { classification: 'EXPENSE', normalBalance: 'DEBIT' }
  }
}

function isLiquidAccountCode(code: string): boolean {
  const c = (code || '').trim()
  return c.startsWith('1-10')
}

function inferBankAccountType(code: string, name: string): string {
  const lower = `${code} ${name}`.toLowerCase()
  if (lower.includes('kas') && !lower.includes('bank')) return 'Cash'
  if (lower.includes('e-wallet') || lower.includes('dana') || lower.includes('gopay') || lower.includes('ovo')) {
    return 'Cash'
  }
  return 'Bank'
}

function extractAccountNumber(name: string): string | null {
  const m = name.match(/\((\d{4,})\)/)
  return m ? m[1] : null
}

function parseSpreadsheetBuffer(file: UploadedFinanceFile): Record<string, any>[] {
  const lower = file.name.toLowerCase()
  if (lower.endsWith('.csv')) {
    const text = file.buffer.toString('utf8').replace(/^\uFEFF/, '')
    const wb = XLSX.read(text, { type: 'string', raw: true })
    const sheet = wb.Sheets[wb.SheetNames[0]]
    return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: '' }) : []
  }
  const wb = XLSX.read(file.buffer, { type: 'buffer', raw: true })
  const sheet = wb.Sheets[wb.SheetNames[0]]
  return sheet ? XLSX.utils.sheet_to_json(sheet, { defval: '' }) : []
}

function normalizeRowKeys(row: Record<string, any>): Record<string, any> {
  const out: Record<string, any> = {}
  for (const [k, v] of Object.entries(row)) {
    const nk = k.trim().toLowerCase().replace(/\s+/g, '_')
    out[nk] = v
  }
  return out
}

function rowMatchesExclusions(row: Record<string, any>, patterns: string[]): boolean {
  if (patterns.length === 0) return false
  const haystack = Object.values(row)
    .map((v) => String(v ?? ''))
    .join(' ')
    .toLowerCase()
  return patterns.some((p) => haystack.includes(p))
}

/**
 * Resets all Finance module tables while strictly preserving HR Payroll (Slip Gaji)
 * and all non-finance tables (Users, HR, CRM, Projects, File Manager, etc.).
 */
export async function resetFinanceDataPreservingPayroll(): Promise<{ payrollPreservedCount: number }> {
  const payrollPreservedCount = await prisma.hrPayroll.count()

  await prisma.$transaction(
    async (tx) => {
      await tx.journalEntryLine.deleteMany()
      await tx.journalEntry.deleteMany()
      await tx.financeAuditLog.deleteMany()
      await tx.financeRefund.deleteMany()
      await tx.financePayment.deleteMany()
      await tx.financeInvoiceItem.deleteMany()
      await tx.financeInvoice.deleteMany()
      await tx.financeExpense.deleteMany()
      await tx.financeTransaction.deleteMany()
      await tx.financeBudget.deleteMany()
      await tx.accountingPeriod.deleteMany()
    },
    { timeout: 60000 }
  )

  return { payrollPreservedCount }
}

/**
 * Imports Finance data from uploaded `.zip` or `.csv`/`.xlsx` files.
 */
export async function importFinanceFiles(
  uploadedFiles: UploadedFinanceFile[],
  options: FinanceImportOptions = {}
): Promise<FinanceImportSummary> {
  const excludePatterns = (options.excludeKeywords || [])
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)

  // Expand any ZIP archives into individual CSV/XLSX files
  const expandedFiles: UploadedFinanceFile[] = []
  for (const f of uploadedFiles) {
    if (f.name.toLowerCase().endsWith('.zip')) {
      const entries = extractZipEntries(f.buffer)
      for (const entry of entries) {
        const lower = entry.name.toLowerCase()
        if (lower.endsWith('.csv') || lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
          expandedFiles.push({ name: entry.name, buffer: entry.data })
        }
      }
    } else {
      expandedFiles.push(f)
    }
  }

  if (expandedFiles.length === 0) {
    throw new Error('Tidak ada file CSV atau Excel yang ditemukan di dalam unggahan.')
  }

  let resetPerformed = false
  let payrollPreservedCount = await prisma.hrPayroll.count()
  if (options.resetBeforeImport) {
    const res = await resetFinanceDataPreservingPayroll()
    resetPerformed = true
    payrollPreservedCount = res.payrollPreservedCount
  }

  const summary: FinanceImportSummary = {
    resetPerformed,
    payrollPreservedCount,
    filesProcessed: [],
    skippedSummaryFiles: [],
    excludedRowsCount: 0,
    coaUpserted: 0,
    accountsUpserted: 0,
    journalEntriesImported: 0,
    journalLinesImported: 0,
    transactionsImported: 0,
    expensesImported: 0,
    invoicesImported: 0,
    paymentsImported: 0,
  }

  type ParsedDataset = {
    name: string
    kind: 'general-ledger' | 'outstanding' | 'expenses' | 'summary'
    rows: Record<string, any>[]
  }

  const datasets: ParsedDataset[] = []
  for (const file of expandedFiles) {
    const rawRows = parseSpreadsheetBuffer(file).map(normalizeRowKeys)
    const lowerName = file.name.toLowerCase()
    const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : []

    let kind: ParsedDataset['kind'] = 'summary'
    if (
      lowerName.includes('general-ledger') ||
      (headers.includes('kode_akun') && headers.includes('referensi') && headers.includes('debit'))
    ) {
      kind = 'general-ledger'
    } else if (
      lowerName.includes('outstanding') ||
      (headers.includes('referensi') && headers.includes('pelanggan_pemasok') && headers.includes('sisa'))
    ) {
      kind = 'outstanding'
    } else if (
      lowerName.includes('expense') &&
      !lowerName.includes('expenses-by-category') &&
      (headers.includes('description') || headers.includes('keterangan'))
    ) {
      kind = 'expenses'
    }

    if (kind === 'summary') {
      summary.skippedSummaryFiles.push(file.name)
      continue
    }

    const filteredRows: Record<string, any>[] = []
    for (const row of rawRows) {
      if (rowMatchesExclusions(row, excludePatterns)) {
        summary.excludedRowsCount++
        continue
      }
      filteredRows.push(row)
    }

    datasets.push({ name: file.name, kind, rows: filteredRows })
    summary.filesProcessed.push(file.name)
  }

  // 1. Process General Ledger datasets first (populates COA, Bank Accounts, Journals, Transactions, Expenses)
  for (const ds of datasets.filter((d) => d.kind === 'general-ledger')) {
    await importGeneralLedgerRows(ds.rows, summary, options.actorId ?? null)
  }

  // 2. Process Outstanding Receivables/Payables datasets
  for (const ds of datasets.filter((d) => d.kind === 'outstanding')) {
    await importOutstandingRows(ds.rows, summary, options.actorId ?? null)
  }

  // 3. Process Standalone Expenses CSV if provided
  for (const ds of datasets.filter((d) => d.kind === 'expenses')) {
    await importStandaloneExpenseRows(ds.rows, summary, options.actorId ?? null)
  }

  return summary
}

async function importGeneralLedgerRows(
  rows: Record<string, any>[],
  summary: FinanceImportSummary,
  actorId: number | null
) {
  if (rows.length === 0) return

  // Collect unique COA codes and liquid account balances
  const coaInfoMap = new Map<string, string>()
  const liquidNetBalance = new Map<string, number>()

  type JournalGroup = {
    ref: string
    date: Date
    descriptions: string[]
    lines: Array<{
      code: string
      name: string
      memo: string
      debit: number
      credit: number
    }>
  }

  const groups = new Map<string, JournalGroup>()

  for (const r of rows) {
    const code = String(r.kode_akun || '').trim()
    const name = String(r.akun || code).trim()
    const ref = String(r.referensi || '').trim()
    if (!code || !ref) continue

    if (!coaInfoMap.has(code)) coaInfoMap.set(code, name)

    const debit = round2(parseNumber(r.debit))
    const credit = round2(parseNumber(r.kredit))
    const date = parseDateValue(r.tanggal)
    const memo = String(r.keterangan || '').trim()

    if (isLiquidAccountCode(code)) {
      liquidNetBalance.set(code, round2((liquidNetBalance.get(code) || 0) + debit - credit))
    }

    let grp = groups.get(ref)
    if (!grp) {
      grp = { ref, date, descriptions: [], lines: [] }
      groups.set(ref, grp)
    }
    if (memo && !grp.descriptions.includes(memo)) {
      grp.descriptions.push(memo)
    }
    grp.lines.push({ code, name, memo, debit, credit })
  }

  // Upsert ChartOfAccount
  const coaIdByCode = new Map<string, number>()
  for (const [code, name] of coaInfoMap.entries()) {
    const meta = inferCoaMeta(code)
    const coa = await prisma.chartOfAccount.upsert({
      where: { account_code: code },
      update: { account_name: name },
      create: {
        account_code: code,
        account_name: name,
        classification: meta.classification,
        normal_balance: meta.normalBalance,
        is_active: true,
      },
    })
    coaIdByCode.set(code, coa.id)
    summary.coaUpserted++
  }

  // Upsert liquid FinanceAccounts (1-10xx)
  const bankAccByCode = new Map<string, number>()
  for (const [code, netBal] of liquidNetBalance.entries()) {
    const name = coaInfoMap.get(code) || code
    const coaId = coaIdByCode.get(code) || null
    const existing = await prisma.financeAccount.findFirst({
      where: { OR: [{ code }, { name }] },
    })
    if (existing) {
      const updated = await prisma.financeAccount.update({
        where: { id: existing.id },
        data: {
          code,
          name,
          balance: netBal,
          coa_id: coaId,
          type: inferBankAccountType(code, name),
          account_number: extractAccountNumber(name) ?? existing.account_number,
        },
      })
      bankAccByCode.set(code, updated.id)
    } else {
      const created = await prisma.financeAccount.create({
        data: {
          code,
          name,
          type: inferBankAccountType(code, name),
          balance: netBal,
          currency: 'IDR',
          account_number: extractAccountNumber(name),
          coa_id: coaId,
        },
      })
      bankAccByCode.set(code, created.id)
    }
    summary.accountsUpserted++
  }

  // Ensure FinanceCategories exist for 5-xxxx / 6-xxxx / 7-xxxx expense accounts
  const categoryByCoaCode = new Map<string, { id: number; name: string }>()
  for (const [code, name] of coaInfoMap.entries()) {
    if (/^[567]-/.test(code)) {
      const catName = name.replace(/^Beban\s+/i, '').trim() || name
      let cat = await prisma.financeCategory.findFirst({ where: { name: catName } })
      if (!cat) {
        cat = await prisma.financeCategory.create({
          data: { name: catName, type: 'Expense', description: `COA ${code}` },
        })
      }
      categoryByCoaCode.set(code, { id: cat.id, name: cat.name })
    }
  }

  // Insert JournalEntries & JournalEntryLines in chunks
  const existingKeys = new Set(
    (await prisma.journalEntry.findMany({ select: { entry_number: true } })).map((j) => j.entry_number)
  )

  const txBatch: Array<{
    date: Date
    description: string
    type: string
    amount: number
    account_id: number
    reference: string
    created_by: number | null
  }> = []

  const expBatch: Array<{
    date: Date
    description: string
    category: string
    category_id: number | null
    amount: number
    vendor: string
    status: string
    account_id: number | null
    notes: string
    created_by: number | null
  }> = []

  const defaultLiquidAccountId = bankAccByCode.values().next().value ?? null

  const groupList = Array.from(groups.values())
  const CHUNK_SIZE = 50
  for (let i = 0; i < groupList.length; i += CHUNK_SIZE) {
    const chunk = groupList.slice(i, i + CHUNK_SIZE)
    await prisma.$transaction(
      async (tx) => {
        for (const grp of chunk) {
          if (existingKeys.has(grp.ref)) continue

          const totalDebit = round2(grp.lines.reduce((s, l) => s + l.debit, 0))
          const totalCredit = round2(grp.lines.reduce((s, l) => s + l.credit, 0))
          const isOpening = grp.ref.endsWith('/0000') || grp.descriptions.some((d) => d.toLowerCase().includes('saldo awal'))
          const sourceType: JournalSourceType = isOpening ? 'OPENING_BALANCE' : 'MANUAL_JOURNAL'
          const postingType: JournalPostingType = isOpening ? 'OPENING_BALANCE' : 'ORIGINAL'
          const entryDesc = grp.descriptions[0] || `Jurnal ${grp.ref}`

          const entry = await tx.journalEntry.create({
            data: {
              entry_number: grp.ref,
              entry_date: grp.date,
              source_type: sourceType,
              posting_type: postingType,
              idempotency_key: `IMP-${grp.ref}`,
              reference_no: grp.ref,
              description: entryDesc,
              total_debit: totalDebit,
              total_credit: totalCredit,
              status: 'POSTED',
              created_by: actorId,
            },
          })

          await tx.journalEntryLine.createMany({
            data: grp.lines.map((l) => ({
              journal_id: entry.id,
              coa_id: coaIdByCode.get(l.code)!,
              debit: l.debit,
              credit: l.credit,
              line_memo: l.memo.slice(0, 255) || null,
            })),
          })

          existingKeys.add(grp.ref)
          summary.journalEntriesImported++
          summary.journalLinesImported += grp.lines.length

          // Mirror liquid movements to FinanceTransaction (skip opening balance /0000)
          if (!isOpening) {
            for (const l of grp.lines) {
              const accId = bankAccByCode.get(l.code)
              if (accId && (l.debit > 0 || l.credit > 0)) {
                txBatch.push({
                  date: grp.date,
                  description: l.memo || entryDesc,
                  type: l.debit > 0 ? 'Income' : 'Expense',
                  amount: l.debit > 0 ? l.debit : l.credit,
                  account_id: accId,
                  reference: grp.ref,
                  created_by: actorId,
                })
              }

              const cat = categoryByCoaCode.get(l.code)
              if (cat && l.debit > 0) {
                expBatch.push({
                  date: grp.date,
                  description: l.memo || entryDesc,
                  category: cat.name,
                  category_id: cat.id,
                  amount: l.debit,
                  vendor: l.name,
                  status: 'Paid',
                  account_id: defaultLiquidAccountId,
                  notes: `[${grp.ref}] ${l.memo}`.slice(0, 500),
                  created_by: actorId,
                })
              }
            }
          }
        }
      },
      { timeout: 60000 }
    )
  }

  // Batch insert mirrored transactions & expenses
  for (let i = 0; i < txBatch.length; i += 500) {
    const slice = txBatch.slice(i, i + 500)
    await prisma.financeTransaction.createMany({ data: slice })
    summary.transactionsImported += slice.length
  }

  for (let i = 0; i < expBatch.length; i += 500) {
    const slice = expBatch.slice(i, i + 500)
    await prisma.financeExpense.createMany({ data: slice })
    summary.expensesImported += slice.length
  }
}

async function importOutstandingRows(
  rows: Record<string, any>[],
  summary: FinanceImportSummary,
  actorId: number | null
) {
  if (rows.length === 0) return

  const defaultAccount = await prisma.financeAccount.findFirst({
    where: { type: { in: ['Bank', 'Cash'] } },
    orderBy: { id: 'asc' },
  })

  for (const r of rows) {
    const ref = String(r.referensi || '').trim()
    if (!ref) continue

    const tipe = String(r.tipe || '').toLowerCase()
    const type = tipe.includes('utang') || tipe.includes('purchase') ? 'PURCHASE' : 'SALES'
    const customerName = String(r.pelanggan_pemasok || 'Mitra').trim()
    const date = parseDateValue(r.tanggal)
    const dueDate = parseDateValue(r.jatuh_tempo || r.tanggal)
    const total = round2(parseNumber(r.total))
    const dibayar = round2(parseNumber(r.dibayar))
    const sisa = round2(parseNumber(r.sisa))

    let status = String(r.status || 'Sent').trim()
    if (sisa <= 0.005) status = 'Paid'
    else if (dibayar > 0) status = 'Partial'
    else if (status.toLowerCase() === 'open' || status.toLowerCase() === 'unpaid') status = 'Sent'

    const existing = await prisma.financeInvoice.findUnique({ where: { reference: ref } })
    if (existing) continue

    const invoice = await prisma.financeInvoice.create({
      data: {
        reference: ref,
        type,
        customer_name: customerName,
        date,
        due_date: dueDate,
        amount: total,
        status,
        notes: `${r.tipe || ''} | Impor Outstanding`.trim(),
        created_by: actorId,
      },
    })
    summary.invoicesImported++

    if (dibayar > 0) {
      await prisma.financePayment.create({
        data: {
          invoice_id: invoice.id,
          account_id: defaultAccount?.id ?? null,
          amount: dibayar,
          payment_date: date,
          payment_method: 'Transfer Bank',
          reference: `PAY-${ref}`,
          notes: 'Pembayaran tercatat dari impor outstanding',
        },
      })
      summary.paymentsImported++
    }
  }
}

async function importStandaloneExpenseRows(
  rows: Record<string, any>[],
  summary: FinanceImportSummary,
  actorId: number | null
) {
  if (rows.length === 0) return

  const defaultAccount = await prisma.financeAccount.findFirst({
    where: { type: { in: ['Bank', 'Cash'] } },
    orderBy: { id: 'asc' },
  })

  for (const r of rows) {
    const desc = String(r.description || r.keterangan || '').trim()
    if (!desc) continue
    const amount = round2(parseNumber(r.amount || r.jumlah))
    if (amount <= 0) continue

    const categoryName = String(r.category || r.kategori || 'Operasional Kantor').trim()
    let cat = await prisma.financeCategory.findFirst({ where: { name: categoryName } })
    if (!cat) {
      cat = await prisma.financeCategory.create({ data: { name: categoryName, type: 'Expense' } })
    }

    await prisma.financeExpense.create({
      data: {
        date: parseDateValue(r.date || r.tanggal),
        description: desc,
        category: cat.name,
        category_id: cat.id,
        amount,
        vendor: String(r.vendor || r.pemasok || 'Umum').trim(),
        status: String(r.status || 'Paid').trim(),
        account_id: defaultAccount?.id ?? null,
        notes: String(r.notes || r.catatan || '').trim() || null,
        created_by: actorId,
      },
    })
    summary.expensesImported++
  }
}
