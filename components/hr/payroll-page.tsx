'use client';

import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  usePayrolls,
  useCreatePayroll,
  useUpdatePayroll,
  useDeletePayroll,
  useRestorePayroll,
  useImportPayrolls,
  useGeneratePayrollsFromAttendance,
  useEmployees,
} from './queries';
import { exportPayrollsCsv } from '@/app/actions/hr';
import { HRPageHeader } from './components';
import {
  PayrollModal,
  UpdatePayrollModal,
  ProofPreviewModal,
  ConfirmActionModal,
} from './components/modals';
import {
  Search,
  Download,
  Upload,
  Plus,
  Edit3,
  Trash2,
  RotateCcw,
  CheckCircle2,
  Clock,
  Eye,
  XCircle,
  FileText,
  Archive,
  Wallet,
  TrendingDown,
  Users,
  CalendarCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useLanguage } from '@/components/language-provider';

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);

const MONTH_MAP: Record<string, string> = {
  januari: '01', january: '01', jan: '01',
  februari: '02', february: '02', feb: '02',
  maret: '03', march: '03', mar: '03',
  april: '04', apr: '04',
  mei: '05', may: '05',
  juni: '06', june: '06', jun: '06',
  juli: '07', july: '07', jully: '07', jul: '07',
  agustus: '08', august: '08', aug: '08', ags: '08',
  september: '09', sep: '09',
  oktober: '10', october: '10', oct: '10', okt: '10',
  november: '11', nov: '11',
  desember: '12', december: '12', dec: '12', des: '12',
};

function inferPeriodFromSheet(sheetName: string): string {
  const lower = sheetName.toLowerCase();
  const yearMatch = lower.match(/20\d{2}/);
  const year = yearMatch ? yearMatch[0] : '2026';
  for (const [k, mm] of Object.entries(MONTH_MAP)) {
    if (lower.includes(k)) return `${year}-${mm}`;
  }
  return new Date().toISOString().slice(0, 7);
}

function excelSerialToIso(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && val > 15000 && val < 80000) {
    const d = new Date(Math.floor(val - 25569) * 86400 * 1000);
    return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
  }
  const d = new Date(String(val).trim());
  return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

function toNumber(val: unknown): number {
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const cleaned = String(val ?? '0').replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function parsePayrollSheet(ws: XLSX.WorkSheet, sheetName: string) {
  const matrix = XLSX.utils.sheet_to_json<any[]>(ws, { header: 1, defval: '' });
  const headerIdx = matrix.findIndex(row =>
    row.some(cell => String(cell).toLowerCase().includes('id karyawan'))
  );
  if (headerIdx === -1) return [];

  const headers = matrix[headerIdx].map(h => String(h).trim().toLowerCase());
  const colIdx = (pred: (h: string) => boolean) => headers.findIndex(pred);

  const idxNo = colIdx(h => h === 'no.' || h === 'no');
  const idxNick = colIdx(h => h.includes('panggilan'));
  const idxName = colIdx(h => h === 'nama lengkap' || h === 'nama');
  const idxCode = colIdx(h => h.includes('id karyawan'));
  const idxEmpStatus = colIdx(h => h.includes('status karyawan'));
  const idxDiv = colIdx(h => h.includes('divisi'));
  const idxPos = colIdx(h => h.includes('jabatan'));
  const idxBirth = colIdx(h => h.includes('lahir'));
  const idxJoin = colIdx(h => h.includes('bergabung'));
  const idxEnd = colIdx(h => h.includes('akhir kerja'));
  const idxStartPay = colIdx(h => h.includes('mulai penggajian'));
  const idxEndPay = colIdx(h => h.includes('akhir penggajian'));
  const idxActiveDays = colIdx(h => h.includes('hari aktif'));
  const idxBasic = colIdx(h => h === 'gaji pokok');
  const idxAbsentDays = colIdx(h => h.includes('pot.tidak masuk') || h.includes('pot. tidak masuk'));
  const idxAbsentDetail = colIdx((h, ) => h.includes('detail (tanggal tidak masuk)') || (h === 'detail (tanggal)' && idxAbsentDays >= 0));
  const idxLateCount = colIdx(h => h.includes('koreksi absen'));
  const idxOtherDed = colIdx(h => h.includes('kasbon') || h.includes('potongan lainnya'));
  const idxBonus = colIdx(h => h === 'bonus');
  const idxBank = colIdx(h => h.includes('rekening'));
  const idxTransfer = colIdx(h => h.includes('status transfer'));

  const period = inferPeriodFromSheet(sheetName);
  const rows: any[] = [];

  for (let r = headerIdx + 1; r < matrix.length; r++) {
    const row = matrix[r];
    if (!row || row.length === 0) continue;
    const rowText = row.map(c => String(c)).join(' ').toLowerCase();
    if (rowText.includes('total payroll') || rowText.includes('notes')) break;

    const noVal = idxNo >= 0 ? String(row[idxNo]).trim() : '';
    const nameVal = idxName >= 0 ? String(row[idxName]).trim() : '';
    const nickVal = idxNick >= 0 ? String(row[idxNick]).trim() : '';
    if (!noVal && !nameVal && !nickVal) continue;
    if (!nameVal && !nickVal) continue;

    const transferRaw = idxTransfer >= 0 ? String(row[idxTransfer]).trim() : 'Pending';
    const absentDatesIdx = idxAbsentDays >= 0 ? idxAbsentDays + 1 : idxAbsentDetail;
    const lateDatesIdx = idxLateCount >= 0 ? idxLateCount + 1 : -1;

    rows.push({
      period,
      employeeCode: idxCode >= 0 ? String(row[idxCode]).trim() : '',
      nickname: nickVal,
      employeeName: nameVal || nickVal,
      employmentStatus: idxEmpStatus >= 0 ? String(row[idxEmpStatus]).trim() : '',
      division: idxDiv >= 0 ? String(row[idxDiv]).trim() : '',
      position: idxPos >= 0 ? String(row[idxPos]).trim() : '',
      birthDate: idxBirth >= 0 ? excelSerialToIso(row[idxBirth]) : '',
      joinDate: idxJoin >= 0 ? excelSerialToIso(row[idxJoin]) : '',
      endDate: idxEnd >= 0 ? excelSerialToIso(row[idxEnd]) : '',
      payrollStartDate: idxStartPay >= 0 ? excelSerialToIso(row[idxStartPay]) : '',
      payrollEndDate: idxEndPay >= 0 ? excelSerialToIso(row[idxEndPay]) : '',
      activeDays: idxActiveDays >= 0 ? toNumber(row[idxActiveDays]) || 22 : 22,
      basicSalary: idxBasic >= 0 ? toNumber(row[idxBasic]) : 0,
      absentDays: idxAbsentDays >= 0 ? toNumber(row[idxAbsentDays]) : 0,
      absentDates: absentDatesIdx >= 0 ? String(row[absentDatesIdx]).trim() : '',
      lateCount: idxLateCount >= 0 ? toNumber(row[idxLateCount]) : 0,
      lateDates: lateDatesIdx >= 0 ? String(row[lateDatesIdx]).trim() : '',
      otherDeduction: idxOtherDed >= 0 ? toNumber(row[idxOtherDed]) : 0,
      bonus: idxBonus >= 0 ? toNumber(row[idxBonus]) : 0,
      bankAccount: idxBank >= 0 ? String(row[idxBank]).trim() : '',
      transferStatus: transferRaw.toLowerCase() === 'done' ? 'Done' : 'Pending',
      status: transferRaw.toLowerCase() === 'done' ? 'Paid' : 'Pending',
    });
  }

  return rows;
}

export function PayrollPage() {
  const { t } = useLanguage();
  const [viewMode, setViewMode] = useState<'active' | 'trash'>('active');
  const [periodFilter, setPeriodFilter] = useState<string>('All');
  const { data: payrolls = [], isLoading } = usePayrolls({
    onlyDeleted: viewMode === 'trash',
    period: periodFilter,
  });
  const { data: employees = [] } = useEmployees();
  const createPayroll = useCreatePayroll();
  const updatePayroll = useUpdatePayroll();
  const deletePayroll = useDeletePayroll();
  const restorePayroll = useRestorePayroll();
  const importPayrollsMut = useImportPayrolls();
  const generateFromAttendance = useGeneratePayrollsFromAttendance();

  const [syncPeriod, setSyncPeriod] = useState<string>(() => new Date().toISOString().slice(0, 7));

  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingPayroll, setEditingPayroll] = useState<any | null>(null);
  const [previewProofPayroll, setPreviewProofPayroll] = useState<any | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<any | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const periods = useMemo(() => {
    const set = new Set<string>();
    (payrolls as any[]).forEach(p => {
      if (p.period) set.add(p.period);
    });
    return ['All', ...Array.from(set).sort().reverse()];
  }, [payrolls]);

  const filteredPayrolls = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (payrolls as any[]).filter(p => {
      if (!q) return true;
      const name = (p.employee_name || p.employee?.name || '').toLowerCase();
      const nick = (p.nickname || '').toLowerCase();
      const code = (p.employee_code || '').toLowerCase();
      const div = (p.division || '').toLowerCase();
      return (
        name.includes(q) ||
        nick.includes(q) ||
        code.includes(q) ||
        div.includes(q) ||
        (p.period || '').toLowerCase().includes(q) ||
        (p.status || '').toLowerCase().includes(q)
      );
    });
  }, [payrolls, search]);

  const summary = useMemo(() => {
    const list = filteredPayrolls;
    return {
      count: list.length,
      totalNet: list.reduce((s, p) => s + Number(p.net_pay || 0), 0),
      totalDeduction: list.reduce((s, p) => s + Number(p.total_deduction ?? p.deduction ?? 0), 0),
      doneCount: list.filter(p => p.status === 'Paid' || p.transfer_status === 'Done').length,
      pendingCount: list.filter(p => p.status !== 'Paid' && p.transfer_status !== 'Done').length,
    };
  }, [filteredPayrolls]);

  const handleSave = (data: any) => {
    createPayroll.mutate(data, {
      onSuccess: () => {
        setIsModalOpen(false);
        toast.success('Payroll berhasil dibuat & disinkronkan ke Finance!');
      },
      onError: (err: any) => toast.error(err?.message || 'Gagal membuat payroll'),
    });
  };

  const handleUpdate = (data: any) => {
    updatePayroll.mutate(data, {
      onSuccess: () => {
        setEditingPayroll(null);
        toast.success('Payroll & jurnal Finance berhasil diperbarui!');
      },
      onError: (err: any) => toast.error(err?.message || 'Gagal memperbarui payroll'),
    });
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;
    deletePayroll.mutate(deleteConfirm.id, {
      onSuccess: () => {
        toast.success('Payroll dipindahkan ke Arsip (Soft Delete) & Finance dibalikkan.');
        setDeleteConfirm(null);
      },
      onError: (err: any) => {
        toast.error(err?.message || 'Gagal menghapus data payroll');
        setDeleteConfirm(null);
      },
    });
  };

  const handleRestore = (id: number) => {
    restorePayroll.mutate(id, {
      onSuccess: () => toast.success('Payroll & relasi Finance berhasil dipulihkan!'),
      onError: (err: any) => toast.error(err?.message || 'Gagal memulihkan payroll'),
    });
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const parsedRows: any[] = [];
      for (const sheetName of wb.SheetNames) {
        const lower = sheetName.toLowerCase();
        if (lower.includes('tamplate') || lower.includes('template') || lower.includes('slip gaji')) {
          continue;
        }
        const ws = wb.Sheets[sheetName];
        parsedRows.push(...parsePayrollSheet(ws, sheetName));
      }

      if (parsedRows.length === 0) {
        toast.error('Tidak ada baris data payroll yang terbaca dari file Excel.');
        return;
      }

      importPayrollsMut.mutate(parsedRows, {
        onSuccess: res => toast.success(`Berhasil import ${res.imported} data payroll & sinkron ke Finance!`),
        onError: (err: any) => toast.error(err?.message || 'Gagal mengimpor file payroll'),
      });
    } catch (err: any) {
      toast.error(err?.message || 'File Excel tidak valid');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExport = async () => {
    try {
      const csv = await exportPayrollsCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `payroll-2026-${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success(t('Payroll data exported successfully!'));
    } catch {
      toast.error(t('Failed to export payroll data.'));
    }
  };

  const renderStatusBadge = (status: string, transferStatus?: string) => {
    const isDone = status === 'Paid' || transferStatus === 'Done';
    if (isDone) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 mr-1" /> Done / Paid
        </span>
      );
    }
    if (status === 'Cancelled') {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30 whitespace-nowrap">
          <XCircle className="w-3 h-3 mr-1" /> Cancelled
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30 whitespace-nowrap">
        <Clock className="w-3 h-3 mr-1" /> Pending
      </span>
    );
  };

  return (
    <div className="flex-1 w-full space-y-6">
      <HRPageHeader
        title="Payroll 2026"
        description="Penggajian prorata, potongan alfa, telat Rp 5.000, kasbon, bonus, sinkron Finance & Soft Delete."
      >
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportExcel}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={importPayrollsMut.isPending}
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" />
            {importPayrollsMut.isPending ? 'Mengimpor...' : 'Import Excel'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExport}
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          <Button
            onClick={() => setIsModalOpen(true)}
            size="sm"
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" /> {t('Generate Payroll')}
          </Button>
        </div>
      </HRPageHeader>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total Data ({viewMode === 'trash' ? 'Arsip' : 'Aktif'})</p>
            <p className="text-2xl font-bold mt-1">{summary.count}</p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Done: {summary.doneCount} • Pending: {summary.pendingCount}
            </p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
            <Users className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total Gaji Bersih</p>
            <p className="text-xl font-bold mt-1 text-emerald-400">{formatCurrency(summary.totalNet)}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <Wallet className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total Potongan (Alfa + Telat + Kasbon)</p>
            <p className="text-xl font-bold mt-1 text-rose-400">{formatCurrency(summary.totalDeduction)}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <TrendingDown className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex flex-col justify-between">
          <p className="text-xs text-muted-foreground">Mode Tampilan &amp; Soft Delete</p>
          <div className="flex items-center gap-1.5 mt-2">
            <button
              type="button"
              onClick={() => setViewMode('active')}
              className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'active'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted'
              }`}
            >
              Aktif
            </button>
            <button
              type="button"
              onClick={() => setViewMode('trash')}
              className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1 transition-colors ${
                viewMode === 'trash'
                  ? 'bg-rose-500 text-white'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted'
              }`}
            >
              <Archive className="h-3.5 w-3.5" /> Arsip
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md min-w-0">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Cari nama, ID karyawan, divisi, periode..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <span className="text-xs text-muted-foreground">Periode:</span>
          <select
            value={periodFilter}
            onChange={e => setPeriodFilter(e.target.value)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium"
          >
            {periods.map(p => (
              <option key={p} value={p}>{p === 'All' ? 'Semua Periode' : p}</option>
            ))}
          </select>
          <div className="flex items-center gap-1.5 bg-muted/30 border border-border rounded-lg px-2 py-1">
            <Input
              type="month"
              value={syncPeriod}
              onChange={e => setSyncPeriod(e.target.value)}
              className="h-7 w-[140px] border-0 bg-transparent px-1 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={generateFromAttendance.isPending}
              onClick={() => {
                generateFromAttendance.mutate(syncPeriod, {
                  onSuccess: (res: any) => {
                    setPeriodFilter(res?.period || syncPeriod);
                    toast.success(
                      `Berhasil generate ${res?.createdCount ?? 0} payroll dari data kehadiran ${res?.period || syncPeriod} (dilewati: ${res?.skippedCount ?? 0})`
                    );
                  },
                  onError: (err: any) => {
                    toast.error(err?.message || 'Gagal generate payroll dari kehadiran');
                  },
                });
              }}
              className="h-7 gap-1.5 text-xs whitespace-nowrap"
            >
              <CalendarCheck className="h-3.5 w-3.5 text-emerald-500" />
              {generateFromAttendance.isPending ? 'Memproses...' : 'Tarik dari Kehadiran'}
            </Button>
          </div>
        </div>
      </div>

      {/* Payroll 2026 Table */}
      <div className="rounded-xl border bg-card text-card-foreground shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-muted-foreground uppercase bg-muted/50 border-b">
              <tr>
                <th className="px-3 py-3 font-medium whitespace-nowrap">ID &amp; Karyawan</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Divisi &amp; Jabatan</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Periode</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Gaji Pokok</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Pot. Alfa &amp; Telat</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Bonus / Kasbon</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Gaji Bersih</th>
                <th className="px-3 py-3 font-medium whitespace-nowrap">Rekening &amp; Status</th>
                <th className="px-3 py-3 font-medium text-right whitespace-nowrap">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-4">
                      <Skeleton className="h-5 w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredPayrolls.map((p: any) => {
                const name = p.employee_name || p.employee?.name || 'Karyawan';
                const absentDed = Number(p.absent_deduction || 0);
                const lateDed = Number(p.late_deduction || 0);
                const bonusVal = Number(p.bonus ?? p.allowance ?? 0);
                const kasbonVal = Number(p.other_deduction || 0);
                return (
                  <tr key={p.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-3 py-2.5 max-w-[190px]">
                      <div className="font-medium text-foreground truncate">{name}</div>
                      <div className="text-[11px] text-muted-foreground font-mono truncate">
                        {[p.employee_code, p.nickname].filter(Boolean).join(' • ') || '-'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[165px]">
                      <div className="text-xs font-medium truncate">{p.division || '-'}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {[p.position, p.employment_status].filter(Boolean).join(' • ') || '-'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="text-xs font-medium">{p.period}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {p.active_days || 22} hari aktif
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="text-xs font-medium">{formatCurrency(p.basic_salary)}</div>
                      <div className="text-[10px] text-muted-foreground">
                        Prorate: {formatCurrency(p.prorate_rate || Math.round((p.basic_salary || 0) / (p.active_days || 22)))}/hr
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="text-xs text-rose-400">
                        -{formatCurrency(absentDed + lateDed)}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        Alfa: {p.absent_days || 0}hr • Telat: {p.late_count || 0}×5k
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div className="text-xs text-emerald-400">+{formatCurrency(bonusVal)}</div>
                      {kasbonVal > 0 && (
                        <div className="text-[10px] text-rose-400">Kasbon: -{formatCurrency(kasbonVal)}</div>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-foreground whitespace-nowrap">
                      {formatCurrency(p.net_pay)}
                    </td>
                    <td className="px-3 py-2.5 max-w-[175px]">
                      <div className="flex flex-col items-start gap-1">
                        {renderStatusBadge(p.status, p.transfer_status)}
                        {p.bank_account && (
                          <span className="text-[10px] text-muted-foreground truncate max-w-[165px]" title={p.bank_account}>
                            {p.bank_account}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-0.5">
                        {p.payment_proof && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-primary"
                            onClick={() => setPreviewProofPayroll(p)}
                            title="Lihat Bukti Transfer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {viewMode === 'active' ? (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setEditingPayroll(p)}
                              title="Update Status / Sync Finance"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-rose-400"
                              onClick={() => setDeleteConfirm(p)}
                              title="Arsipkan (Soft Delete)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-xs gap-1 text-emerald-400 border-emerald-500/30"
                            onClick={() => handleRestore(p.id)}
                            disabled={restorePayroll.isPending}
                          >
                            <RotateCcw className="w-3 h-3" /> Pulihkan
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!isLoading && filteredPayrolls.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-muted-foreground">
                    {viewMode === 'trash'
                      ? 'Arsip soft-delete payroll masih kosong.'
                      : t('No data found')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <PayrollModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
        employees={employees || []}
      />

      <UpdatePayrollModal
        isOpen={!!editingPayroll}
        onClose={() => setEditingPayroll(null)}
        onSave={handleUpdate}
        payroll={editingPayroll}
      />

      <ProofPreviewModal
        isOpen={!!previewProofPayroll}
        onClose={() => setPreviewProofPayroll(null)}
        proofUrl={previewProofPayroll?.payment_proof || null}
        employeeName={previewProofPayroll?.employee_name || previewProofPayroll?.employee?.name}
        period={previewProofPayroll?.period}
      />

      <ConfirmActionModal
        isOpen={!!deleteConfirm}
        onClose={() => setDeleteConfirm(null)}
        onConfirm={confirmDelete}
        title="Arsipkan Payroll (Soft Delete)"
        description={`Payroll "${deleteConfirm?.employee_name || deleteConfirm?.employee?.name || ''}" periode ${deleteConfirm?.period || ''} akan dipindahkan ke Arsip dan relasi Pengeluaran/Jurnal Finance akan dibalikkan. Data lama tetap aman dan bisa dipulihkan kapan saja.`}
        isDestructive
      />
    </div>
  );
}
