'use client'

import React, { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Upload, Loader2, X, FileText, Send, Save } from 'lucide-react'
import { toast } from 'sonner'
import type { ReimbursementRecord, SupportingDoc } from '@/types/reimbursement'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialData: ReimbursementRecord | null
  employees: Array<{ id: number; name: string; jabatan: string }>
  expenseCoas: Array<{ id: number; account_code: string; account_name: string }>
  categories: Array<{ id: number; name: string }>
  currentUserId: number
  canSelectEmployee: boolean
  isSubmitting: boolean
  onSave: (payload: any) => void
}

const PAYMENT_METHODS = ['Transfer Bank', 'Cash / Tunai', 'E-Wallet (GoPay/OVO/DANA)', 'Kartu Kredit Pribadi']

export function ReimbursementFormDialog({
  open,
  onOpenChange,
  initialData,
  employees,
  expenseCoas,
  categories,
  currentUserId,
  canSelectEmployee,
  isSubmitting,
  onSave,
}: Props) {
  const receiptInputRef = useRef<HTMLInputElement | null>(null)
  const docsInputRef = useRef<HTMLInputElement | null>(null)
  const [uploadingReceipt, setUploadingReceipt] = useState(false)
  const [uploadingDoc, setUploadingDoc] = useState(false)

  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    employee_id: currentUserId,
    expense_date: today,
    category: '',
    category_id: '' as string,
    coa_id: '' as string,
    description: '',
    amount: '',
    payment_method: 'Transfer Bank',
    receipt_url: '',
    supporting_docs: [] as SupportingDoc[],
    notes: '',
  })

  useEffect(() => {
    if (!open) return
    if (initialData) {
      setForm({
        employee_id: initialData.employee_id,
        expense_date: initialData.expense_date,
        category: initialData.category,
        category_id: initialData.category_id ? String(initialData.category_id) : '',
        coa_id: initialData.coa_id ? String(initialData.coa_id) : '',
        description: initialData.description,
        amount: String(initialData.amount),
        payment_method: initialData.payment_method || 'Transfer Bank',
        receipt_url: initialData.receipt_url || '',
        supporting_docs: initialData.supporting_docs || [],
        notes: initialData.notes || '',
      })
    } else {
      setForm({
        employee_id: currentUserId,
        expense_date: today,
        category: categories[0]?.name || 'Operasional Kantor',
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        coa_id: expenseCoas[0]?.id ? String(expenseCoas[0].id) : '',
        description: '',
        amount: '',
        payment_method: 'Transfer Bank',
        receipt_url: '',
        supporting_docs: [],
        notes: '',
      })
    }
  }, [open, initialData, currentUserId, categories, expenseCoas, today])

  const uploadSingleFile = async (file: File): Promise<string> => {
    const fd = new FormData()
    fd.append('file', file)
    const res = await fetch('/api/upload', { method: 'POST', body: fd })
    const json = await res.json()
    if (!res.ok || !json?.url) throw new Error(json?.error || 'Upload gagal')
    return json.url
  }

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      setUploadingReceipt(true)
      const url = await uploadSingleFile(file)
      setForm((prev) => ({ ...prev, receipt_url: url }))
      toast.success('Bukti struk berhasil diunggah')
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mengunggah struk')
    } finally {
      setUploadingReceipt(false)
    }
  }

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    e.target.value = ''
    if (files.length === 0) return
    try {
      setUploadingDoc(true)
      const uploaded: SupportingDoc[] = []
      for (const f of files) {
        const url = await uploadSingleFile(f)
        uploaded.push({ name: f.name, url })
      }
      setForm((prev) => ({ ...prev, supporting_docs: [...prev.supporting_docs, ...uploaded] }))
      toast.success(`${uploaded.length} dokumen pendukung diunggah`)
    } catch (err: any) {
      toast.error(err?.message || 'Gagal mengunggah dokumen')
    } finally {
      setUploadingDoc(false)
    }
  }

  const submitForm = (submitImmediately: boolean) => {
    const amountNum = Number(form.amount)
    if (!form.description.trim()) {
      toast.error('Deskripsi pengeluaran wajib diisi.')
      return
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      toast.error('Nominal harus lebih besar dari 0.')
      return
    }
    if (submitImmediately && !form.receipt_url) {
      toast.error('Lampirkan bukti transaksi (Receipt) sebelum mengirim pengajuan.')
      return
    }

    onSave({
      id: initialData?.id,
      employee_id: Number(form.employee_id),
      expense_date: form.expense_date,
      category: form.category || 'Operasional Kantor',
      category_id: form.category_id ? Number(form.category_id) : null,
      coa_id: form.coa_id ? Number(form.coa_id) : null,
      description: form.description.trim(),
      amount: amountNum,
      payment_method: form.payment_method,
      receipt_url: form.receipt_url || null,
      supporting_docs: form.supporting_docs,
      notes: form.notes.trim() || null,
      submitImmediately,
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initialData ? 'Edit Pengajuan Reimbursement' : 'Ajukan Reimbursement Baru'}</DialogTitle>
          <DialogDescription className="text-xs">
            Catat pengeluaran pribadi yang dibayarkan terlebih dahulu untuk diajukan penggantian ke Finance.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Karyawan / Pemohon</Label>
              <select
                value={form.employee_id}
                disabled={!canSelectEmployee}
                onChange={(e) => setForm({ ...form, employee_id: Number(e.target.value) })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs disabled:opacity-60"
              >
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.jabatan ? `(${emp.jabatan})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Tanggal Pengeluaran</Label>
              <Input
                type="date"
                value={form.expense_date}
                onChange={(e) => setForm({ ...form, expense_date: e.target.value })}
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Kategori Pengeluaran</Label>
              <select
                value={form.category}
                onChange={(e) => {
                  const cat = categories.find((c) => c.name === e.target.value)
                  setForm({
                    ...form,
                    category: e.target.value,
                    category_id: cat ? String(cat.id) : '',
                  })
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
              >
                {categories.length === 0 && <option value="Operasional Kantor">Operasional Kantor</option>}
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Akun Beban (COA)</Label>
              <select
                value={form.coa_id}
                onChange={(e) => setForm({ ...form, coa_id: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
              >
                <option value="">-- Otomatis (COA Beban Aktif) --</option>
                {expenseCoas.map((coa) => (
                  <option key={coa.id} value={coa.id}>
                    {coa.account_code} - {coa.account_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Metode Pembayaran Awal</Label>
              <select
                value={form.payment_method}
                onChange={(e) => setForm({ ...form, payment_method: e.target.value })}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <Label className="text-xs">Deskripsi Pengeluaran <span className="text-destructive">*</span></Label>
              <Input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Contoh: Biaya tol & bensin visit klien Toko Manur"
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Nominal (IDR) <span className="text-destructive">*</span></Label>
              <Input
                type="number"
                min="1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="150000"
                className="h-9 text-xs font-mono"
              />
            </div>
          </div>

          {/* Receipt & Supporting Docs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Bukti Transaksi / Struk (Receipt)</Label>
              <input ref={receiptInputRef} type="file" accept="image/*,.pdf" className="hidden" onChange={handleReceiptUpload} />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={uploadingReceipt}
                  onClick={() => receiptInputRef.current?.click()}
                  className="gap-1.5 text-xs"
                >
                  {uploadingReceipt ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
                  {form.receipt_url ? 'Ganti Struk' : 'Upload Struk'}
                </Button>
                {form.receipt_url && (
                  <a href={form.receipt_url} target="_blank" rel="noreferrer" className="text-xs text-primary underline truncate max-w-[160px]">
                    Lihat Struk
                  </a>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Dokumen Pendukung (Opsional)</Label>
              <input ref={docsInputRef} type="file" multiple className="hidden" onChange={handleDocUpload} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={uploadingDoc}
                onClick={() => docsInputRef.current?.click()}
                className="gap-1.5 text-xs"
              >
                {uploadingDoc ? <Loader2 className="size-3.5 animate-spin" /> : <FileText className="size-3.5" />}
                Tambah Dokumen
              </Button>
              {form.supporting_docs.length > 0 && (
                <div className="space-y-1 pt-1">
                  {form.supporting_docs.map((doc, idx) => (
                    <div key={`${doc.url}-${idx}`} className="flex items-center justify-between text-[11px] bg-muted/40 rounded px-2 py-1">
                      <a href={doc.url} target="_blank" rel="noreferrer" className="truncate text-primary hover:underline">
                        {doc.name}
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            supporting_docs: prev.supporting_docs.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-muted-foreground hover:text-destructive ml-2"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Catatan Tambahan (Opsional)</Label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Catatan untuk tim Finance / Approver..."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs"
            />
          </div>
        </div>

        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
            Batal
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => submitForm(false)} disabled={isSubmitting} className="gap-1.5">
            <Save className="size-3.5" />
            Simpan Draft
          </Button>
          <Button type="button" size="sm" onClick={() => submitForm(true)} disabled={isSubmitting} className="gap-1.5">
            {isSubmitting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            Kirim Pengajuan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
