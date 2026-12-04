'use client'

import React, { useState, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  getFinanceBudgets,
  createFinanceBudget,
  deleteFinanceBudget,
  getFinanceCategories,
} from '@/app/actions/finance'
import { getProjects } from '@/app/actions/projects'
import { formatRupiah } from '@/lib/currency'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Plus, Trash2, Wallet, TrendingUp, Calendar, FolderKanban, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

export function AnggaranPage() {
  const queryClient = useQueryClient()
  const [openCreate, setOpenCreate] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(() => {
    const d = new Date()
    d.setMonth(d.getMonth() + 1)
    return d.toISOString().slice(0, 10)
  })
  const [categoryId, setCategoryId] = useState('')
  const [projectId, setProjectId] = useState('')

  const { data: budgetsRes, isLoading } = useQuery({
    queryKey: ['finance-budgets-all'],
    queryFn: () => getFinanceBudgets(),
  })

  const { data: categoriesRes } = useQuery({
    queryKey: ['finance-categories'],
    queryFn: () => getFinanceCategories(),
  })

  const { data: projectsRes } = useQuery({
    queryKey: ['projects-for-budget'],
    queryFn: () => getProjects(),
  })

  const budgets: any[] = Array.isArray(budgetsRes?.data) ? budgetsRes.data : []
  const categories: any[] = Array.isArray(categoriesRes?.data) ? categoriesRes.data : []
  const projects: any[] = Array.isArray(projectsRes?.data) ? projectsRes.data : []

  const totals = useMemo(() => {
    const totalBudget = budgets.reduce((s, b) => s + Number(b.amount || 0), 0)
    const totalSpent = budgets.reduce((s, b) => s + Number(b.spent || 0), 0)
    return {
      totalBudget,
      totalSpent,
      remaining: Math.max(0, totalBudget - totalSpent),
    }
  }, [budgets])

  const createMutation = useMutation({
    mutationFn: () =>
      createFinanceBudget({
        name: name.trim(),
        amount: Number(amount),
        start_date: startDate,
        end_date: endDate,
        category_id: categoryId ? Number(categoryId) : undefined,
        project_id: projectId ? Number(projectId) : undefined,
      }),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || 'Gagal membuat anggaran')
        return
      }
      toast.success('Anggaran berhasil ditambahkan')
      queryClient.invalidateQueries({ queryKey: ['finance-budgets-all'] })
      setOpenCreate(false)
      setName('')
      setAmount('')
      setCategoryId('')
      setProjectId('')
    },
    onError: (err: any) => toast.error(err?.message || 'Gagal membuat anggaran'),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteFinanceBudget(id),
    onSuccess: (res) => {
      if (!res.success) {
        toast.error(res.error || 'Gagal menghapus anggaran')
        return
      }
      toast.success('Anggaran dihapus')
      queryClient.invalidateQueries({ queryKey: ['finance-budgets-all'] })
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !amount || Number(amount) <= 0) {
      toast.error('Nama dan nominal anggaran harus valid')
      return
    }
    createMutation.mutate()
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Anggaran (Budget)</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Kelola batas anggaran operasional dan anggaran per proyek dalam Rupiah.
          </p>
        </div>
        <Button onClick={() => setOpenCreate(true)} className="gap-2">
          <Plus className="size-4" /> Tambah Anggaran
        </Button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <Wallet className="size-3.5 text-primary" /> Total Anggaran
          </div>
          <div className="text-2xl font-bold">{formatRupiah(totals.totalBudget)}</div>
        </div>
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <TrendingUp className="size-3.5 text-amber-500" /> Total Terpakai
          </div>
          <div className="text-2xl font-bold text-amber-500">{formatRupiah(totals.totalSpent)}</div>
        </div>
        <div className="rounded-xl border bg-card p-5 space-y-1">
          <div className="text-xs text-muted-foreground">Sisa Anggaran</div>
          <div className="text-2xl font-bold text-emerald-500">{formatRupiah(totals.remaining)}</div>
        </div>
      </div>

      {/* Budget List */}
      <div className="rounded-xl border bg-card overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : budgets.length === 0 ? (
          <div className="p-12 text-center text-sm text-muted-foreground">
            Belum ada anggaran yang dibuat. Klik &ldquo;Tambah Anggaran&rdquo; untuk memulai.
          </div>
        ) : (
          <div className="divide-y">
            {budgets.map((b) => {
              const pct = b.amount > 0 ? Math.min(100, Math.round((b.spent / b.amount) * 100)) : 0
              const isOver = b.spent > b.amount
              return (
                <div key={b.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-base">{b.name}</span>
                      {b.category?.name && <Badge variant="secondary">{b.category.name}</Badge>}
                      {b.project?.name && (
                        <Badge variant="outline" className="gap-1">
                          <FolderKanban className="size-3" /> {b.project.name}
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <Calendar className="size-3.5" />
                      <span>
                        {new Date(b.start_date).toLocaleDateString('id-ID')} –{' '}
                        {new Date(b.end_date).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <div className="w-full max-w-md h-2 bg-muted rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full ${isOver ? 'bg-destructive' : 'bg-primary'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <div className="font-bold text-sm">{formatRupiah(b.amount)}</div>
                      <div className={`text-xs ${isOver ? 'text-destructive' : 'text-muted-foreground'}`}>
                        Terpakai: {formatRupiah(b.spent)} ({pct}%)
                      </div>
                    </div>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => deleteMutation.mutate(b.id)}
                      disabled={deleteMutation.isPending}
                      title="Hapus Anggaran"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Create Dialog */}
      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Tambah Anggaran Baru</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>Nama Anggaran</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Operasional Q4 2026"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label>Nominal Anggaran (Rp)</Label>
              <Input
                type="number"
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="10000000"
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Tanggal Mulai</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Selesai</Label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Kategori (Opsional)</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">-- Semua --</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Proyek (Opsional)</Label>
                <select
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm"
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                >
                  <option value="">-- Umum --</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                Batal
              </Button>
              <Button type="submit" disabled={createMutation.isPending}>
                {createMutation.isPending && <Loader2 className="size-4 mr-2 animate-spin" />}
                Simpan Anggaran
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
