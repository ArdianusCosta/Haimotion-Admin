'use client'

import React, { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CheckCircle2, XCircle, Wallet, Loader2 } from 'lucide-react'
import type { ReimbursementRecord } from '@/types/reimbursement'

const formatRupiah = (v: number) => `Rp ${Number(v || 0).toLocaleString('id-ID')}`

export function ApprovalDialog({
  record,
  onClose,
  isPending,
  onConfirm,
}: {
  record: ReimbursementRecord | null
  onClose: () => void
  isPending: boolean
  onConfirm: () => void
}) {
  return (
    <Dialog open={!!record} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="size-5 text-emerald-600" />
            Setujui Reimbursement?
          </DialogTitle>
          <DialogDescription className="text-xs">
            {record?.reimbursement_number} · {record?.employee_name} ({formatRupiah(record?.amount || 0)})
          </DialogDescription>
        </DialogHeader>
        <p className="text-xs text-muted-foreground">
          Setelah disetujui, pengajuan akan masuk ke antrean pembayaran Finance (belum mengurangi saldo Kas &amp; Bank sampai dibayarkan).
        </p>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPending}>Batal</Button>
          <Button size="sm" onClick={onConfirm} disabled={isPending} className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5">
            {isPending && <Loader2 className="size-3.5 animate-spin" />}
            Setujui
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function RejectionDialog({
  record,
  onClose,
  isPending,
  onConfirm,
}: {
  record: ReimbursementRecord | null
  onClose: () => void
  isPending: boolean
  onConfirm: (reason: string) => void
}) {
  const [reason, setReason] = useState('')

  useEffect(() => {
    if (record) setReason('')
  }, [record])

  return (
    <Dialog open={!!record} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <XCircle className="size-5" />
            Tolak Reimbursement
          </DialogTitle>
          <DialogDescription className="text-xs">
            {record?.reimbursement_number} · {record?.employee_name}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label className="text-xs">Alasan Penolakan <span className="text-destructive">*</span></Label>
          <textarea
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Jelaskan alasan penolakan agar pemohon dapat memperbaiki..."
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
          />
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPending}>Batal</Button>
          <Button variant="destructive" size="sm" onClick={() => onConfirm(reason)} disabled={isPending || !reason.trim()} className="gap-1.5">
            {isPending && <Loader2 className="size-3.5 animate-spin" />}
            Tolak Pengajuan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PaymentDialog({
  record,
  accounts,
  onClose,
  isPending,
  onConfirm,
}: {
  record: ReimbursementRecord | null
  accounts: Array<{ id: number; name: string; type: string; balance: number }>
  onClose: () => void
  isPending: boolean
  onConfirm: (data: { accountId: number; paymentDate: string; paymentReference: string }) => void
}) {
  const [accountId, setAccountId] = useState<string>('')
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10))
  const [paymentReference, setPaymentReference] = useState('')

  useEffect(() => {
    if (record) {
      setAccountId(accounts[0]?.id ? String(accounts[0].id) : '')
      setPaymentDate(new Date().toISOString().slice(0, 10))
      setPaymentReference(record.reimbursement_number)
    }
  }, [record, accounts])

  return (
    <Dialog open={!!record} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Wallet className="size-5 text-primary" />
            Proses Pembayaran Reimbursement
          </DialogTitle>
          <DialogDescription className="text-xs">
            {record?.reimbursement_number} · {record?.employee_name} —{' '}
            <strong>{formatRupiah(record?.amount || 0)}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-1">
          <div className="space-y-1.5">
            <Label className="text-xs">Sumber Akun Kas / Bank</Label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} (Saldo: {formatRupiah(acc.balance)})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Tanggal Pembayaran</Label>
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="h-9 text-xs" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Referensi Pembayaran</Label>
            <Input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="Nomor bukti transfer / referensi"
              className="h-9 text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isPending}>Batal</Button>
          <Button
            size="sm"
            onClick={() => onConfirm({ accountId: Number(accountId), paymentDate, paymentReference })}
            disabled={isPending || !accountId}
            className="gap-1.5"
          >
            {isPending && <Loader2 className="size-3.5 animate-spin" />}
            Bayar &amp; Posting Jurnal
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
