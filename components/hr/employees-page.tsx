'use client';

import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  useEmployees,
  useCreateEmployee,
  useUpdateEmployee,
  useDeleteEmployee,
  useImportEmployees,
} from './queries';
import { Employee } from './types';
import { HRPageHeader, EmployeeStatusBadge } from './components';
import { EmployeeModal, ConfirmActionModal } from './components/modals';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Plus,
  Search,
  Edit,
  Trash2,
  Eye,
  Upload,
  Download,
  Users,
  UserCheck,
  UserMinus,
  UserX,
  Building2,
  Phone,
  Mail,
  CreditCard,
  IdCard,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { formatRupiah } from '@/lib/currency';
import { toast } from 'sonner';

const STATUS_TABS = ['All', 'Active', 'Resign', 'Cut'] as const;

function excelSerialToIso(val: unknown): string {
  if (val === null || val === undefined || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 80000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
  }
  const str = String(val).trim();
  if (!str) return '';
  // Try DD/MM/YYYY
  const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d.toISOString().split('T')[0];
  return '';
}

function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseExcelRowToEmployee(raw: Record<string, unknown>) {
  const byNorm: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    byNorm[normalizeHeader(k)] = v;
  }
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const val = byNorm[normalizeHeader(k)];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
    return '';
  };

  const thpRaw = byNorm[normalizeHeader('THP')];
  const thp =
    typeof thpRaw === 'number'
      ? thpRaw
      : Number(String(thpRaw ?? '0').replace(/[^\d.-]/g, '')) || 0;

  return {
    source_timestamp: pick('Timestamp'),
    nickname: pick('Nama Panggilan'),
    thp,
    status: pick('Status') || 'Active',
    email: pick('Email Address'),
    full_name_ktp: pick('Nama Lengkap (sesuai KTP)'),
    employee_code: pick('ID Karyawan'),
    join_date: excelSerialToIso(byNorm[normalizeHeader('Tanggal Bergabung')]),
    end_date: excelSerialToIso(byNorm[normalizeHeader('Tanggal Akhir Kerja')]),
    employment_status: pick('Status Karyawan'),
    department: pick('Departemen') || 'General',
    position: pick('Jabatan'),
    rank_level: pick('Pangkat / Level'),
    work_schedule: pick('Jadwal Kerja'),
    name: pick('Nama Lengkap', 'Nama Lengkap (sesuai KTP)', 'Nama Panggilan') || 'Unnamed',
    login_email: pick('Email Domain Login (haimotion.com)'),
    company_gmail: pick('Email Perusahaan (Gmail.com)'),
    role: pick('User Role') || 'Employee',
    gender: pick('Jenis Kelamin'),
    nationality: pick('Warga Negara') || 'WNI',
    nik: pick('Nomor Identitas (NIK KTP)'),
    birth_place: pick('Tempat Lahir'),
    birth_date: excelSerialToIso(byNorm[normalizeHeader('Tanggal Lahir')]),
    marital_status: pick('Status Perkawinan'),
    religion: pick('Agama'),
    education: pick('Pendidikan Terakhir'),
    phone: pick('Nomor Telepon (aktif WhatsApp)'),
    personal_email: pick('Email Pribadi'),
    address: pick('Alamat Domisili Lengkap'),
    emergency_phone: pick('Nomor Darurat (aktif WhatsApp)'),
    bank_account: pick('Nomor Rekening / e-Wallet'),
  };
}

export function EmployeesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'name' | 'department' | 'position' | 'status' | 'employeeCode' | 'thp'>('name');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const { data: allEmployees = [], isLoading } = useEmployees();
  const createMutation = useCreateEmployee();
  const updateMutation = useUpdateEmployee();
  const deleteMutation = useDeleteEmployee();
  const importMutation = useImportEmployees();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [viewingEmployee, setViewingEmployee] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const counts = useMemo(() => {
    const list = allEmployees as Employee[];
    return {
      total: list.length,
      active: list.filter(e => e.status === 'Active').length,
      resign: list.filter(e => e.status === 'Resign').length,
      cut: list.filter(e => e.status === 'Cut').length,
    };
  }, [allEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = (allEmployees as Employee[]).filter(emp => {
      if (statusFilter !== 'All' && emp.status !== statusFilter) return false;
      if (!q) return true;
      return [
        emp.name,
        emp.fullNameKtp,
        emp.nickname,
        emp.employeeCode,
        emp.department,
        emp.position,
        emp.email,
        emp.loginEmail,
        emp.phone,
        emp.nik,
      ]
        .filter(Boolean)
        .some(val => String(val).toLowerCase().includes(q));
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'thp') {
        const diff = (Number(a.thp) || 0) - (Number(b.thp) || 0);
        return sortDir === 'asc' ? diff : -diff;
      }
      const valA = String(a[sortBy] || '').toLowerCase();
      const valB = String(b[sortBy] || '').toLowerCase();
      const cmp = valA.localeCompare(valB, 'id');
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [allEmployees, searchTerm, statusFilter, sortBy, sortDir]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) {
      setSortDir(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const renderSortIcon = (col: typeof sortBy) => {
    if (sortBy !== col) return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    return sortDir === 'asc' ? <ArrowUp className="h-3 w-3 text-primary" /> : <ArrowDown className="h-3 w-3 text-primary" />;
  };

  const handleOpenAdd = () => {
    setEditingEmployee(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (employee: Employee) => {
    setEditingEmployee(employee);
    setIsModalOpen(true);
  };

  const handleSave = (data: any) => {
    if (editingEmployee) {
      updateMutation.mutate(
        { id: Number(editingEmployee.id), data },
        {
          onSuccess: () => {
            toast.success('Data karyawan berhasil diperbarui');
            setIsModalOpen(false);
          },
          onError: (err: any) => toast.error(err?.message || 'Gagal memperbarui karyawan'),
        }
      );
    } else {
      createMutation.mutate(data, {
        onSuccess: () => {
          toast.success('Karyawan baru berhasil ditambahkan');
          setIsModalOpen(false);
        },
        onError: (err: any) => toast.error(err?.message || 'Gagal menambahkan karyawan'),
      });
    }
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    deleteMutation.mutate(Number(deleteTarget.id), {
      onSuccess: () => {
        toast.success(`Karyawan ${deleteTarget.name} dihapus`);
        if (viewingEmployee?.id === deleteTarget.id) setViewingEmployee(null);
        setDeleteTarget(null);
      },
      onError: (err: any) => toast.error(err?.message || 'Gagal menghapus karyawan'),
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheetName =
        wb.SheetNames.find(n => n.toLowerCase().includes('karyawan')) || wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
      const parsed = rawRows
        .map(parseExcelRowToEmployee)
        .filter(r => r.name && r.name !== 'Unnamed');

      if (parsed.length === 0) {
        toast.error('Tidak ada baris data karyawan yang valid di file Excel');
        return;
      }

      importMutation.mutate(parsed, {
        onSuccess: res => {
          toast.success(
            `Import selesai: ${res.imported} baru, ${res.updated} diperbarui (total ${res.total})`
          );
        },
        onError: (err: any) => toast.error(err?.message || 'Gagal mengimpor file Excel'),
      });
    } catch (err: any) {
      toast.error(err?.message || 'File Excel tidak valid');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleExportExcel = () => {
    const rows = (filteredEmployees as Employee[]).map((emp, idx) => ({
      'No.': idx + 1,
      Timestamp: emp.sourceTimestamp || '',
      'Nama Panggilan': emp.nickname || '',
      THP: emp.thp ?? emp.salary ?? 0,
      Status: emp.status || '',
      'Email Address': emp.email || '',
      'Nama Lengkap (sesuai KTP)': emp.fullNameKtp || '',
      'ID Karyawan': emp.employeeCode || '',
      'Tanggal Bergabung': emp.joinDate || '',
      'Tanggal Akhir Kerja': emp.endDate || '',
      'Status Karyawan': emp.employmentStatus || '',
      Departemen: emp.department || '',
      Jabatan: emp.position || '',
      'Pangkat / Level': emp.rankLevel || '',
      'Jadwal Kerja': emp.workSchedule || '',
      'Nama Lengkap': emp.name || '',
      'Email Domain Login (haimotion.com)': emp.loginEmail || '',
      'Email Perusahaan (Gmail.com)': emp.companyGmail || '',
      'User Role': emp.role || '',
      'Jenis Kelamin': emp.gender || '',
      'Warga Negara': emp.nationality || '',
      'Nomor Identitas (NIK KTP)': emp.nik || '',
      'Tempat Lahir': emp.birthPlace || '',
      'Tanggal Lahir': emp.birthDate || '',
      'Status Perkawinan': emp.maritalStatus || '',
      Agama: emp.religion || '',
      'Pendidikan Terakhir': emp.education || '',
      'Nomor Telepon (aktif WhatsApp)': emp.phone || '',
      'Email Pribadi': emp.personalEmail || '',
      'Alamat Domisili Lengkap': emp.address || '',
      'Nomor Darurat (aktif WhatsApp)': emp.emergencyPhone || '',
      'Nomor Rekening / e-Wallet': emp.bankAccount || '',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'NEW Data Karyawan');
    XLSX.writeFile(wb, `NEW_Data_Karyawan_${new Date().toISOString().split('T')[0]}.xlsx`);
    toast.success(`Berhasil export ${rows.length} data karyawan`);
  };

  return (
    <div className="space-y-6">
      <HRPageHeader
        title="Data Karyawan"
        description="Direktori lengkap karyawan PT Hai Motion Kreatif (32 kolom standar NEW Data Karyawan)."
      >
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleImportFile}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={importMutation.isPending}
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4" />
            {importMutation.isPending ? 'Mengimpor...' : 'Import Excel'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            disabled={filteredEmployees.length === 0}
            className="gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </Button>
          <Button onClick={handleOpenAdd} size="sm" className="gap-1.5 whitespace-nowrap shrink-0">
            <Plus className="h-4 w-4" />
            Add Employee
          </Button>
        </div>
      </HRPageHeader>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Total Karyawan</p>
            <p className="text-2xl font-bold mt-1">{counts.total}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
            <Users className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Active</p>
            <p className="text-2xl font-bold mt-1 text-emerald-400">{counts.active}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
            <UserCheck className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Resign</p>
            <p className="text-2xl font-bold mt-1 text-rose-400">{counts.resign}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center">
            <UserMinus className="h-4 w-4" />
          </div>
        </div>
        <div className="rounded-xl border bg-card p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-muted-foreground">Cut</p>
            <p className="text-2xl font-bold mt-1 text-amber-400">{counts.cut}</p>
          </div>
          <div className="h-9 w-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
            <UserX className="h-4 w-4" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md min-w-0">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Cari nama, ID karyawan, NIK, departemen, jabatan..."
            className="pl-9"
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-1.5 flex-wrap shrink-0">
          <select
            value={`${sortBy}:${sortDir}`}
            onChange={e => {
              const [col, dir] = e.target.value.split(':') as [typeof sortBy, 'asc' | 'desc'];
              setSortBy(col);
              setSortDir(dir);
            }}
            className="h-8 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="name:asc">Sort: Nama (A-Z)</option>
            <option value="name:desc">Sort: Nama (Z-A)</option>
            <option value="department:asc">Sort: Divisi (A-Z)</option>
            <option value="position:asc">Sort: Jabatan (A-Z)</option>
            <option value="status:asc">Sort: Status (A-Z)</option>
            <option value="employeeCode:asc">Sort: ID Karyawan (A-Z)</option>
            <option value="thp:desc">Sort: THP Tertinggi</option>
            <option value="thp:asc">Sort: THP Terendah</option>
          </select>
          {STATUS_TABS.map(tab => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                statusFilter === tab
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab}
              {tab === 'All' && ` (${counts.total})`}
              {tab === 'Active' && ` (${counts.active})`}
              {tab === 'Resign' && ` (${counts.resign})`}
              {tab === 'Cut' && ` (${counts.cut})`}
            </button>
          ))}
        </div>
      </div>

      {/* Employee Table */}
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap px-3 text-xs cursor-pointer select-none" onClick={() => toggleSort('employeeCode')}>
                  <span className="inline-flex items-center gap-1">ID {renderSortIcon('employeeCode')}</span>
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs cursor-pointer select-none" onClick={() => toggleSort('name')}>
                  <span className="inline-flex items-center gap-1">Nama & Panggilan {renderSortIcon('name')}</span>
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs cursor-pointer select-none" onClick={() => toggleSort('department')}>
                  <span className="inline-flex items-center gap-1">Divisi & Jabatan {renderSortIcon('department')}</span>
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs cursor-pointer select-none" onClick={() => toggleSort('status')}>
                  <span className="inline-flex items-center gap-1">Status {renderSortIcon('status')}</span>
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs cursor-pointer select-none" onClick={() => toggleSort('thp')}>
                  <span className="inline-flex items-center gap-1">THP {renderSortIcon('thp')}</span>
                </TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs">Kontak</TableHead>
                <TableHead className="whitespace-nowrap px-3 text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Memuat data karyawan...
                  </TableCell>
                </TableRow>
              ) : filteredEmployees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Tidak ada karyawan yang sesuai filter.
                  </TableCell>
                </TableRow>
              ) : (
                filteredEmployees.map((emp: Employee) => (
                  <TableRow
                    key={emp.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setViewingEmployee(emp)}
                  >
                    <TableCell className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                      {emp.employeeCode || '-'}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 max-w-[210px]">
                      <div className="font-medium text-sm text-foreground truncate">{emp.name}</div>
                      <div className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                        {emp.nickname && (
                          <span className="text-primary/90 font-medium shrink-0">{emp.nickname}</span>
                        )}
                        {emp.nickname && emp.loginEmail && <span>•</span>}
                        {emp.loginEmail && <span className="truncate">{emp.loginEmail}</span>}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 max-w-[180px]">
                      <div className="text-xs font-medium truncate">{emp.department || '-'}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {[emp.position, emp.rankLevel, emp.workSchedule].filter(Boolean).join(' • ') || '-'}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-0.5">
                        <EmployeeStatusBadge status={emp.status} />
                        {emp.employmentStatus && (
                          <span className="text-[10px] text-muted-foreground max-w-[120px] truncate">
                            {emp.employmentStatus}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="px-3 py-2.5 text-xs font-medium whitespace-nowrap">
                      {formatRupiah(emp.thp ?? emp.salary ?? 0)}
                    </TableCell>
                    <TableCell className="px-3 py-2.5 max-w-[165px]">
                      <div className="text-xs truncate">{emp.phone || '-'}</div>
                      <div className="text-[11px] text-muted-foreground truncate">
                        {emp.email || emp.personalEmail || '-'}
                      </div>
                    </TableCell>
                    <TableCell
                      className="px-2 py-2.5 text-right whitespace-nowrap"
                      onClick={e => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-0.5">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Lihat Detail"
                          onClick={() => setViewingEmployee(emp)}
                        >
                          <Eye className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Edit"
                          onClick={() => handleOpenEdit(emp)}
                        >
                          <Edit className="h-3.5 w-3.5 text-muted-foreground" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          title="Hapus"
                          onClick={() => setDeleteTarget(emp)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-rose-400" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <EmployeeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSave={handleSave}
        employee={editingEmployee}
      />

      {/* Delete Confirmation */}
      <ConfirmActionModal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Hapus Data Karyawan"
        description={`Yakin ingin menghapus data karyawan "${deleteTarget?.name || ''}"? Tindakan ini tidak dapat dibatalkan.`}
      />

      {/* Employee 32-Field Detail Sheet */}
      <Sheet open={!!viewingEmployee} onOpenChange={open => !open && setViewingEmployee(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          {viewingEmployee && (
            <div className="space-y-6 pb-8">
              <SheetHeader>
                <div className="flex items-start justify-between gap-3 pr-6">
                  <div>
                    <SheetTitle className="text-xl">{viewingEmployee.name}</SheetTitle>
                    <SheetDescription className="mt-1">
                      {[viewingEmployee.employeeCode, viewingEmployee.nickname, viewingEmployee.position]
                        .filter(Boolean)
                        .join(' • ')}
                    </SheetDescription>
                  </div>
                  <EmployeeStatusBadge status={viewingEmployee.status} />
                </div>
                <div className="flex gap-2 pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const target = viewingEmployee;
                      setViewingEmployee(null);
                      handleOpenEdit(target);
                    }}
                    className="gap-1.5"
                  >
                    <Edit className="h-3.5 w-3.5" />
                    Edit Data
                  </Button>
                </div>
              </SheetHeader>

              <DetailSection icon={<Building2 className="h-4 w-4" />} title="Kepegawaian">
                <DetailItem label="ID Karyawan" value={viewingEmployee.employeeCode} />
                <DetailItem label="Nama Panggilan" value={viewingEmployee.nickname} />
                <DetailItem label="Nama Lengkap" value={viewingEmployee.name} />
                <DetailItem label="Nama Sesuai KTP" value={viewingEmployee.fullNameKtp} />
                <DetailItem label="Departemen" value={viewingEmployee.department} />
                <DetailItem label="Jabatan" value={viewingEmployee.position} />
                <DetailItem label="Pangkat / Level" value={viewingEmployee.rankLevel} />
                <DetailItem label="Jadwal Kerja" value={viewingEmployee.workSchedule} />
                <DetailItem label="Status Karyawan" value={viewingEmployee.employmentStatus} />
                <DetailItem label="Tanggal Bergabung" value={viewingEmployee.joinDate} />
                <DetailItem label="Tanggal Akhir Kerja" value={viewingEmployee.endDate} />
              </DetailSection>

              <DetailSection icon={<Mail className="h-4 w-4" />} title="Akun & THP">
                <DetailItem
                  label="THP (Take Home Pay)"
                  value={formatRupiah(viewingEmployee.thp ?? viewingEmployee.salary ?? 0)}
                />
                <DetailItem label="User Role" value={viewingEmployee.role} />
                <DetailItem label="Email Address" value={viewingEmployee.email} />
                <DetailItem label="Email Domain Login" value={viewingEmployee.loginEmail} />
                <DetailItem label="Email Perusahaan (Gmail)" value={viewingEmployee.companyGmail} />
              </DetailSection>

              <DetailSection icon={<IdCard className="h-4 w-4" />} title="Data Pribadi">
                <DetailItem label="NIK KTP" value={viewingEmployee.nik} />
                <DetailItem label="Jenis Kelamin" value={viewingEmployee.gender} />
                <DetailItem label="Warga Negara" value={viewingEmployee.nationality} />
                <DetailItem label="Tempat Lahir" value={viewingEmployee.birthPlace} />
                <DetailItem label="Tanggal Lahir" value={viewingEmployee.birthDate} />
                <DetailItem label="Status Perkawinan" value={viewingEmployee.maritalStatus} />
                <DetailItem label="Agama" value={viewingEmployee.religion} />
                <DetailItem label="Pendidikan Terakhir" value={viewingEmployee.education} />
              </DetailSection>

              <DetailSection icon={<Phone className="h-4 w-4" />} title="Kontak & Rekening">
                <DetailItem label="Nomor Telepon (WA)" value={viewingEmployee.phone} />
                <DetailItem label="Nomor Darurat (WA)" value={viewingEmployee.emergencyPhone} />
                <DetailItem label="Email Pribadi" value={viewingEmployee.personalEmail} />
                <DetailItem label="Rekening / e-Wallet" value={viewingEmployee.bankAccount} />
                <DetailItem label="Alamat Domisili" value={viewingEmployee.address} fullWidth />
              </DetailSection>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function DetailSection({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground border-b border-border/60 pb-2">
        <span className="text-primary">{icon}</span>
        {title}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{children}</div>
    </div>
  );
}

function DetailItem({
  label,
  value,
  fullWidth = false,
}: {
  label: string;
  value?: string | number | null;
  fullWidth?: boolean;
}) {
  return (
    <div className={fullWidth ? 'sm:col-span-2' : ''}>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground break-words mt-0.5">
        {value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '-'}
      </p>
    </div>
  );
}
