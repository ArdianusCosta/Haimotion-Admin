'use client'

import React from 'react'
import { useRouter } from 'next/navigation'
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  BookOpen,
  BarChart3,
  Package,
  List,
  Target,
  Users,
  ArrowRight,
  ArrowDown,
  CheckCircle2,
  GitMerge,
  RotateCcw,
  ShieldCheck,
  Database,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'

interface FlowStepCardProps {
  step: string
  title: string
  subtitle: string
  icon: React.ElementType
  colorClass: string
  href: string
  bullets: string[]
}

function FlowStepCard({
  step,
  title,
  subtitle,
  icon: Icon,
  colorClass,
  href,
  bullets,
}: FlowStepCardProps) {
  const router = useRouter()
  return (
    <div
      onClick={() => router.push(href)}
      className="group rounded-2xl border border-border bg-card p-5 shadow-xs hover:border-primary/50 hover:shadow-md transition-all cursor-pointer flex flex-col gap-3"
    >
      <div className="flex items-start justify-between gap-2">
        <div className={`size-10 rounded-xl flex items-center justify-center shrink-0 ${colorClass}`}>
          <Icon className="size-5" />
        </div>
        <Badge variant="outline" className="text-[11px] font-mono">
          {step}
        </Badge>
      </div>
      <div>
        <h3 className="font-bold text-base group-hover:text-primary transition-colors">{title}</h3>
        <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
      </div>
      <ul className="space-y-1.5 text-xs text-foreground/80 mt-1">
        {bullets.map((b, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <CheckCircle2 className="size-3.5 text-primary shrink-0 mt-0.5" />
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <div className="pt-2 mt-auto border-t border-border/50 flex items-center justify-between text-xs font-medium text-primary">
        <span>Buka Menu</span>
        <ArrowRight className="size-3.5 group-hover:translate-x-1 transition-transform" />
      </div>
    </div>
  )
}

export function FinanceWorkflowPage() {
  const router = useRouter()

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge className="bg-primary/15 text-primary border-primary/30 gap-1">
              <GitMerge className="size-3" /> Panduan Sistem
            </Badge>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Alur Kerja Modul Finance</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Diagram visual, alur pencatatan akuntansi double-entry, dan panduan penggunaan dari setup hingga laporan keuangan.
          </p>
        </div>
        <Button onClick={() => router.push('/finance/overview')} variant="outline" className="gap-2">
          <BarChart3 className="size-4" /> Ke Dashboard Finance
        </Button>
      </div>

      {/* VISUAL DIAGRAM WITH SVG ARROWS & LINES */}
      <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">1. Diagram Alur Data Keuangan (End-to-End)</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Setiap transaksi penjualan, pembelian, dan pengeluaran otomatis memperbarui saldo Kas &amp; Bank serta Buku Besar.
            </p>
          </div>
        </div>

        {/* Visual Flowchart */}
        <div className="flex flex-col items-center gap-2">
          {/* Row 1: Master Data */}
          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              onClick={() => router.push('/finance/chart-of-accounts')}
              className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 cursor-pointer hover:bg-blue-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-blue-500">
                <List className="size-4" /> 1A. Akun Perkiraan (COA)
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Setup akun Aset, Liabilitas, Ekuitas, Pendapatan &amp; Beban.
              </p>
            </div>
            <div
              onClick={() => router.push('/finance/products-services')}
              className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 cursor-pointer hover:bg-blue-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-blue-500">
                <Package className="size-4" /> 1B. Barang &amp; Jasa
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Katalog produk/layanan beserta harga satuan untuk faktur.
              </p>
            </div>
            <div
              onClick={() => router.push('/finance/sales/pelanggan')}
              className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 cursor-pointer hover:bg-blue-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-blue-500">
                <Users className="size-4" /> 1C. Pelanggan &amp; Pemasok
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Database kontak klien (Sales) dan vendor/supplier (Purchase).
              </p>
            </div>
          </div>

          {/* Connector SVG */}
          <div className="py-1 flex flex-col items-center">
            <svg width="240" height="36" viewBox="0 0 240 36" className="text-primary/70">
              <line x1="30" y1="0" x2="30" y2="18" stroke="currentColor" strokeWidth="2" />
              <line x1="120" y1="0" x2="120" y2="32" stroke="currentColor" strokeWidth="2" />
              <line x1="210" y1="0" x2="210" y2="18" stroke="currentColor" strokeWidth="2" />
              <line x1="30" y1="18" x2="210" y2="18" stroke="currentColor" strokeWidth="2" />
              <polygon points="115,28 125,28 120,36" fill="currentColor" />
            </svg>
          </div>

          {/* Row 2: Two Transaction Streams */}
          <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-emerald-500 flex items-center gap-2">
                  <TrendingUp className="size-4" /> 2A. Arus Pemasukan (Penjualan)
                </span>
                <Badge variant="outline" className="text-[10px] border-emerald-500/30 text-emerald-500">
                  Uang Masuk
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  onClick={() => router.push('/finance/sales/faktur')}
                  className="px-2.5 py-1 rounded-md bg-card border hover:border-emerald-500 font-medium cursor-pointer"
                >
                  Buat Faktur Penjualan
                </button>
                <ArrowRight className="size-3.5 text-emerald-500" />
                <span className="px-2.5 py-1 rounded-md bg-card border">Catat Pembayaran</span>
                <ArrowRight className="size-3.5 text-emerald-500" />
                <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-400 font-medium">
                  + Saldo Kas/Bank &amp; Piutang Lunas
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-sm text-rose-500 flex items-center gap-2">
                  <TrendingDown className="size-4" /> 2B. Arus Pengeluaran &amp; Pembelian
                </span>
                <Badge variant="outline" className="text-[10px] border-rose-500/30 text-rose-500">
                  Uang Keluar
                </Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  onClick={() => router.push('/finance/expenses')}
                  className="px-2.5 py-1 rounded-md bg-card border hover:border-rose-500 font-medium cursor-pointer"
                >
                  Pengeluaran / Faktur Beli
                </button>
                <ArrowRight className="size-3.5 text-rose-500" />
                <span className="px-2.5 py-1 rounded-md bg-card border">Bayar via Kas/Bank</span>
                <ArrowRight className="size-3.5 text-rose-500" />
                <span className="px-2.5 py-1 rounded-md bg-rose-500/15 text-rose-400 font-medium">
                  - Saldo Kas/Bank &amp; Beban Tercatat
                </span>
              </div>
            </div>
          </div>

          {/* Connector Down */}
          <div className="py-1 flex flex-col items-center text-primary/70">
            <div className="w-0.5 h-5 bg-current" />
            <ArrowDown className="size-4 -mt-1" />
          </div>

          {/* Row 3: Central Accounting Engine */}
          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              onClick={() => router.push('/finance/cash-bank')}
              className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 cursor-pointer hover:bg-amber-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-500">
                <Wallet className="size-4" /> 3A. Kas &amp; Bank
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Saldo real-time seluruh rekening kas/bank &amp; transfer antar rekening.
              </p>
            </div>
            <div
              onClick={() => router.push('/finance/jurnal')}
              className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 cursor-pointer hover:bg-amber-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-500">
                <BookOpen className="size-4" /> 3B. Jurnal Umum (Double-Entry)
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Otomatis mencatat Debit/Kredit transaksi + input jurnal penyesuaian manual.
              </p>
            </div>
            <div
              onClick={() => router.push('/finance/anggaran')}
              className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 cursor-pointer hover:bg-amber-500/10 transition-colors"
            >
              <div className="flex items-center gap-2 font-semibold text-sm text-amber-500">
                <Target className="size-4" /> 3C. Anggaran (Budget)
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                Kontrol batas pengeluaran operasional dan realisasi anggaran per proyek.
              </p>
            </div>
          </div>

          {/* Connector Down */}
          <div className="py-1 flex flex-col items-center text-primary/70">
            <div className="w-0.5 h-5 bg-current" />
            <ArrowDown className="size-4 -mt-1" />
          </div>

          {/* Row 4: Financial Reports */}
          <div
            onClick={() => router.push('/finance/reports')}
            className="w-full rounded-xl border-2 border-primary/40 bg-primary/10 p-5 cursor-pointer hover:bg-primary/15 transition-colors text-center space-y-2"
          >
            <div className="flex items-center justify-center gap-2 font-bold text-base text-primary">
              <BarChart3 className="size-5" /> 4. Laporan Keuangan Otomatis (Real-Time)
            </div>
            <p className="text-xs text-muted-foreground max-w-2xl mx-auto">
              Laba Rugi · Neraca Keuangan · Buku Besar · Arus Kas · Pengeluaran per Kategori · Piutang &amp; Utang Faktur (Siap Ekspor CSV)
            </p>
          </div>
        </div>
      </div>

      {/* TEXT GUIDE CARDS */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold">2. Panduan Detail Langkah-demi-Langkah</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <FlowStepCard
            step="STEP 01"
            title="Siapkan Master Data"
            subtitle="Dilakukan di awal setup perusahaan"
            icon={List}
            colorClass="bg-blue-500/10 text-blue-500"
            href="/finance/chart-of-accounts"
            bullets={[
              'Pastikan akun Kas & Bank sudah dibuat di Kas & Bank.',
              'Lengkapi daftar Akun Perkiraan (COA) bila ada aset/ekuitas khusus.',
              'Tambahkan daftar Barang & Jasa agar pembuatan faktur lebih cepat.',
            ]}
          />
          <FlowStepCard
            step="STEP 02"
            title="Catat Penjualan & Tagihan"
            subtitle="Menghasilkan Piutang & Pemasukan"
            icon={TrendingUp}
            colorClass="bg-emerald-500/10 text-emerald-500"
            href="/finance/sales/faktur"
            bullets={[
              'Buat Faktur Penjualan untuk pelanggan.',
              'Saat pembayaran diterima, klik Catat Pembayaran & pilih rekening tujuan.',
              'Saldo Kas/Bank otomatis bertambah & status faktur menjadi Paid.',
            ]}
          />
          <FlowStepCard
            step="STEP 03"
            title="Catat Pengeluaran & Pembelian"
            subtitle="Menghasilkan Utang & Beban"
            icon={TrendingDown}
            colorClass="bg-rose-500/10 text-rose-500"
            href="/finance/expenses"
            bullets={[
              'Input Pengeluaran Operasional (listrik, internet, iklan, dll) atau Faktur Pembelian.',
              'Ubah status ke Paid / bayar tagihan melalui akun Kas/Bank.',
              'Otomatis memotong saldo Kas/Bank & masuk ke laporan Laba Rugi.',
            ]}
          />
          <FlowStepCard
            step="STEP 04"
            title="Pantau Kas, Bank & Transfer"
            subtitle="Kontrol likuiditas harian"
            icon={Wallet}
            colorClass="bg-amber-500/10 text-amber-500"
            href="/finance/cash-bank"
            bullets={[
              'Cek saldo terkini seluruh rekening Kas & Bank.',
              'Gunakan fitur Transfer Antar Akun (tidak dihitung sebagai beban/pendapatan).',
            ]}
          />
          <FlowStepCard
            step="STEP 05"
            title="Anggaran & Jurnal Penyesuaian"
            subtitle="Kontrol budget & akuntansi"
            icon={BookOpen}
            colorClass="bg-purple-500/10 text-purple-500"
            href="/finance/jurnal"
            bullets={[
              'Tetapkan batas Anggaran (Budget) per periode atau per proyek.',
              'Gunakan Jurnal Umum untuk melihat seluruh jurnal otomatis atau membuat jurnal penyesuaian manual (Debit = Kredit).',
            ]}
          />
          <FlowStepCard
            step="STEP 06"
            title="Evaluasi Laporan Keuangan"
            subtitle="Analisis performa & ekspor"
            icon={BarChart3}
            colorClass="bg-primary/10 text-primary"
            href="/finance/reports"
            bullets={[
              'Filter periode tanggal untuk melihat Laba Rugi, Neraca, Arus Kas, & Buku Besar.',
              'Pantau faktur yang belum lunas di Piutang & Utang Faktur.',
              'Klik Ekspor CSV untuk pelaporan ke manajemen atau pajak.',
            ]}
          />
        </div>
      </div>

      {/* SECTION 3: INTEGRASI HR -> PAYROLL 2026 -> FINANCE & SOFT DELETE */}
      <div className="rounded-2xl border border-primary/30 bg-card/70 p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 gap-1">
                <Database className="size-3" /> Update Relasi Sistem Terbaru
              </Badge>
            </div>
            <h2 className="text-lg font-bold">3. Alur Integrasi HR → Payroll 2026 → Finance &amp; Soft Delete</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Seluruh perubahan Payroll 2026 terhubung otomatis ke Pengeluaran Finance, Jurnal Umum, dan dilengkapi Soft Delete agar data lama tetap aman.
            </p>
          </div>
          <Button onClick={() => router.push('/hr/payroll')} variant="outline" size="sm" className="gap-1.5 shrink-0">
            <Users className="size-4" /> Buka Payroll 2026
          </Button>
        </div>

        {/* Relational Flow Diagram */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3 items-stretch">
          <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-1.5">
            <div className="text-xs font-bold text-blue-400">1. Master Karyawan (HR)</div>
            <p className="text-[11px] text-muted-foreground">
              Data dari <strong>NEW Data Karyawan (32 Kolom)</strong> otomatis mengisi ID Karyawan, Status Karyawan, Divisi, Jabatan, THP, dan Nomor Rekening.
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 space-y-1.5">
            <div className="text-xs font-bold text-amber-400">2. Hitung Payroll 2026</div>
            <p className="text-[11px] text-muted-foreground">
              Rumus otomatis: <strong>Prorate = Gaji Pokok / Hari Aktif</strong>, <strong>Pot. Alfa = Hari Alfa × Prorate</strong>, <strong>Pot. Telat = Hari Telat × Rp 5.000</strong>, dikurangi Kasbon + Bonus.
            </p>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-1.5">
            <div className="text-xs font-bold text-emerald-400">3. Sinkron ke Finance</div>
            <p className="text-[11px] text-muted-foreground">
              Otomatis membuat/update <strong>FinanceExpense</strong> (<code>payroll_id</code>) &amp; memposting Jurnal Double-Entry <strong>Beban Gaji (Debit) vs Bank Mandiri (Kredit)</strong> saat status <em>Done / Paid</em>.
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-1.5">
            <div className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
              <RotateCcw className="size-3.5" /> 4. Soft Delete &amp; Restore
            </div>
            <p className="text-[11px] text-muted-foreground">
              Menghapus Payroll <strong>tidak menghapus permanen</strong> (<code>deleted_at</code>). Pengeluaran Finance ikut diarsipkan &amp; Jurnal Umum otomatis membuat <strong>Jurnal Pembalik (Reversal)</strong>. Data bisa dipulihkan kapan saja dari tab Arsip.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-muted/20 p-4 flex items-start gap-3 text-xs text-muted-foreground">
          <ShieldCheck className="size-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">Ringkasan Relasi &amp; Sinkronisasi Aktif:</p>
            <p>
              • <strong>Hapus / Arsip Payroll</strong> → Otomatis menyembunyikan <code>FinanceExpense</code> terkait (<code>deleted_at</code>) &amp; membuat Reversal <code>JournalEntry</code> jika sudah berstatus Paid.<br />
              • <strong>Pulihkan (Restore) Payroll</strong> → Otomatis mengembalikan data Payroll dan relasi <code>FinanceExpense</code> tanpa duplikasi.<br />
              • <strong>Import Excel Payroll 2026</strong> → Mendukung multi-sheet bulanan (Maret–Desember 2026) dan langsung terhubung ke data karyawan &amp; Finance.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
