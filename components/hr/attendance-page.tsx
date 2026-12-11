'use client';

import { useRef, useState } from 'react';
import { HRPageHeader } from './components';
import { useLanguage } from '@/components/language-provider';
import { LeaveRequests } from './leave-requests';
import { AttendanceSummary } from './attendance-summary';
import { DailyAttendance } from './daily-attendance';
import { SmartAttendanceAdmin } from './smart-attendance-admin';
import { useImportAttendanceSummaries, useImportAttendances } from './queries';
import { parseAttendanceExcelBuffer } from '@/lib/hr/attendance-excel-parser';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import {
  Calendar,
  ClipboardList,
  AlertTriangle,
  FileSpreadsheet,
  Upload,
  Loader2,
  BarChart3,
} from 'lucide-react';

const MONTHS = [
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

export function AttendancePage() {
  const { t } = useLanguage();
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState<string>(String(now.getFullYear()));
  const [selectedMonth, setSelectedMonth] = useState<string>(String(now.getMonth() + 1).padStart(2, '0'));
  const [showAllPeriods, setShowAllPeriods] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'summary' | 'daily' | 'leaves' | 'smart_admin'>('summary');
  const [isImporting, setIsImporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const importSummaryMutation = useImportAttendanceSummaries();
  const importAttendanceMutation = useImportAttendances();

  const activePeriod = showAllPeriods ? 'ALL' : `${selectedYear}-${selectedMonth}`;
  const currentYearNum = now.getFullYear();
  const years = [currentYearNum - 1, currentYearNum, currentYearNum + 1].map(String);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsImporting(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseAttendanceExcelBuffer(buffer, `${selectedYear}-${selectedMonth}`);

      // Sync Month & Year selector to the imported workbook period
      setSelectedYear(String(parsed.year));
      setSelectedMonth(String(parsed.month).padStart(2, '0'));
      setShowAllPeriods(false);

      if (parsed.kind === 'summary_report') {
        if (parsed.summaries.length === 0) {
          toast.error(t('Tidak ada baris data Analisa Kehadiran yang ditemukan di file Excel.'));
          return;
        }
        const res = await importSummaryMutation.mutateAsync(parsed.summaries);
        setActiveTab('summary');
        toast.success(
          `Berhasil import ${res?.count ?? parsed.summaries.length} Analisa Kehadiran (Periode ${parsed.period})`
        );
      } else {
        if (parsed.dailyRecords.length === 0) {
          toast.error(t('Tidak ada baris kehadiran yang ditemukan di file Excel.'));
          return;
        }
        const res = await importAttendanceMutation.mutateAsync(parsed.dailyRecords);
        setActiveTab('daily');
        const label =
          parsed.kind === 'abnormal_report'
            ? 'Kehadiran Tidak Normal'
            : 'Catatan Kehadiran Karyawan';
        toast.success(
          `Berhasil import ${res?.count ?? parsed.dailyRecords.length} data ${label} (Periode ${parsed.period})`
        );
      }
    } catch (err: any) {
      toast.error(err?.message || t('Gagal membaca atau mengimport file Excel kehadiran'));
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="p-4 sm:p-6 md:p-8 flex-1 overflow-y-auto w-full min-w-0 max-w-full">
      <div className="w-full space-y-6 min-w-0 max-w-full">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <HRPageHeader
            title={t('Kehadiran, Fingerprint & Cuti')}
            description={t('Import laporan fingerprint (Analisa, Tidak Normal, Catatan Harian) terpisah per Bulan & Tahun dan terhubung langsung ke Payroll.')}
          />

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xls,.xlsx"
              className="hidden"
              onChange={handleFileChange}
            />
            <Button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold gap-2 shadow-sm"
            >
              {isImporting ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Upload className="size-4" />
              )}
              <span>{isImporting ? t('Mengimport...') : t('Import Excel Fingerprint')}</span>
            </Button>
          </div>
        </div>

        {/* Period Separator Bar (Bulan & Tahun) + Tabs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-card/60 border border-border/80 rounded-2xl p-3.5">
          {/* Tabs */}
          <div className="flex flex-wrap items-center gap-1.5 bg-muted/40 p-1 rounded-xl border border-border/60">
            <button
              type="button"
              onClick={() => setActiveTab('summary')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'summary'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart3 className="size-3.5" />
              <span>{t('Analisa Kehadiran')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'daily'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <AlertTriangle className="size-3.5" />
              <span>{t('Catatan & Tidak Normal')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaves')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'leaves'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ClipboardList className="size-3.5" />
              <span>{t('Pengajuan Cuti & Izin')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('smart_admin')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === 'smart_admin'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart3 className="size-3.5" />
              <span>{t('Smart Attendance Admin')}</span>
            </button>
          </div>

          {/* Month & Year Picker */}
          {activeTab !== 'leaves' && activeTab !== 'smart_admin' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-muted-foreground mr-1">
                <Calendar className="size-3.5" />
                <span>{t('Periode')}:</span>
              </div>
              <select
                value={selectedMonth}
                disabled={showAllPeriods}
                onChange={e => setSelectedMonth(e.target.value)}
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium disabled:opacity-50"
              >
                {MONTHS.map(m => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                value={selectedYear}
                disabled={showAllPeriods}
                onChange={e => setSelectedYear(e.target.value)}
                className="h-9 rounded-xl border border-border bg-background px-3 text-xs font-medium disabled:opacity-50"
              >
                {years.map(y => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowAllPeriods(v => !v)}
                className={`h-9 px-3 rounded-xl border text-xs font-medium transition-colors ${
                  showAllPeriods
                    ? 'bg-primary/15 border-primary/40 text-primary'
                    : 'bg-background border-border text-muted-foreground hover:text-foreground'
                }`}
              >
                {showAllPeriods ? t('Semua Periode') : t('Filter Bulan Ini')}
              </button>
            </div>
          )}
        </div>

        {/* Supported Format Info Banner */}
        {activeTab !== 'leaves' && activeTab !== 'smart_admin' && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground bg-muted/20 border border-border/50 rounded-xl px-4 py-2.5">
            <FileSpreadsheet className="size-4 text-emerald-500 shrink-0" />
            <span>
              Mendukung auto-detect 3 format Excel Fingerprint:{' '}
              <strong className="text-foreground">Laporan & Analisa Kehadiran</strong>,{' '}
              <strong className="text-foreground">Kehadiran Tidak Normal</strong>, dan{' '}
              <strong className="text-foreground">Catatan Kehadiran Karyawan</strong> (.xls / .xlsx).
            </span>
          </div>
        )}

        <div className="focus-visible:outline-none focus-visible:ring-0 min-w-0 max-w-full">
          {activeTab === 'summary' && <AttendanceSummary period={activePeriod} />}
          {activeTab === 'daily' && <DailyAttendance period={activePeriod} />}
          {activeTab === 'leaves' && <LeaveRequests />}
          {activeTab === 'smart_admin' && <SmartAttendanceAdmin />}
        </div>
      </div>
    </div>
  );
}
