'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Printer, FileText, CheckCircle2, Clock, ExternalLink, Receipt, CalendarDays, Trash2, Loader2 } from 'lucide-react'
import { getMyPayslips, deleteMyPayslip } from '@/app/actions/hr'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'

function cleanEmployeeName(firstname?: string | null, lastname?: string | null) {
  const raw = `${firstname || ''} ${lastname || ''}`.trim()
  const positionMatch = raw.match(/\(([^)]+)\)/)
  const position = positionMatch ? positionMatch[1] : null
  const cleanName = raw
    .replace(/\[RESIGN\]\s*/gi, '')
    .replace(/\s*\([^)]*\)/g, '')
    .trim()
  return { cleanName: cleanName || 'Karyawan', position }
}

function formatPeriodLabel(period?: string | null) {
  if (!period) return '-'
  const match = period.match(/^(\d{4})-(\d{2})$/)
  if (!match) return period
  const months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]
  const monthIdx = parseInt(match[2], 10) - 1
  return `${months[monthIdx] || match[2]} ${match[1]}`
}

function formatRupiahNumber(amount?: number | null) {
  return Math.round(Number(amount) || 0).toLocaleString('id-ID')
}

function formatTanggalIndo(dateInput?: string | Date | null) {
  if (!dateInput) return '-'
  const d = new Date(dateInput)
  if (isNaN(d.getTime())) return '-'
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

export function PayslipPage({ user }: { user?: any }) {
  const [selectedId, setSelectedId] = useState<number | undefined>(() => {
    if (typeof window === 'undefined') return undefined
    const idParam = new URLSearchParams(window.location.search).get('id')
    return idParam ? Number(idParam) : undefined
  })
  const [periodFilter, setPeriodFilter] = useState<string>('ALL')
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false)
  const queryClient = useQueryClient()

  useEffect(() => {
    if (typeof window === 'undefined') return
    const idParam = new URLSearchParams(window.location.search).get('id')
    if (idParam) {
      setSelectedId(Number(idParam))
    }
  }, [])

  const { data, isLoading } = useQuery({
    queryKey: ['my-payslips', selectedId],
    queryFn: () => getMyPayslips(selectedId),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteMyPayslip(id),
    onSuccess: () => {
      setConfirmDeleteOpen(false)
      setSelectedId(undefined)
      queryClient.invalidateQueries({ queryKey: ['my-payslips'] })
      queryClient.invalidateQueries({ queryKey: ['hr-payrolls'] })
      toast.success('Slip gaji berhasil dihapus.')
    },
    onError: (err: any) => {
      toast.error(err?.message || 'Gagal menghapus slip gaji.')
    },
  })

  const payslips: any[] = data?.payslips || []

  const periods = useMemo(() => {
    const set = new Set<string>()
    payslips.forEach((p) => {
      if (p.period) set.add(p.period)
    })
    return Array.from(set)
  }, [payslips])

  const filteredPayslips = useMemo(() => {
    if (periodFilter === 'ALL') return payslips
    return payslips.filter((p) => p.period === periodFilter)
  }, [payslips, periodFilter])

  const slip =
    (selectedId ? filteredPayslips.find((p) => p.id === selectedId) : null) ||
    data?.selected ||
    filteredPayslips[0] ||
    payslips[0] ||
    null

  if (isLoading) {
    return (
      <div className="max-w-6xl mx-auto space-y-4 py-4">
        <Skeleton className="h-10 w-56" />
        <Skeleton className="h-[520px] w-full rounded-xl" />
      </div>
    )
  }

  if (!slip) {
    return (
      <div className="max-w-3xl mx-auto py-16 text-center space-y-4">
        <div className="mx-auto size-16 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">
          <Receipt className="size-8" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-foreground">Belum Ada Slip Gaji</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Slip gaji akan muncul di sini setelah pembayaran gaji kamu diproses (Paid) oleh Finance.
          </p>
        </div>
      </div>
    )
  }

  const emp = slip.employee || user || {}
  const { cleanName, position } = cleanEmployeeName(emp.firstname, emp.lastname)
  const roleName = emp.role?.name || 'Staff'
  const totalPenerimaan = (Number(slip.basic_salary) || 0) + (Number(slip.allowance) || 0)
  const totalPotongan = Number(slip.deduction) || 0
  const takeHomePay = Number(slip.net_pay) || (totalPenerimaan - totalPotongan)
  const isPaid = String(slip.status || '').toLowerCase() === 'paid'

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-10">
      {/* Action Bar (hidden when printing) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Slip Gaji Karyawan</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Pantau riwayat gaji per bulan serta rincian penerimaan & potongan resmi dari HaiMotion.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {periods.length > 0 && (
            <select
              value={periodFilter}
              onChange={(e) => {
                setPeriodFilter(e.target.value)
                const firstInPeriod =
                  e.target.value === 'ALL'
                    ? payslips[0]
                    : payslips.find((p) => p.period === e.target.value)
                if (firstInPeriod) setSelectedId(firstInPeriod.id)
              }}
              className="h-9 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground outline-none"
            >
              <option value="ALL">Semua Bulan ({payslips.length})</option>
              {periods.map((period) => (
                <option key={period} value={period}>
                  {formatPeriodLabel(period)} ({payslips.filter((p) => p.period === period).length})
                </option>
              ))}
            </select>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={deleteMutation.isPending}
            className="gap-2 h-9 px-3.5 text-rose-500 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
          >
            <Trash2 className="size-4" />
            Hapus Slip
          </Button>
          <Button
            size="sm"
            onClick={() => window.print()}
            className="gap-2 h-9 px-4 cursor-pointer"
          >
            <Printer className="size-4" />
            Cetak / Simpan PDF
          </Button>
        </div>
      </div>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Hapus Slip Gaji?</DialogTitle>
            <DialogDescription>
              Slip gaji periode <strong>{formatPeriodLabel(slip?.period)}</strong> (#{slip?.id}) akan dihapus secara permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleteMutation.isPending}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMutation.isPending || !slip?.id}
              onClick={() => slip?.id && deleteMutation.mutate(slip.id)}
              className="gap-2"
            >
              {deleteMutation.isPending && <Loader2 className="size-4 animate-spin" />}
              Hapus Slip
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
        {/* Left Sidebar: Monthly Payslip Tracker (hidden when printing) */}
        <div className="rounded-xl border border-border bg-card p-3.5 space-y-2.5 print:hidden">
          <div className="flex items-center justify-between px-1 pb-1.5 border-b border-border/60">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <CalendarDays className="size-3.5 text-primary" />
              Riwayat Slip ({filteredPayslips.length})
            </span>
          </div>

          <div className="space-y-1.5 max-h-[520px] overflow-y-auto custom-scrollbar pr-0.5">
            {filteredPayslips.map((p: any) => {
              const active = p.id === slip.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className={`w-full text-left rounded-lg border p-3 transition-all cursor-pointer ${
                    active
                      ? 'border-primary bg-primary/10 shadow-xs'
                      : 'border-border/60 bg-background/50 hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-foreground">
                      {formatPeriodLabel(p.period)}
                    </span>
                    <span className="text-[10px] font-mono text-muted-foreground">
                      #{p.id}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-emerald-500 mt-1 tabular-nums">
                    Rp {formatRupiahNumber(p.net_pay)}
                  </div>
                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-muted-foreground">
                    <span>{formatTanggalIndo(p.payment_date || p.created_at)}</span>
                    <span className="font-semibold text-emerald-500">{p.status}</span>
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Printable Official Slip Gaji Document */}
        <div className="bg-white text-zinc-900 rounded-xl border border-zinc-300 shadow-lg p-6 sm:p-10 print:shadow-none print:border-none print:p-4">
          {/* Top Header: Logo + Company Name & SLIP GAJI */}
          <div className="flex items-start justify-between gap-4 pb-3 border-b-2 border-zinc-900">
            <div className="flex items-center gap-3">
              <img
                src="/logohm-transparent.png"
                alt="HaiMotion Logo"
                className="h-11 w-auto object-contain"
              />
              <div>
                <div className="text-lg font-bold tracking-tight text-zinc-900 leading-tight">
                  HaiMotion Studio
                </div>
                <div className="text-xs text-zinc-500">
                  PT HaiMotion Creative Digital
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-extrabold tracking-wide text-zinc-900 uppercase">
                SLIP GAJI
              </div>
              <div className="text-sm font-medium text-zinc-700 mt-1">
                {formatPeriodLabel(slip.period)}
              </div>
            </div>
          </div>

          {/* Employee Information Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-1.5 py-5 text-xs sm:text-[13px] border-b border-zinc-400">
            <div className="space-y-1.5">
              <div className="grid grid-cols-[110px_10px_1fr]">
                <span className="font-medium text-zinc-700">NIK / Nama</span>
                <span>:</span>
                <span className="font-semibold text-zinc-900">
                  {emp.nik ? `${emp.nik} - ` : ''}{cleanName}
                </span>
              </div>
              <div className="grid grid-cols-[110px_10px_1fr]">
                <span className="font-medium text-zinc-700">Jabatan</span>
                <span>:</span>
                <span className="text-zinc-900">{position || roleName}</span>
              </div>
              <div className="grid grid-cols-[110px_10px_1fr]">
                <span className="font-medium text-zinc-700">Departemen</span>
                <span>:</span>
                <span className="text-zinc-900">{roleName}</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="grid grid-cols-[120px_10px_1fr]">
                <span className="font-medium text-zinc-700">No. Referensi</span>
                <span>:</span>
                <span className="text-zinc-900 font-mono">PAY-{slip.period}-{slip.id}</span>
              </div>
              <div className="grid grid-cols-[120px_10px_1fr]">
                <span className="font-medium text-zinc-700">Status</span>
                <span>:</span>
                <span className={`inline-flex items-center gap-1 font-semibold ${isPaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isPaid ? <CheckCircle2 className="size-3.5" /> : <Clock className="size-3.5" />}
                  {slip.status}
                </span>
              </div>
              <div className="grid grid-cols-[120px_10px_1fr]">
                <span className="font-medium text-zinc-700">Tanggal Bayar</span>
                <span>:</span>
                <span className="text-zinc-900">{formatTanggalIndo(slip.payment_date || slip.created_at)}</span>
              </div>
            </div>
          </div>

          {/* PENERIMAAN & POTONGAN Table */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-4 border-b-2 border-zinc-900 text-xs sm:text-[13px]">
            {/* Left: PENERIMAAN */}
            <div className="flex flex-col justify-between">
              <div>
                <div className="font-bold uppercase tracking-wider text-zinc-900 pb-2 mb-2 border-b border-zinc-400">
                  PENERIMAAN
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-700">Gaji Pokok</span>
                    <span className="font-medium tabular-nums text-zinc-900">
                      Rp {formatRupiahNumber(slip.basic_salary)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-700">Tunjangan / Bonus</span>
                    <span className="font-medium tabular-nums text-zinc-900">
                      Rp {formatRupiahNumber(slip.allowance)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2.5 mt-4 border-t border-zinc-400 font-bold text-zinc-900">
                <span>TOTAL PENERIMAAN</span>
                <span className="tabular-nums">Rp {formatRupiahNumber(totalPenerimaan)}</span>
              </div>
            </div>

            {/* Right: POTONGAN */}
            <div className="flex flex-col justify-between">
              <div>
                <div className="font-bold uppercase tracking-wider text-zinc-900 pb-2 mb-2 border-b border-zinc-400">
                  POTONGAN
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-700">Potongan / Kasbon / Lainnya</span>
                    <span className="font-medium tabular-nums text-zinc-900">
                      Rp {formatRupiahNumber(slip.deduction)}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2.5 mt-4 border-t border-zinc-400 font-bold text-zinc-900">
                <span>TOTAL POTONGAN</span>
                <span className="tabular-nums">Rp {formatRupiahNumber(totalPotongan)}</span>
              </div>
            </div>
          </div>

          {/* TAKE HOME PAY + Signature */}
          <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-8 text-xs sm:text-[13px]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="font-extrabold uppercase tracking-wide text-zinc-900 text-sm">
                  TAKE HOME PAY
                </span>
                <div className="border-2 border-zinc-900 px-4 py-1.5 font-extrabold text-sm sm:text-base tabular-nums text-zinc-900 bg-zinc-50">
                  Rp {formatRupiahNumber(takeHomePay)}
                </div>
              </div>

              {slip.notes && (
                <div className="text-xs text-zinc-700 leading-relaxed bg-zinc-50 border border-zinc-200 rounded-lg p-3">
                  <span className="font-semibold text-zinc-900">Catatan:</span> {slip.notes}
                </div>
              )}

              {slip.payment_proof && (
                <div className="print:hidden">
                  <a
                    href={slip.payment_proof}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline"
                  >
                    <FileText className="size-3.5" />
                    Lihat Bukti Transfer
                    <ExternalLink className="size-3" />
                  </a>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4 text-center pt-1">
              <div className="flex flex-col justify-between min-h-[110px]">
                <div>
                  <p className="text-zinc-700">&nbsp;</p>
                  <p className="font-medium text-zinc-800">Disetujui Oleh:</p>
                </div>
                <div>
                  <p className="font-bold text-zinc-900">Finance & HR</p>
                  <p className="text-[11px] text-zinc-500">HaiMotion Studio</p>
                </div>
              </div>
              <div className="flex flex-col justify-between min-h-[110px]">
                <div>
                  <p className="text-zinc-700">{formatTanggalIndo(slip.payment_date || slip.created_at)}</p>
                  <p className="font-medium text-zinc-800">Diterima Oleh:</p>
                </div>
                <div>
                  <p className="font-bold text-zinc-900">{cleanName}</p>
                  <p className="text-[11px] text-zinc-500">{position || roleName}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
