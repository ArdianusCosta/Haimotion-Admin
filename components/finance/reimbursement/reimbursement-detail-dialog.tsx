'use client'

import React from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { ExternalLink, FileText, Receipt } from 'lucide-react'
import { ReimbursementStatusBadge } from './reimbursement-status-badge'
import type { ReimbursementRecord } from '@/types/reimbursement'

const formatRupiah = (v: number) => `Rp ${Number(v || 0).toLocaleString('id-ID')}`

export function ReimbursementDetailDialog({
  open,
  onOpenChange,
  record,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  record: ReimbursementRecord | null
}) {
  if (!record) return null

  const isImageReceipt = record.receipt_url && /\.(png|jpe?g|webp|gif)$/i.test(record.receipt_url)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3 pr-6">
            <div>
              <DialogTitle className="text-base font-bold font-mono">{record.reimbursement_number}</DialogTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{record.employee_name}</p>
            </div>
            <ReimbursementStatusBadge status={record.status} />
          </div>
        </DialogHeader>

        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 rounded-xl border border-border bg-muted/20 p-3.5">
            <div>
              <p className="text-muted-foreground">Tanggal Pengeluaran</p>
              <p className="font-semibold mt-0.5">{record.expense_date}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Tanggal Pengajuan</p>
              <p className="font-semibold mt-0.5">{record.submission_date}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Nominal</p>
              <p className="font-bold font-mono text-primary text-sm mt-0.5">{formatRupiah(record.amount)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Kategori</p>
              <p className="font-semibold mt-0.5">{record.category}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Akun Beban (COA)</p>
              <p className="font-semibold mt-0.5">{record.coa_label || 'Otomatis'}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Metode Awal</p>
              <p className="font-semibold mt-0.5">{record.payment_method}</p>
            </div>
          </div>

          <div className="space-y-1">
            <p className="font-semibold text-foreground">Deskripsi</p>
            <p className="text-muted-foreground leading-relaxed">{record.description}</p>
            {record.notes && (
              <p className="text-muted-foreground italic pt-1">Catatan: {record.notes}</p>
            )}
          </div>

          {record.rejection_reason && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-destructive">
              <p className="font-semibold">Alasan Penolakan:</p>
              <p className="mt-0.5">{record.rejection_reason}</p>
            </div>
          )}

          {/* Receipt Preview */}
          <div className="space-y-2">
            <p className="font-semibold flex items-center gap-1.5">
              <Receipt className="size-3.5 text-primary" />
              Bukti Transaksi (Receipt)
            </p>
            {record.receipt_url ? (
              isImageReceipt ? (
                <div className="rounded-xl border border-border bg-muted/30 p-3 flex flex-col items-center gap-2">
                  <img src={record.receipt_url} alt="Receipt" className="max-h-64 rounded-lg object-contain" />
                  <a href={record.receipt_url} target="_blank" rel="noreferrer" className="text-primary underline flex items-center gap-1">
                    Buka ukuran penuh <ExternalLink className="size-3" />
                  </a>
                </div>
              ) : (
                <a href={record.receipt_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-primary underline">
                  Lihat / Unduh Bukti Transaksi <ExternalLink className="size-3" />
                </a>
              )
            ) : (
              <p className="text-muted-foreground italic">Tidak ada bukti dilampirkan.</p>
            )}
          </div>

          {/* Supporting Docs */}
          {record.supporting_docs.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-semibold flex items-center gap-1.5">
                <FileText className="size-3.5 text-primary" />
                Dokumen Pendukung ({record.supporting_docs.length})
              </p>
              <div className="space-y-1">
                {record.supporting_docs.map((d, idx) => (
                  <a key={idx} href={d.url} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-primary hover:underline">
                    <ExternalLink className="size-3" /> {d.name}
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Approval & Payment Audit Info */}
          <div className="rounded-xl border border-border p-3.5 space-y-1.5 bg-card">
            <p className="font-semibold text-foreground mb-1">Jejak Persetujuan &amp; Pembayaran</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-muted-foreground">
              <div>Submitted By: <strong className="text-foreground">{record.submitted_by_name || '-'}</strong></div>
              <div>Reviewed By: <strong className="text-foreground">{record.reviewed_by_name || '-'}</strong></div>
              <div>Approved By: <strong className="text-foreground">{record.approved_by_name || '-'}</strong></div>
              <div>Approval Date: <strong className="text-foreground">{record.approval_date ? record.approval_date.slice(0, 10) : '-'}</strong></div>
              <div>Paid By: <strong className="text-foreground">{record.paid_by_name || '-'}</strong></div>
              <div>Payment Date: <strong className="text-foreground">{record.payment_date || '-'}</strong></div>
              <div>Payment Account: <strong className="text-foreground">{record.account_name || '-'}</strong></div>
              <div>Payment Ref: <strong className="text-foreground">{record.payment_reference || '-'}</strong></div>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>Tutup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
