'use client'

import React, { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getManualJournals,
  createManualJournal,
  deleteManualJournal,
  getAccountingChartOfAccounts,
} from '@/app/actions/finance'
import { formatRupiah } from '@/lib/currency'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Plus, Trash2, BookOpen, CheckCircle2, AlertTriangle, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

interface JournalLineDraft {
  coa_id: string
  debit: string
  credit: string
  line_memo: string
}

export function JurnalPage() {
  const queryClient = useQueryClient()
  const [openCreate, setOpenCreate] = useState(false)
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [referenceNo, setReferenceNo] = useState('')
  const [description, setDescription] = useState('')
  const [lines, setLines] = useState<JournalLineDraft[]>([
    { coa_id: '', debit: '', credit: '', line_memo: '' },
    { coa_id: '', debit: '', credit: '', line_memo: '' },
  ])

  const { data: journalsRes, isLoading } = useQuery({
    queryKey: ['finance-journals'],
    queryFn: () => getManualJournals(),
  })

  const { data: coaRes } = useQuery({
    queryKey: ['finance-coa-accounting-list'],
    queryFn: () => getAccountingChartOfAccounts(),
  })

  const journals: any[] = Array.isArray(journalsRes?.data) ? journalsRes.data : []
  const coaList: any[] = Array.isArray(coaRes?.data) ? coaRes.data : []

  const { totalDebit, totalCredit, isBalanced } = useMemo(() => {
    const d = lines.reduce((s, l) => s + Number(l.debit || 0), 0)
    const c = lines.reduce((s, l) => s + Number(l.credit || 0), 0)
    return {
      totalDebit: d,
      totalCredit: c,
      isBalanced: d > 0 && Math.abs(d - c) < 0.01,
    }
  }, [lines])

  const createMutation = useMutation({
    mutationFn: () =>
      createManualJournal({
        entry_date: entryDate,
        reference_no: referenceNo,
        description,
        lines: lines.map((l) => ({
          coa_id: Number(l.coa_id),
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          line_memo: l.line_memo,
        })),
      }),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || 'Gagal menyimpan jurnal')
        return
      }
      toast.success('Jurnal manual berhasil diposting')
      queryClient.invalidateQueries({ queryKey: ['finance-journals'] })
      setOpenCreate(false)
      setReferenceNo('')
      setDescription('')
      setLines([
        { coa_id: '', debit: '', credit: '', line_memo: '' },
        { coa_id: '', debit: '', credit: '', line_memo: '' },
      ])
    },
    onError: (err: any) => toast.error(err?.message || 'Gagal menyimpan jurnal'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteManualJournal(id),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || 'Gagal menghapus jurnal')
        return
      }
      toast.success('Jurnal manual dihapus')
      queryClient.invalidateQueries({ queryKey: ['finance-journals'] })
    },
  })

  const updateLine = (idx: number, field: keyof JournalLineDraft, value: string) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, [field]: value } : l)))
  }

  const addLine = () => {
    setLines((prev) => [...prev, { coa_id: '', debit: '', credit: '', line_memo: '' }])
  }

  const removeLine = (idx: number) => {
    if (lines.length <= 2) return
    setLines((prev) => prev.filter((_, i) => i !== idx))
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) {
      toast.error('Keterangan jurnal wajib diisi')
      return
    }
    if (!isBalanced) {
      toast.error('Total Debit dan Total Kredit harus seimbang dan lebih dari 0')
      return
    }
    createMutation.mutate()
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Jurnal Umum &amp; Penyesuaian</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Riwayat entri jurnal double-entry dan pembuatan jurnal penyesuaian manual.
          </p>
        </div>
        <Button onClick={() => setOpenCreate(true)} className="gap-2">
          <Plus className="size-4" /> Buat Jurnal Manual
        </Button>
      </div>

      {/* Journal List */}
      <div className="space-y-4">
        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-28 w-full rounded-xl" />
            <Skeleton className="h-28 w-full rounded-xl" />
          </div>
        ) : journals.length === 0 ? (
          <div className="rounded-xl border bg-card p-12 text-center text-sm text-muted-foreground">
            <BookOpen className="size-8 mx-auto mb-3 opacity-40" />
            Belum ada entri jurnal tercatat.
          </div>
        ) : (
          journals.map((j) => (
            <div key={j.id} className="rounded-xl border bg-card overflow-hidden">
              <div className="px-5 py-3.5 border-b bg-muted/20 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono font-semibold text-sm">{j.entry_number}</span>
                  <Badge variant={j.source_type === 'MANUAL_JOURNAL' ? 'default' : 'secondary'} className="text-[11px]">
                    {j.source_type}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {new Date(j.entry_date).toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                  {j.reference_no && (
                    <span className="text-xs text-muted-foreground">Ref: {j.reference_no}</span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Total: <strong className="text-foreground">{formatRupiah(j.total_debit)}</strong>
                  </span>
                  {j.source_type === 'MANUAL_JOURNAL' && (
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-muted-foreground hover:text-destructive"
                      onClick={() => deleteMutation.mutate(j.id)}
                      disabled={deleteMutation.isPending}
                      title="Hapus Jurnal Manual"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>

              <div className="px-5 py-3 text-sm font-medium border-b border-border/40">
                {j.description}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-muted-foreground border-b bg-muted/10">
                      <th className="text-left px-5 py-2 font-medium">Akun</th>
                      <th className="text-left px-3 py-2 font-medium">Memo</th>
                      <th className="text-right px-4 py-2 font-medium">Debit</th>
                      <th className="text-right px-5 py-2 font-medium">Kredit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/40">
                    {(j.lines || []).map((l: any) => (
                      <tr key={l.id}>
                        <td className="px-5 py-2">
                          <span className="font-mono text-muted-foreground mr-2">{l.account?.account_code}</span>
                          <span className="font-medium">{l.account?.account_name}</span>
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{l.line_memo || '-'}</td>
                        <td className="px-4 py-2 text-right font-mono">
                          {l.debit > 0 ? formatRupiah(l.debit) : '-'}
                        </td>
                        <td className="px-5 py-2 text-right font-mono">
                          {l.credit > 0 ? formatRupiah(l.credit) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Manual Journal Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>Buat Jurnal Manual / Penyesuaian</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto pr-1">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Tanggal</Label>
                <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>No. Referensi (Opsional)</Label>
                <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} placeholder="ADJ-001" />
              </div>
              <div className="space-y-1.5 sm:col-span-1">
                <Label>Status Keseimbangan</Label>
                <div
                  className={`h-9 rounded-md border px-3 flex items-center gap-2 text-xs font-medium ${
                    isBalanced
                      ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                  }`}
                >
                  {isBalanced ? <CheckCircle2 className="size-4" /> : <AlertTriangle className="size-4" />}
                  {isBalanced ? 'Seimbang' : 'Belum Seimbang'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Keterangan Jurnal</Label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Contoh: Penyesuaian beban penyusutan bulan Desember"
                required
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Baris Akun (Double-Entry)</Label>
                <Button type="button" size="sm" variant="outline" onClick={addLine} className="h-7 text-xs">
                  <Plus className="size-3.5 mr-1" /> Tambah Baris
                </Button>
              </div>
              <div className="space-y-2">
                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <select
                      className="col-span-4 h-9 rounded-md border border-input bg-background px-2 text-xs"
                      value={line.coa_id}
                      onChange={(e) => updateLine(idx, 'coa_id', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Akun COA --</option>
                      {coaList.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.account_code} - {c.account_name}
                        </option>
                      ))}
                    </select>
                    <Input
                      type="number"
                      min={0}
                      placeholder="Debit (Rp)"
                      className="col-span-2 h-9 text-xs"
                      value={line.debit}
                      onChange={(e) => updateLine(idx, 'debit', e.target.value)}
                    />
                    <Input
                      type="number"
                      min={0}
                      placeholder="Kredit (Rp)"
                      className="col-span-2 h-9 text-xs"
                      value={line.credit}
                      onChange={(e) => updateLine(idx, 'credit', e.target.value)}
                    />
                    <Input
                      placeholder="Memo baris"
                      className="col-span-3 h-9 text-xs"
                      value={line.line_memo}
                      onChange={(e) => updateLine(idx, 'line_memo', e.target.value)}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="col-span-1 h-9 text-muted-foreground hover:text-destructive"
                      onClick={() => removeLine(idx)}
                      disabled={lines.length <= 2}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-6 pt-2 text-xs font-semibold">
                <span>Total Debit: {formatRupiah(totalDebit)}</span>
                <span>Total Kredit: {formatRupiah(totalCredit)}</span>
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={createMutation.isPending || !isBalanced}>
                {createMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
                Posting Jurnal
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
