'use client'

import React, { useState, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Upload, FileArchive, FileSpreadsheet, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'

interface ImportSummary {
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

interface ImportFinanceModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

export function ImportFinanceModal({ open, onOpenChange, onSuccess }: ImportFinanceModalProps) {
  const queryClient = useQueryClient()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [files, setFiles] = useState<File[]>([])
  const [resetBeforeImport, setResetBeforeImport] = useState(false)
  const [excludeKeywords, setExcludeKeywords] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [summary, setSummary] = useState<ImportSummary | null>(null)

  const handleFileAdd = (incoming: FileList | null) => {
    if (!incoming) return
    const valid = Array.from(incoming).filter((f) =>
      /\.(zip|csv|xlsx|xls)$/i.test(f.name)
    )
    if (valid.length === 0) {
      toast.error('Format file harus .zip, .csv, .xlsx, atau .xls')
      return
    }
    setFiles((prev) => {
      const existingNames = new Set(prev.map((p) => p.name))
      return [...prev, ...valid.filter((v) => !existingNames.has(v.name))]
    })
    setSummary(null)
  }

  const removeFile = (name: string) => {
    setFiles((prev) => prev.filter((f) => f.name !== name))
  }

  const handleClose = (nextOpen: boolean) => {
    if (isSubmitting) return
    if (!nextOpen) {
      setSummary(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async () => {
    if (files.length === 0) {
      toast.error('Pilih minimal satu file untuk diimpor.')
      return
    }

    setIsSubmitting(true)
    setSummary(null)

    try {
      const formData = new FormData()
      files.forEach((file) => formData.append('files', file))
      formData.append('resetBeforeImport', resetBeforeImport ? 'true' : 'false')
      formData.append('excludeKeywords', excludeKeywords)

      const res = await fetch('/api/finance/import', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal mengimpor data finance.')
      }

      setSummary(data.summary)
      toast.success('Data finance berhasil diimpor!')
      await queryClient.invalidateQueries({ queryKey: ['finance'] })
      onSuccess?.()
    } catch (err: any) {
      toast.error(err?.message || 'Terjadi kesalahan saat mengimpor data.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="w-5 h-5 text-primary" />
            Impor Data Finance
          </DialogTitle>
          <DialogDescription>
            Unggah paket file <strong>.zip</strong> (ekspor laporan keuangan) atau file{' '}
            <strong>.csv / .xlsx</strong> seperti <code className="text-xs">general-ledger</code> dan{' '}
            <code className="text-xs">outstanding</code>.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragging(false)
              handleFileAdd(e.dataTransfer.files)
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
              isDragging
                ? 'border-primary bg-primary/5'
                : 'border-border hover:border-primary/50 hover:bg-muted/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".zip,.csv,.xlsx,.xls"
              multiple
              className="hidden"
              onChange={(e) => {
                handleFileAdd(e.target.files)
                e.target.value = ''
              }}
            />
            <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">
              Klik atau seret file ZIP / CSV / Excel ke sini
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              Mendukung arsip ZIP gabungan maupun beberapa file CSV sekaligus
            </p>
          </div>

          {/* Selected files list */}
          {files.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">File Dipilih ({files.length})</Label>
              <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                {files.map((file) => (
                  <div
                    key={file.name}
                    className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {file.name.toLowerCase().endsWith('.zip') ? (
                        <FileArchive className="w-4 h-4 text-amber-500 shrink-0" />
                      ) : (
                        <FileSpreadsheet className="w-4 h-4 text-emerald-500 shrink-0" />
                      )}
                      <span className="truncate font-medium">{file.name}</span>
                      <span className="text-muted-foreground shrink-0">
                        ({(file.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(file.name)}
                      className="text-muted-foreground hover:text-destructive p-0.5 cursor-pointer"
                      aria-label={`Hapus ${file.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reset option */}
          <label className="flex items-start gap-3 rounded-xl border border-border bg-card p-3.5 cursor-pointer hover:bg-muted/30 transition-colors">
            <input
              type="checkbox"
              checked={resetBeforeImport}
              onChange={(e) => setResetBeforeImport(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
            />
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium text-foreground">
                  Hapus semua data finance lama sebelum impor
                </span>
                <Badge variant="outline" className="text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400">
                  Slip Gaji Tetap Aman
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Menghapus seluruh jurnal, transaksi kas/bank, pengeluaran, faktur, pembayaran, dan
                anggaran sebelum memasukkan data baru. Data <strong>Slip Gaji (HR Payroll)</strong>{' '}
                tidak akan dihapus.
              </p>
              {resetBeforeImport && (
                <div className="flex items-center gap-1.5 text-[11px] text-amber-600 dark:text-amber-400 pt-1">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>Perhatian: Data finance lama akan diganti total dengan file yang diunggah.</span>
                </div>
              )}
            </div>
          </label>

          {/* Optional exclude keywords */}
          <div className="space-y-1.5">
            <Label htmlFor="exclude-keywords" className="text-xs font-medium">
              Kecualikan Referensi / Kata Kunci (Opsional)
            </Label>
            <textarea
              id="exclude-keywords"
              rows={2}
              value={excludeKeywords}
              onChange={(e) => setExcludeKeywords(e.target.value)}
              placeholder="Contoh: KREDIVO-NOV-2026, PINJAMAN-FINTECH-2026, Lentera Dana"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <p className="text-[11px] text-muted-foreground">
              Baris CSV yang mengandung kata kunci di atas (pisahkan dengan koma atau baris baru)
              akan otomatis dilewati saat impor.
            </p>
          </div>

          {/* Result summary */}
          {summary && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Impor Selesai</span>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                <div>Jurnal Masuk: <strong className="text-foreground">{summary.journalEntriesImported}</strong> ({summary.journalLinesImported} baris)</div>
                <div>Faktur / Tagihan: <strong className="text-foreground">{summary.invoicesImported}</strong> ({summary.paymentsImported} bayar)</div>
                <div>Transaksi Kas/Bank: <strong className="text-foreground">{summary.transactionsImported}</strong></div>
                <div>Pengeluaran: <strong className="text-foreground">{summary.expensesImported}</strong></div>
                <div>Akun COA / Bank: <strong className="text-foreground">{summary.coaUpserted} / {summary.accountsUpserted}</strong></div>
                <div>Slip Gaji Aman: <strong className="text-emerald-600 dark:text-emerald-400">{summary.payrollPreservedCount} data</strong></div>
              </div>
              {summary.excludedRowsCount > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Baris dikecualikan: <strong>{summary.excludedRowsCount}</strong>
                </p>
              )}
              {summary.skippedSummaryFiles.length > 0 && (
                <p className="text-[11px] text-muted-foreground">
                  Ringkasan otomatis dilewati ({summary.skippedSummaryFiles.join(', ')}).
                </p>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => handleClose(false)} disabled={isSubmitting}>
            Tutup
          </Button>
          <Button onClick={handleSubmit} disabled={isSubmitting || files.length === 0} className="gap-2">
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {isSubmitting ? 'Mengimpor...' : 'Mulai Impor'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
