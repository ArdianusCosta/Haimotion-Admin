'use client'

import React, { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getReimbursements,
  createReimbursement,
  updateReimbursement,
  transitionReimbursementStatus,
  payReimbursement,
} from '@/app/actions/reimbursement'
import { queryKeys } from '@/lib/query-keys'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Plus, Search, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { REIMBURSEMENT_STATUSES, type ReimbursementRecord } from '@/types/reimbursement'
import { ReimbursementSummaryCards } from './reimbursement-summary-cards'
import { ReimbursementTable } from './reimbursement-table'
import { ReimbursementFormDialog } from './reimbursement-form-dialog'
import { ReimbursementDetailDialog } from './reimbursement-detail-dialog'
import { ApprovalDialog, RejectionDialog, PaymentDialog } from './reimbursement-action-dialogs'

export function ReimbursementPage({ user }: { user?: any }) {
  const queryClient = useQueryClient()
  const currentUserId = Number(user?.id || 0)

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [employeeFilter, setEmployeeFilter] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')

  const filters = useMemo(
    () => ({
      search: search.trim() || undefined,
      status: statusFilter !== 'ALL' ? statusFilter : undefined,
      category: categoryFilter !== 'ALL' ? categoryFilter : undefined,
      employeeId: employeeFilter ? Number(employeeFilter) : undefined,
      from: fromDate || undefined,
      to: toDate || undefined,
    }),
    [search, statusFilter, categoryFilter, employeeFilter, fromDate, toDate]
  )

  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: queryKeys.finance.reimbursements(filters),
    queryFn: () => getReimbursements(filters),
  })

  const [formOpen, setFormOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ReimbursementRecord | null>(null)
  const [detailRecord, setDetailRecord] = useState<ReimbursementRecord | null>(null)
  const [approveTarget, setApproveTarget] = useState<ReimbursementRecord | null>(null)
  const [rejectTarget, setRejectTarget] = useState<ReimbursementRecord | null>(null)
  const [payTarget, setPayTarget] = useState<ReimbursementRecord | null>(null)

  const invalidateFinance = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
  }

  const saveMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (payload.id) {
        return updateReimbursement(payload.id, payload)
      }
      return createReimbursement(payload)
    },
    onSuccess: async (_res, vars) => {
      toast.success(vars.submitImmediately ? 'Pengajuan reimbursement dikirim!' : 'Draft reimbursement disimpan.')
      setFormOpen(false)
      setEditingRecord(null)
      await invalidateFinance()
    },
    onError: (err: any) => toast.error(err?.message || 'Gagal menyimpan reimbursement'),
  })

  const transitionMutation = useMutation({
    mutationFn: ({
      id,
      action,
      reason,
    }: {
      id: number
      action: 'submit' | 'review' | 'approve' | 'reject' | 'processing_payment' | 'cancel'
      reason?: string
    }) => transitionReimbursementStatus(id, action, reason ? { reason } : undefined),
    onSuccess: async (_res, vars) => {
      toast.success(`Status reimbursement diperbarui (${vars.action}).`)
      setApproveTarget(null)
      setRejectTarget(null)
      await invalidateFinance()
    },
    onError: (err: any) => toast.error(err?.message || 'Gagal memperbarui status'),
  })

  const payMutation = useMutation({
    mutationFn: ({
      id,
      accountId,
      paymentDate,
      paymentReference,
    }: {
      id: number
      accountId: number
      paymentDate: string
      paymentReference: string
    }) => payReimbursement(id, { accountId, paymentDate, paymentReference }),
    onSuccess: async () => {
      toast.success('Pembayaran reimbursement berhasil & jurnal tercatat!')
      setPayTarget(null)
      await invalidateFinance()
    },
    onError: (err: any) => toast.error(err?.message || 'Gagal memproses pembayaran'),
  })

  const records = data?.records || []
  const summary = data?.summary || {
    totalCount: 0,
    totalAmount: 0,
    pendingCount: 0,
    pendingAmount: 0,
    approvedCount: 0,
    approvedAmount: 0,
    rejectedCount: 0,
    rejectedAmount: 0,
    paidCount: 0,
    paidAmount: 0,
    outstandingAmount: 0,
  }
  const employees = data?.employees || []
  const expenseCoas = data?.expenseCoas || []
  const liquidAccounts = data?.liquidAccounts || []
  const categories = data?.categories || []
  const canApprove = Boolean(data?.canApprove)

  return (
    <div className="space-y-6 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Reimbursement (Penggantian Biaya)</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Pengajuan, persetujuan, dan pembayaran penggantian biaya operasional karyawan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isRefetching} className="gap-1.5">
            <RefreshCw className={`size-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setEditingRecord(null)
              setFormOpen(true)
            }}
            className="gap-1.5"
          >
            <Plus className="size-4" />
            Ajukan Reimbursement
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : (
        <ReimbursementSummaryCards summary={summary} />
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 rounded-xl border border-border bg-card p-3.5">
        <div className="relative lg:col-span-2">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nomor, nama, deskripsi..."
            className="pl-8 h-9 text-xs"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
        >
          <option value="ALL">Semua Status</option>
          {REIMBURSEMENT_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
        >
          <option value="ALL">Semua Kategori</option>
          {categories.map((c) => (
            <option key={c.id} value={c.name}>{c.name}</option>
          ))}
        </select>

        {canApprove ? (
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
          >
            <option value="">Semua Karyawan</option>
            {employees.map((emp) => (
              <option key={emp.id} value={emp.id}>{emp.name}</option>
            ))}
          </select>
        ) : (
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 text-xs" title="Dari tanggal" />
        )}

        <div className="flex gap-2">
          <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="h-9 text-xs" title="Dari tanggal" />
          <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="h-9 text-xs" title="Sampai tanggal" />
        </div>
      </div>

      {isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : (
        <ReimbursementTable
          records={records}
          currentUserId={currentUserId}
          canApprove={canApprove}
          onView={setDetailRecord}
          onEdit={(rec) => {
            setEditingRecord(rec)
            setFormOpen(true)
          }}
          onTransition={(id, action) => transitionMutation.mutate({ id, action })}
          onOpenApprove={setApproveTarget}
          onOpenReject={setRejectTarget}
          onOpenPay={setPayTarget}
        />
      )}

      <ReimbursementFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        initialData={editingRecord}
        employees={employees}
        expenseCoas={expenseCoas}
        categories={categories}
        currentUserId={currentUserId}
        canSelectEmployee={canApprove}
        isSubmitting={saveMutation.isPending}
        onSave={(payload) => saveMutation.mutate(payload)}
      />

      <ReimbursementDetailDialog
        open={!!detailRecord}
        onOpenChange={(o) => !o && setDetailRecord(null)}
        record={detailRecord}
      />

      <ApprovalDialog
        record={approveTarget}
        onClose={() => setApproveTarget(null)}
        isPending={transitionMutation.isPending}
        onConfirm={() => approveTarget && transitionMutation.mutate({ id: approveTarget.id, action: 'approve' })}
      />

      <RejectionDialog
        record={rejectTarget}
        onClose={() => setRejectTarget(null)}
        isPending={transitionMutation.isPending}
        onConfirm={(reason) => rejectTarget && transitionMutation.mutate({ id: rejectTarget.id, action: 'reject', reason })}
      />

      <PaymentDialog
        record={payTarget}
        accounts={liquidAccounts}
        onClose={() => setPayTarget(null)}
        isPending={payMutation.isPending}
        onConfirm={(payData) => payTarget && payMutation.mutate({ id: payTarget.id, ...payData })}
      />
    </div>
  )
}
