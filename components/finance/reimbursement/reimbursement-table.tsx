'use client'

import React from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Eye, Pencil, Send, CheckCircle2, XCircle, Wallet, SearchCheck, Ban } from 'lucide-react'
import { ReimbursementStatusBadge } from './reimbursement-status-badge'
import type { ReimbursementRecord } from '@/types/reimbursement'

const formatRupiah = (v: number) => `Rp ${Number(v || 0).toLocaleString('id-ID')}`

interface Props {
  records: ReimbursementRecord[]
  currentUserId: number
  canApprove: boolean
  onView: (rec: ReimbursementRecord) => void
  onEdit: (rec: ReimbursementRecord) => void
  onTransition: (id: number, action: 'submit' | 'review' | 'processing_payment' | 'cancel') => void
  onOpenApprove: (rec: ReimbursementRecord) => void
  onOpenReject: (rec: ReimbursementRecord) => void
  onOpenPay: (rec: ReimbursementRecord) => void
}

export function ReimbursementTable({
  records,
  currentUserId,
  canApprove,
  onView,
  onEdit,
  onTransition,
  onOpenApprove,
  onOpenReject,
  onOpenPay,
}: Props) {
  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
        Belum ada data pengajuan reimbursement yang sesuai filter.
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/30">
              <TableHead className="text-xs">No. Reimbursement</TableHead>
              <TableHead className="text-xs">Karyawan</TableHead>
              <TableHead className="text-xs">Tgl Biaya</TableHead>
              <TableHead className="text-xs">Kategori &amp; Deskripsi</TableHead>
              <TableHead className="text-xs text-right">Nominal</TableHead>
              <TableHead className="text-xs">Status</TableHead>
              <TableHead className="text-xs text-right">Aksi</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {records.map((rec) => {
              const isOwner = rec.employee_id === currentUserId || rec.submitted_by === currentUserId
              const canEdit = (isOwner || canApprove) && ['Draft', 'Rejected'].includes(rec.status)

              return (
                <TableRow key={rec.id} className="hover:bg-muted/30">
                  <TableCell className="font-mono text-xs font-semibold whitespace-nowrap">
                    {rec.reimbursement_number}
                  </TableCell>
                  <TableCell className="text-xs font-medium">{rec.employee_name}</TableCell>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {rec.expense_date}
                  </TableCell>
                  <TableCell className="max-w-[260px]">
                    <p className="text-xs font-medium truncate">{rec.description}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                      {rec.category} · {rec.payment_method}
                    </p>
                  </TableCell>
                  <TableCell className="text-xs font-mono font-semibold text-right whitespace-nowrap">
                    {formatRupiah(rec.amount)}
                  </TableCell>
                  <TableCell>
                    <ReimbursementStatusBadge status={rec.status} />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <Button variant="ghost" size="icon" className="size-7" onClick={() => onView(rec)} title="Detail & Struk">
                        <Eye className="size-3.5" />
                      </Button>

                      {canEdit && (
                        <Button variant="ghost" size="icon" className="size-7" onClick={() => onEdit(rec)} title="Edit">
                          <Pencil className="size-3.5" />
                        </Button>
                      )}

                      {(isOwner || canApprove) && ['Draft', 'Rejected'].includes(rec.status) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-blue-600"
                          onClick={() => onTransition(rec.id, 'submit')}
                          title="Kirim Pengajuan"
                        >
                          <Send className="size-3.5" />
                        </Button>
                      )}

                      {canApprove && rec.status === 'Submitted' && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-amber-600"
                          onClick={() => onTransition(rec.id, 'review')}
                          title="Tandai Under Review"
                        >
                          <SearchCheck className="size-3.5" />
                        </Button>
                      )}

                      {canApprove && ['Submitted', 'Under Review'].includes(rec.status) && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-emerald-600"
                            onClick={() => onOpenApprove(rec)}
                            title="Setujui"
                          >
                            <CheckCircle2 className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-destructive"
                            onClick={() => onOpenReject(rec)}
                            title="Tolak"
                          >
                            <XCircle className="size-3.5" />
                          </Button>
                        </>
                      )}

                      {canApprove && ['Approved', 'Processing Payment'].includes(rec.status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-primary gap-1"
                          onClick={() => onOpenPay(rec)}
                          title="Bayar Reimbursement"
                        >
                          <Wallet className="size-3.5" />
                          Bayar
                        </Button>
                      )}

                      {(isOwner || canApprove) && !['Paid', 'Cancelled'].includes(rec.status) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7 text-muted-foreground hover:text-destructive"
                          onClick={() => onTransition(rec.id, 'cancel')}
                          title="Batalkan"
                        >
                          <Ban className="size-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
