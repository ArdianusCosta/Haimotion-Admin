import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/components/language-provider';
import { Upload, FileText, CheckCircle, ExternalLink, Eye, Loader2, X, Trash2, CreditCard, Wallet, Calendar, ArrowUpRight, CheckCircle2, AlertCircle, RefreshCw, Download, Clock, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { getAttendanceForPayroll } from '@/app/actions/hr';


const EMPTY_EMPLOYEE_FORM = {
  employeeCode: '',
  nickname: '',
  fullNameKtp: '',
  name: '',
  thp: 0,
  status: 'Active',
  employmentStatus: 'Tetap Permanen (PKWTT)',
  department: 'Creative Division',
  position: '',
  rankLevel: 'Staff',
  workSchedule: 'WFO',
  joinDate: new Date().toISOString().split('T')[0],
  endDate: '',
  email: '',
  loginEmail: '',
  companyGmail: '',
  personalEmail: '',
  role: 'Employee',
  gender: 'Laki-laki',
  nationality: 'WNI',
  nik: '',
  birthPlace: '',
  birthDate: '',
  maritalStatus: 'Belum Menikah',
  religion: 'Islam',
  education: 'S1',
  phone: '',
  emergencyPhone: '',
  address: '',
  bankAccount: '',
};

const SELECT_CLS =
  'flex h-9 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

export function EmployeeModal({
  isOpen,
  onClose,
  onSave,
  employee,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  employee?: any | null;
}) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'kepegawaian' | 'akun' | 'pribadi' | 'kontak'>('kepegawaian');
  const [formData, setFormData] = useState<any>({ ...EMPTY_EMPLOYEE_FORM });

  useEffect(() => {
    setActiveTab('kepegawaian');
    if (employee) {
      setFormData({
        ...EMPTY_EMPLOYEE_FORM,
        ...employee,
        thp: employee.thp ?? employee.salary ?? 0,
      });
    } else {
      setFormData({
        ...EMPTY_EMPLOYEE_FORM,
        joinDate: new Date().toISOString().split('T')[0],
      });
    }
  }, [employee, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name && !formData.fullNameKtp) {
      toast.error('Nama lengkap wajib diisi');
      return;
    }
    onSave({
      ...formData,
      name: formData.name || formData.fullNameKtp,
      salary: Number(formData.thp || 0),
    });
  };

  const tabs: { id: 'kepegawaian' | 'akun' | 'pribadi' | 'kontak'; label: string }[] = [
    { id: 'kepegawaian', label: 'Kepegawaian' },
    { id: 'akun', label: 'Akun & THP' },
    { id: 'pribadi', label: 'Data Pribadi' },
    { id: 'kontak', label: 'Kontak & Rekening' },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[680px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{employee ? t('Edit Employee') : t('Add New Employee')}</DialogTitle>
          <DialogDescription>
            {employee ? 'Perbarui data lengkap karyawan sesuai standar NEW Data Karyawan.' : 'Lengkapi data karyawan baru sesuai format NEW Data Karyawan.'}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-1.5 border-b border-border pb-2.5">
          {tabs.map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 pt-1">
          {activeTab === 'kepegawaian' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">ID Karyawan</label>
                <Input
                  placeholder="Contoh: HMBDCO0001"
                  value={formData.employeeCode}
                  onChange={e => setFormData({ ...formData, employeeCode: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Nama Panggilan</label>
                <Input
                  placeholder="Contoh: Gabe"
                  value={formData.nickname}
                  onChange={e => setFormData({ ...formData, nickname: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Nama Lengkap *</label>
                <Input
                  required
                  placeholder="Nama lengkap karyawan"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Nama Lengkap (sesuai KTP)</label>
                <Input
                  placeholder="Nama sesuai KTP"
                  value={formData.fullNameKtp}
                  onChange={e => setFormData({ ...formData, fullNameKtp: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Status</label>
                <select
                  className={SELECT_CLS}
                  value={formData.status}
                  onChange={e => setFormData({ ...formData, status: e.target.value })}
                >
                  <option value="Active">Active</option>
                  <option value="Resign">Resign</option>
                  <option value="Cut">Cut</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Status Karyawan</label>
                <select
                  className={SELECT_CLS}
                  value={formData.employmentStatus}
                  onChange={e => setFormData({ ...formData, employmentStatus: e.target.value })}
                >
                  <option value="Tetap Permanen (PKWTT)">Tetap Permanen (PKWTT)</option>
                  <option value="Kontrak (PKWT)">Kontrak (PKWT)</option>
                  <option value="Probation">Probation</option>
                  <option value="Internship / PKL">Internship / PKL</option>
                  <option value="Freelance">Freelance</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Departemen</label>
                <Input
                  placeholder="BOD / Creative Division / IT Division"
                  value={formData.department}
                  onChange={e => setFormData({ ...formData, department: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Jabatan</label>
                <Input
                  placeholder="CEO / Web Developer / Graphic Design"
                  value={formData.position}
                  onChange={e => setFormData({ ...formData, position: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Pangkat / Level</label>
                <select
                  className={SELECT_CLS}
                  value={formData.rankLevel}
                  onChange={e => setFormData({ ...formData, rankLevel: e.target.value })}
                >
                  <option value="Founder">Founder</option>
                  <option value="Owner">Owner</option>
                  <option value="Co-Owner">Co-Owner</option>
                  <option value="C-Level">C-Level</option>
                  <option value="Manager">Manager</option>
                  <option value="Lead">Lead</option>
                  <option value="Staff">Staff</option>
                  <option value="Intern">Intern</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Jadwal Kerja</label>
                <select
                  className={SELECT_CLS}
                  value={formData.workSchedule}
                  onChange={e => setFormData({ ...formData, workSchedule: e.target.value })}
                >
                  <option value="WFO">WFO</option>
                  <option value="WFH">WFH</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Tanggal Bergabung</label>
                <Input
                  type="date"
                  value={formData.joinDate || ''}
                  onChange={e => setFormData({ ...formData, joinDate: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Tanggal Akhir Kerja</label>
                <Input
                  type="date"
                  value={formData.endDate || ''}
                  onChange={e => setFormData({ ...formData, endDate: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeTab === 'akun' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">THP (Take Home Pay - IDR)</label>
                <Input
                  type="number"
                  min={0}
                  value={formData.thp ?? 0}
                  onChange={e => setFormData({ ...formData, thp: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">User Role</label>
                <select
                  className={SELECT_CLS}
                  value={formData.role}
                  onChange={e => setFormData({ ...formData, role: e.target.value })}
                >
                  <option value="Admin">Admin</option>
                  <option value="HR">HR</option>
                  <option value="Finance">Finance</option>
                  <option value="Project Manager">Project Manager</option>
                  <option value="Employee">Employee</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Email Address (Utama)</label>
                <Input
                  type="email"
                  placeholder="email@domain.com"
                  value={formData.email}
                  onChange={e => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Email Domain Login (haimotion.com)</label>
                <Input
                  type="email"
                  placeholder="nama@haimotion.com"
                  value={formData.loginEmail}
                  onChange={e => setFormData({ ...formData, loginEmail: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Email Perusahaan (Gmail.com)</label>
                <Input
                  type="email"
                  placeholder="nama.haimotion@gmail.com"
                  value={formData.companyGmail}
                  onChange={e => setFormData({ ...formData, companyGmail: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeTab === 'pribadi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Nomor Identitas (NIK KTP)</label>
                <Input
                  placeholder="16 digit NIK"
                  value={formData.nik}
                  onChange={e => setFormData({ ...formData, nik: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Jenis Kelamin</label>
                <select
                  className={SELECT_CLS}
                  value={formData.gender}
                  onChange={e => setFormData({ ...formData, gender: e.target.value })}
                >
                  <option value="Laki-laki">Laki-laki</option>
                  <option value="Perempuan">Perempuan</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Warga Negara</label>
                <Input
                  value={formData.nationality}
                  onChange={e => setFormData({ ...formData, nationality: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Tempat Lahir</label>
                <Input
                  value={formData.birthPlace}
                  onChange={e => setFormData({ ...formData, birthPlace: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Tanggal Lahir</label>
                <Input
                  type="date"
                  value={formData.birthDate || ''}
                  onChange={e => setFormData({ ...formData, birthDate: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Status Perkawinan</label>
                <select
                  className={SELECT_CLS}
                  value={formData.maritalStatus}
                  onChange={e => setFormData({ ...formData, maritalStatus: e.target.value })}
                >
                  <option value="Belum Menikah">Belum Menikah</option>
                  <option value="Sudah Menikah">Sudah Menikah</option>
                  <option value="Cerai">Cerai</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Agama</label>
                <select
                  className={SELECT_CLS}
                  value={formData.religion}
                  onChange={e => setFormData({ ...formData, religion: e.target.value })}
                >
                  <option value="Islam">Islam</option>
                  <option value="Kristen">Kristen</option>
                  <option value="Katolik">Katolik</option>
                  <option value="Hindu">Hindu</option>
                  <option value="Buddha">Buddha</option>
                  <option value="Konghucu">Konghucu</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Pendidikan Terakhir</label>
                <Input
                  placeholder="SMA/SMK / D3 / S1 / S2"
                  value={formData.education}
                  onChange={e => setFormData({ ...formData, education: e.target.value })}
                />
              </div>
            </div>
          )}

          {activeTab === 'kontak' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Nomor Telepon (aktif WhatsApp)</label>
                <Input
                  placeholder="08..."
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5">
                <label className="text-xs font-medium">Nomor Darurat (aktif WhatsApp)</label>
                <Input
                  placeholder="08..."
                  value={formData.emergencyPhone}
                  onChange={e => setFormData({ ...formData, emergencyPhone: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Email Pribadi</label>
                <Input
                  type="email"
                  placeholder="pribadi@gmail.com"
                  value={formData.personalEmail}
                  onChange={e => setFormData({ ...formData, personalEmail: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Nomor Rekening / e-Wallet</label>
                <Input
                  placeholder="Contoh: BCA : 6041273396"
                  value={formData.bankAccount}
                  onChange={e => setFormData({ ...formData, bankAccount: e.target.value })}
                />
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <label className="text-xs font-medium">Alamat Domisili Lengkap</label>
                <textarea
                  rows={3}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  placeholder="Alamat lengkap sesuai domisili saat ini"
                  value={formData.address}
                  onChange={e => setFormData({ ...formData, address: e.target.value })}
                />
              </div>
            </div>
          )}

          <DialogFooter className="pt-2 border-t border-border">
            <Button type="button" variant="outline" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button type="submit">
              {employee ? t('Save changes') : 'Simpan Karyawan'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ConfirmActionModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  isDestructive = true
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  isDestructive?: boolean;
}) {
  const { t } = useLanguage();
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter className="mt-4 flex sm:justify-between">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button 
            type="button" 
            variant={isDestructive ? "destructive" : "default"}
            onClick={() => { onConfirm(); onClose(); }} 
          >
            {t('Confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PayrollModal({ 
  isOpen, 
  onClose, 
  onSave, 
  employees 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onSave: (data: any) => void;
  employees: any[];
}) {
  const { t } = useLanguage();
  const todayMonth = new Date().toISOString().slice(0, 7);
  const [formData, setFormData] = useState<any>({
    hrEmployeeId: '',
    employeeId: '',
    employeeCode: '',
    nickname: '',
    employeeName: '',
    employmentStatus: '',
    division: '',
    position: '',
    birthDate: '',
    joinDate: '',
    endDate: '',
    payrollStartDate: `${todayMonth}-01`,
    payrollEndDate: '',
    period: todayMonth,
    activeDays: 22,
    basicSalary: 0,
    absentDays: 0,
    absentDates: '',
    lateCount: 0,
    lateDates: '',
    otherDeduction: 0,
    bonus: 0,
    bankAccount: '',
    transferStatus: 'Pending',
    notes: '',
  });

  const [attendanceSyncStatus, setAttendanceSyncStatus] = useState<'idle' | 'loading' | 'found' | 'not_found'>('idle');

  const syncAttendance = async (hrId: any, userId: any, empName: string, periodStr: string) => {
    if (!periodStr || (!hrId && !empName)) return;
    setAttendanceSyncStatus('loading');
    try {
      const res: any = await getAttendanceForPayroll({
        hrEmployeeId: hrId ? Number(hrId) : undefined,
        employeeId: userId ? Number(userId) : undefined,
        employeeName: empName,
        period: periodStr,
      });
      if (res?.found) {
        setFormData((prev: any) => ({
          ...prev,
          activeDays: res.activeDays ?? prev.activeDays,
          absentDays: res.absentDays ?? 0,
          absentDates: res.absentDates ?? '',
          lateCount: res.lateCount ?? 0,
          lateDates: res.lateDates ?? '',
        }));
        setAttendanceSyncStatus('found');
      } else {
        setAttendanceSyncStatus('not_found');
      }
    } catch {
      setAttendanceSyncStatus('not_found');
    }
  };

  useEffect(() => {
    if (isOpen) {
      const m = new Date().toISOString().slice(0, 7);
      const [yy, mm] = m.split('-').map(Number);
      const lastDay = new Date(yy, mm, 0).toISOString().slice(0, 10);
      setAttendanceSyncStatus('idle');
      setFormData((prev: any) => ({
        ...prev,
        period: m,
        payrollStartDate: `${m}-01`,
        payrollEndDate: lastDay,
      }));
    }
  }, [isOpen]);

  const handleSelectEmployee = (hrIdStr: string) => {
    const emp = employees?.find((e: any) => String(e.id) === hrIdStr);
    if (!emp) return;
    setFormData((prev: any) => ({
      ...prev,
      hrEmployeeId: emp.id,
      employeeId: emp.userId || '',
      employeeCode: emp.employeeCode || '',
      nickname: emp.nickname || '',
      employeeName: emp.name || '',
      employmentStatus: emp.employmentStatus || '',
      division: emp.department || '',
      position: emp.position || '',
      birthDate: emp.birthDate || '',
      joinDate: emp.joinDate || '',
      endDate: emp.endDate || '',
      basicSalary: Number(emp.thp ?? emp.salary ?? 0),
      bankAccount: emp.bankAccount || '',
    }));
    syncAttendance(emp.id, emp.userId, emp.name || '', formData.period);
  };

  const activeDays = Math.max(1, Number(formData.activeDays) || 22);
  const basicSalary = Math.max(0, Number(formData.basicSalary) || 0);
  const prorateRate = Math.round(basicSalary / activeDays);
  const absentDays = Math.max(0, Number(formData.absentDays) || 0);
  const absentDeduction = Math.round(absentDays * (basicSalary / activeDays));
  const lateCount = Math.max(0, Number(formData.lateCount) || 0);
  const lateDeduction = lateCount * 5000;
  const otherDeduction = Math.max(0, Number(formData.otherDeduction) || 0);
  const bonus = Math.max(0, Number(formData.bonus) || 0);
  const totalDeduction = absentDeduction + lateDeduction + otherDeduction;
  const netPay = Math.max(0, basicSalary - totalDeduction + bonus);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...formData,
      hrEmployeeId: formData.hrEmployeeId ? Number(formData.hrEmployeeId) : undefined,
      employeeId: formData.employeeId ? Number(formData.employeeId) : undefined,
      activeDays,
      basicSalary,
      absentDays,
      lateCount,
      otherDeduction,
      bonus,
      allowance: bonus,
      deduction: totalDeduction,
      status: formData.transferStatus === 'Done' ? 'Paid' : 'Pending',
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('Generate Payroll')} (Standar Payroll 2026)</DialogTitle>
          <DialogDescription>Pilih karyawan untuk mengisi otomatis THP, ID Karyawan, Divisi, dan Nomor Rekening.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="grid gap-1.5 sm:col-span-2">
              <label className="text-xs font-medium">Karyawan *</label>
              <select
                required
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                value={formData.hrEmployeeId}
                onChange={e => handleSelectEmployee(e.target.value)}
              >
                <option value="" disabled>-- Pilih Karyawan --</option>
                {employees?.map((emp: any) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.employeeCode ? `(${emp.employeeCode})` : ''} — {emp.department || emp.position || emp.role}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium">Periode (YYYY-MM) *</label>
                {attendanceSyncStatus === 'loading' && (
                  <span className="text-[10px] text-blue-400">Menarik kehadiran...</span>
                )}
                {attendanceSyncStatus === 'found' && (
                  <span className="text-[10px] text-emerald-400 font-medium">✓ Kehadiran terhubung</span>
                )}
                {attendanceSyncStatus === 'not_found' && (
                  <span className="text-[10px] text-muted-foreground">Belum ada log kehadiran</span>
                )}
              </div>
              <Input
                required
                type="month"
                value={formData.period}
                onChange={e => {
                  const m = e.target.value;
                  const [yy, mm] = m.split('-').map(Number);
                  const lastDay = yy && mm ? new Date(yy, mm, 0).toISOString().slice(0, 10) : '';
                  setFormData({ ...formData, period: m, payrollStartDate: `${m}-01`, payrollEndDate: lastDay });
                  if (formData.hrEmployeeId || formData.employeeName) {
                    syncAttendance(formData.hrEmployeeId, formData.employeeId, formData.employeeName, m);
                  }
                }}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Hari Aktif Kerja</label>
              <Input
                type="number"
                min={1}
                max={31}
                value={formData.activeDays}
                onChange={e => setFormData({ ...formData, activeDays: Number(e.target.value) || 22 })}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Gaji Pokok (IDR) *</label>
              <Input
                required
                type="number"
                min={0}
                value={formData.basicSalary}
                onChange={e => setFormData({ ...formData, basicSalary: Number(e.target.value) || 0 })}
              />
              <span className="text-[11px] text-muted-foreground">
                Prorate/hari: Rp {prorateRate.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Bonus / Tunjangan (IDR)</label>
              <Input
                type="number"
                min={0}
                value={formData.bonus}
                onChange={e => setFormData({ ...formData, bonus: Number(e.target.value) || 0 })}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Pot. Tidak Masuk / Alfa (Hari)</label>
              <Input
                type="number"
                min={0}
                value={formData.absentDays}
                onChange={e => setFormData({ ...formData, absentDays: Number(e.target.value) || 0 })}
              />
              <span className="text-[11px] text-rose-400">
                Pot. Alfa: -Rp {absentDeduction.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Detail Tanggal Tidak Masuk</label>
              <Input
                placeholder="Contoh: 15,19,22"
                value={formData.absentDates}
                onChange={e => setFormData({ ...formData, absentDates: e.target.value })}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Pot. Koreksi / Telat (Hari × 5k)</label>
              <Input
                type="number"
                min={0}
                value={formData.lateCount}
                onChange={e => setFormData({ ...formData, lateCount: Number(e.target.value) || 0 })}
              />
              <span className="text-[11px] text-amber-400">
                Pot. Telat: -Rp {lateDeduction.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Detail Tanggal Telat</label>
              <Input
                placeholder="Contoh: 2,6,11"
                value={formData.lateDates}
                onChange={e => setFormData({ ...formData, lateDates: e.target.value })}
              />
            </div>

            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Potongan Lainnya / Kasbon (IDR)</label>
              <Input
                type="number"
                min={0}
                value={formData.otherDeduction}
                onChange={e => setFormData({ ...formData, otherDeduction: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs font-medium">Status Transfer</label>
              <select
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                value={formData.transferStatus}
                onChange={e => setFormData({ ...formData, transferStatus: e.target.value })}
              >
                <option value="Pending">Pending (Masuk Antrean Finance)</option>
                <option value="Done">Done (Paid &amp; Posting Jurnal)</option>
              </select>
            </div>

            <div className="grid gap-1.5 sm:col-span-2">
              <label className="text-xs font-medium">Nomor Rekening / e-Wallet</label>
              <Input
                placeholder="Mandiri : ... / BCA : ..."
                value={formData.bankAccount}
                onChange={e => setFormData({ ...formData, bankAccount: e.target.value })}
              />
            </div>
          </div>

          <div className="rounded-xl border border-primary/25 bg-primary/5 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <span className="text-muted-foreground">Total Potongan: </span>
              <span className="font-semibold text-rose-400">-Rp {totalDeduction.toLocaleString('id-ID')}</span>
            </div>
            <div>
              <span className="text-muted-foreground">Total Gaji Bersih: </span>
              <span className="text-base font-bold text-emerald-400">Rp {netPay.toLocaleString('id-ID')}</span>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Batal</Button>
            <Button type="submit">{t('Generate Payroll')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function UpdatePayrollModal({ 
  isOpen, 
  onClose, 
  onSave, 
  payroll 
}: { 
  isOpen: boolean; 
  onClose: () => void; 
  onSave: (data: any) => void;
  payroll: any;
}) {
  const { t } = useLanguage();
  const [status, setStatus] = useState('Pending');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentProof, setPaymentProof] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [syncToFinance, setSyncToFinance] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [showProofPreview, setShowProofPreview] = useState(false);

  useEffect(() => {
    if (payroll) {
      setStatus(payroll.status || 'Pending');
      setPaymentDate(
        payroll.payment_date 
          ? new Date(payroll.payment_date).toISOString().slice(0, 10) 
          : new Date().toISOString().slice(0, 10)
      );
      setPaymentProof(payroll.payment_proof || null);
      setNotes(payroll.notes || '');
      setSyncToFinance(payroll.status !== 'Paid');
    }
  }, [payroll]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error('Ukuran file maksimal 8MB');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.url) {
        setPaymentProof(data.url);
        toast.success('Bukti pembayaran berhasil diunggah!');
      } else {
        toast.error('Gagal mengunggah file bukti transfer.');
      }
    } catch (err) {
      toast.error('Terjadi kesalahan saat upload bukti transfer.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      id: payroll.id,
      status,
      paymentDate: status === 'Paid' ? (paymentDate || new Date().toISOString().slice(0, 10)) : null,
      paymentProof,
      notes,
      syncToFinance: status === 'Paid' ? syncToFinance : false,
    });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(amount);
  };

  if (!payroll) return null;

  return (
    <>
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto p-6 md:p-8">
          <DialogHeader className="flex flex-row items-center gap-3.5 space-y-0 border-b pb-4">
            <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
              <CreditCard className="size-6" />
            </div>
            <div className="flex-1">
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                {t('Update Status Pembayaran Gaji')}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {payroll.employee?.name} {payroll.employee?.position ? `(${payroll.employee.position})` : ''} • Periode <span className="font-semibold text-foreground">{payroll.period}</span>
              </DialogDescription>
            </div>
          </DialogHeader>

          {/* Info Card Ringkasan Gaji (4 Card Grid) */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 my-2">
            <div className="bg-muted/40 border border-border/80 rounded-xl p-3">
              <p className="text-[11px] font-medium text-muted-foreground">Gaji Pokok</p>
              <p className="text-sm font-semibold text-foreground mt-0.5">{formatCurrency(payroll.basic_salary)}</p>
            </div>
            <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-xl p-3">
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">Tunjangan</p>
              <p className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">+{formatCurrency(payroll.allowance)}</p>
            </div>
            <div className="bg-rose-500/5 border border-rose-500/20 rounded-xl p-3">
              <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">Potongan</p>
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400 mt-0.5">-{formatCurrency(payroll.deduction)}</p>
            </div>
            <div className="bg-primary/10 border border-primary/30 rounded-xl p-3">
              <p className="text-[11px] font-medium text-primary">Gaji Bersih (Net)</p>
              <p className="text-base font-bold text-foreground mt-0.5">{formatCurrency(payroll.net_pay)}</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Kolom Kiri: Status & Form Meta */}
              <div className="space-y-3.5">
                {/* Pilih Status */}
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">{t('Status Pembayaran')}</label>
                  <select
                    className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm shadow-xs focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
                    value={status}
                    onChange={e => setStatus(e.target.value)}
                  >
                    <option value="Pending">Pending (Menunggu Pembayaran)</option>
                    <option value="Processing">Processing (Sedang Diproses)</option>
                    <option value="Paid">Paid (Sudah Ditransfer / Lunas)</option>
                    <option value="Cancelled">Cancelled (Dibatalkan)</option>
                  </select>
                </div>

                {/* Tanggal Pembayaran jika Paid */}
                {status === 'Paid' && (
                  <div className="space-y-1.5 animate-in fade-in duration-200">
                    <label className="text-sm font-semibold text-foreground flex items-center gap-1.5">
                      <Calendar className="size-4 text-muted-foreground" />
                      {t('Tanggal Transfer / Pembayaran')}
                    </label>
                    <Input
                      type="date"
                      required
                      value={paymentDate}
                      onChange={e => setPaymentDate(e.target.value)}
                      className="h-10 bg-background"
                    />
                  </div>
                )}

                {/* Catatan */}
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">{t('Catatan (Opsional)')}</label>
                  <Input
                    type="text"
                    placeholder="Contoh: Transfer via BCA An. Dea ref: 8934"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    className="h-10 bg-background"
                  />
                </div>

                {/* Checkbox Otomatis Catat ke Pengeluaran */}
                {status === 'Paid' && (
                  <div className="flex items-start space-x-3 p-3.5 rounded-xl border border-primary/20 bg-primary/5 animate-in fade-in duration-200">
                    <input
                      type="checkbox"
                      id="syncToFinance"
                      checked={syncToFinance}
                      onChange={e => setSyncToFinance(e.target.checked)}
                      className="mt-1 size-4 rounded border-border text-primary focus:ring-primary"
                    />
                    <label htmlFor="syncToFinance" className="text-xs cursor-pointer select-none space-y-0.5">
                      <span className="font-semibold block text-foreground">Otomatis Catat ke Pengeluaran (Finance)</span>
                      <span className="text-muted-foreground block text-[11px] leading-relaxed">
                        Nominal {formatCurrency(payroll.net_pay)} akan langsung dicatat sebagai pengeluaran kas di modul Finance.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Kolom Kanan: Upload Bukti Transfer */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-foreground">{t('Bukti Transfer / Slip Gaji')}</label>
                  {paymentProof && (
                    <button
                      type="button"
                      onClick={() => setPaymentProof(null)}
                      className="text-xs text-rose-500 hover:text-rose-600 hover:underline flex items-center font-medium"
                    >
                      <Trash2 className="size-3.5 mr-1" /> {t('Hapus Bukti')}
                    </button>
                  )}
                </div>

                {paymentProof ? (
                  <div className="border border-border/80 rounded-xl p-3.5 bg-card/60 space-y-3">
                    <div className="flex items-center space-x-3">
                      <div className="size-14 rounded-lg bg-muted border border-border overflow-hidden shrink-0 flex items-center justify-center">
                        {paymentProof.toLowerCase().endsWith('.pdf') ? (
                          <FileText className="size-8 text-primary" />
                        ) : (
                          <img
                            src={paymentProof}
                            alt="Bukti Preview"
                            className="size-full object-cover"
                            onError={(e) => {
                              // Fallback jika image gagal dimuat
                              (e.target as HTMLElement).style.display = 'none';
                            }}
                          />
                        )}
                      </div>
                      <div className="flex-1 overflow-hidden">
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                          <p className="text-xs font-semibold text-foreground truncate">Bukti Transfer Terlampir</p>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {paymentProof.toLowerCase().endsWith('.pdf') ? 'Dokumen PDF' : 'File Gambar Bukti'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-border/60">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowProofPreview(true)}
                        className="flex-1 h-8 text-xs font-medium"
                      >
                        <Eye className="size-3.5 mr-1.5 text-primary" /> Lihat Bukti Lengkap
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        asChild
                        className="h-8 text-xs text-muted-foreground"
                      >
                        <a href={paymentProof} target="_blank" rel="noopener noreferrer">
                          <ExternalLink className="size-3.5" />
                        </a>
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="relative border-2 border-dashed border-border hover:border-primary/50 rounded-xl p-6 hover:bg-muted/30 transition-all text-center cursor-pointer min-h-[160px] flex flex-col items-center justify-center">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      disabled={isUploading}
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                    {isUploading ? (
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <Loader2 className="size-7 animate-spin text-primary" />
                        <p className="text-xs font-medium text-foreground">Mengunggah file ke server...</p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <div className="size-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                          <Upload className="size-5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-foreground">Klik untuk upload bukti transfer</p>
                          <p className="text-[11px] text-muted-foreground mt-0.5">JPG, PNG, WEBP, atau PDF (Maks. 8MB)</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <DialogFooter className="border-t pt-4 mt-6 gap-2 sm:gap-0">
              <Button variant="outline" type="button" onClick={onClose} className="h-10 px-5">
                {t('Batal')}
              </Button>
              <Button type="submit" className="h-10 px-6 font-semibold shadow-sm">
                {t('Simpan Perubahan')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* In-Dialog Proof Preview Modal */}
      {showProofPreview && paymentProof && (
        <ProofPreviewModal
          isOpen={showProofPreview}
          onClose={() => setShowProofPreview(false)}
          proofUrl={paymentProof}
          employeeName={payroll.employee?.name}
          period={payroll.period}
        />
      )}
    </>
  );
}

export function ProofPreviewModal({
  isOpen,
  onClose,
  proofUrl,
  employeeName,
  period,
  title,
  subtitle
}: {
  isOpen: boolean;
  onClose: () => void;
  proofUrl: string | null;
  employeeName?: string;
  period?: string;
  title?: string;
  subtitle?: string;
}) {
  const { t } = useLanguage();
  const [imageError, setImageError] = useState(false);
  if (!proofUrl) return null;

  const isPdf = proofUrl.toLowerCase().endsWith('.pdf');

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col p-6 md:p-8 bg-card border-border shadow-2xl">
        <DialogHeader className="flex flex-row items-center justify-between border-b pb-4 space-y-0">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
              <FileText className="size-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-foreground">
                {title || t('Bukti Pembayaran Gaji')}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                {subtitle || `${employeeName || 'Karyawan'} • Periode ${period || '-'}`}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-auto my-3 flex items-center justify-center bg-muted/20 dark:bg-zinc-950/40 rounded-2xl border border-border/80 p-4 min-h-[220px] max-h-[55vh]">
          {isPdf ? (
            <iframe src={proofUrl} className="w-full h-[52vh] rounded-xl border border-border" />
          ) : imageError ? (
            <div className="flex flex-col items-center justify-center text-center p-8 space-y-3">
              <AlertCircle className="size-12 text-rose-500/80" />
              <div>
                <p className="text-sm font-semibold text-foreground">{t('Gagal memuat pratinjau gambar')}</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                  {t('Format gambar atau tautan mungkin tidak dapat dibuka langsung di dalam browser.')}
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <a href={proofUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-3.5 mr-1.5" /> {t('Buka Tautan di Tab Baru')}
                </a>
              </Button>
            </div>
          ) : (
            <img 
              src={proofUrl} 
              alt="Bukti Transfer" 
              onError={() => setImageError(true)}
              className="max-h-[50vh] max-w-full w-auto object-contain rounded-xl shadow-lg border border-border/40" 
            />
          )}
        </div>

        <DialogFooter className="flex flex-col sm:flex-row justify-between items-center w-full gap-2 border-t pt-4">
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Button variant="outline" asChild size="sm" className="h-9">
              <a href={proofUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-2 size-3.5" /> {t('Buka Tab Baru')}
              </a>
            </Button>
            <Button variant="outline" asChild size="sm" className="h-9">
              <a href={proofUrl} download target="_blank" rel="noopener noreferrer">
                <Download className="mr-2 size-3.5" /> {t('Unduh')}
              </a>
            </Button>
          </div>
          <Button variant="secondary" onClick={onClose} size="sm" className="h-9 px-5 w-full sm:w-auto font-medium">
            {t('Tutup')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// 1. ATTENDANCE MODAL (CRUD KEHADIRAN HARIAN)
// -----------------------------------------------------------------------------
export function AttendanceModal({
  isOpen,
  onClose,
  onSave,
  attendance,
  employees = []
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  attendance?: any | null;
  employees: any[];
}) {
  const { t } = useLanguage();
  const [employeeId, setEmployeeId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [timeIn, setTimeIn] = useState('09:00');
  const [timeOut, setTimeOut] = useState('18:00');
  const [status, setStatus] = useState('Present');
  const [approvalStatus, setApprovalStatus] = useState('Approved');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (attendance) {
      setEmployeeId(attendance.employee_id ? String(attendance.employee_id) : '');
      setDate(attendance.date ? new Date(attendance.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
      setTimeIn(attendance.time_in || '09:00');
      setTimeOut(attendance.time_out || '18:00');
      setStatus(attendance.status || 'Present');
      setApprovalStatus(attendance.approval_status || 'Approved');
      setAttachment(attendance.attachment || null);
      setNotes(attendance.notes || '');
    } else {
      setEmployeeId(employees[0]?.id ? String(employees[0].id) : '');
      setDate(new Date().toISOString().slice(0, 10));
      setTimeIn('09:00');
      setTimeOut('18:00');
      setStatus('Present');
      setApprovalStatus('Approved');
      setAttachment(null);
      setNotes('');
    }
  }, [attendance, employees, isOpen]);

  // Otomatis sesuaikan approval status jika izin/sakit
  const handleStatusChange = (newStatus: string) => {
    setStatus(newStatus);
    if (['Sick', 'Permit', 'Sakit', 'Izin'].includes(newStatus) && !attendance) {
      setApprovalStatus('Pending');
    } else if (newStatus === 'Present') {
      setApprovalStatus('Approved');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error(t('Ukuran berkas maksimal 8MB'));
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.url) {
        setAttachment(data.url);
        toast.success('Bukti surat / dokumen berhasil diunggah!');
      } else {
        toast.error(t('Gagal mengunggah berkas.'));
      }
    } catch (err) {
      toast.error(t('Terjadi kesalahan saat upload berkas.'));
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast.error(t('Pilih karyawan terlebih dahulu'));
      return;
    }

    onSave({
      id: attendance?.id,
      employeeId: Number(employeeId),
      date,
      timeIn: status === 'Absent' ? null : timeIn,
      timeOut: status === 'Absent' ? null : timeOut,
      status,
      approvalStatus,
      attachment,
      notes,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-8">
        <DialogHeader className="flex flex-row items-center gap-3.5 space-y-0 border-b pb-4">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
            <Calendar className="size-6" />
          </div>
          <div>
            <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
              {attendance ? 'Edit Data Kehadiran' : 'Catat Kehadiran Karyawan'}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              Input data absensi harian, jam kerja, atau permohonan izin/sakit.
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Karyawan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">{t('Karyawan')} <span className="text-destructive">*</span></label>
              <select
                required
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
              >
                <option value="">{t('Pilih Karyawan')}</option>
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.position ? `(${emp.position})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Tanggal */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Tanggal Kehadiran <span className="text-destructive">*</span></label>
              <Input
                type="date"
                required
                value={date}
                onChange={e => setDate(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Status Kehadiran */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Tipe Kehadiran <span className="text-destructive">*</span></label>
              <select
                value={status}
                onChange={e => handleStatusChange(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
              >
                <option value="Present">{t('Hadir')}</option>
                <option value="Late">{t('Terlambat')}</option>
                <option value="Sick">{t('Sakit')}</option>
                <option value="Permit">{t('Izin')}</option>
                <option value="Absent">{t('Alpha (Tidak Hadir)')}</option>
              </select>
            </div>

            {/* Jam Masuk & Jam Keluar (hanya jika bukan Alpha) */}
            {status !== 'Absent' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">Jam Masuk (Time In)</label>
                  <Input
                    type="time"
                    value={timeIn}
                    onChange={e => setTimeIn(e.target.value)}
                    className="h-10 bg-background"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">Jam Keluar (Time Out)</label>
                  <Input
                    type="time"
                    value={timeOut}
                    onChange={e => setTimeOut(e.target.value)}
                    className="h-10 bg-background"
                  />
                </div>
              </>
            )}

            {/* Status Approval Persetujuan HRD */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">{t('Status Persetujuan HRD')}</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setApprovalStatus('Pending')}
                  className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                    approvalStatus === 'Pending'
                      ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400'
                      : 'border-border text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <Clock className="size-3.5" />
                  Pending
                </button>
                <button
                  type="button"
                  onClick={() => setApprovalStatus('Approved')}
                  className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                    approvalStatus === 'Approved'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                      : 'border-border text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <CheckCircle2 className="size-3.5" />
                  Disetujui
                </button>
                <button
                  type="button"
                  onClick={() => setApprovalStatus('Rejected')}
                  className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                    approvalStatus === 'Rejected'
                      ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400'
                      : 'border-border text-muted-foreground hover:bg-muted/50'
                  }`}
                >
                  <XCircle className="size-3.5" />
                  Ditolak
                </button>
              </div>
            </div>

            {/* Upload Bukti / Surat Dokter (Terutama untuk Sakit / Izin) */}
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-foreground">
                  Lampiran Bukti / Surat Dokter / Dokumen Izin
                </label>
                {attachment && (
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-xs text-rose-500 hover:underline flex items-center font-medium"
                  >
                    <Trash2 className="size-3.5 mr-1" /> Hapus
                  </button>
                )}
              </div>

              {attachment ? (
                <div className="border border-border rounded-xl p-3 bg-muted/20 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <FileText className="size-5 text-primary shrink-0" />
                    <span className="text-xs font-medium text-foreground truncate">Dokumen Bukti Terlampir</span>
                  </div>
                  <Button variant="ghost" size="sm" asChild className="h-8 text-xs text-primary">
                    <a href={attachment} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5 mr-1" /> {t('Lihat')}
                    </a>
                  </Button>
                </div>
              ) : (
                <div className="relative border-2 border-dashed border-border hover:border-primary/50 rounded-xl p-4 hover:bg-muted/30 transition-all text-center cursor-pointer flex flex-col items-center justify-center">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={isUploading}
                    onChange={handleFileUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  {isUploading ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span className="text-xs text-muted-foreground">{t('Mengunggah berkas...')}</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Upload className="size-4 text-primary" />
                      <span className="text-xs font-medium text-foreground">Klik untuk upload surat dokter / bukti izin (Maks. 8MB)</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Catatan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">Catatan / Alasan</label>
              <Input
                type="text"
                placeholder="Contoh: Izin kontrol ke rumah sakit / tugas luar kantor"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
          </div>

          <DialogFooter className="border-t pt-4 mt-6 gap-2 sm:gap-0">
            <Button variant="outline" type="button" onClick={onClose} className="h-10 px-5">
              {t('Batal')}
            </Button>
            <Button type="submit" className="h-10 px-6 font-semibold shadow-sm">
              {attendance ? 'Simpan Perubahan' : 'Catat Kehadiran'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// 2. ATTENDANCE SUMMARY MODAL (CRUD REKAP KEHADIRAN)
// -----------------------------------------------------------------------------
export function AttendanceSummaryModal({
  isOpen,
  onClose,
  onSave,
  summary,
  employees = []
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  summary?: any | null;
  employees: any[];
}) {
  const { t } = useLanguage();
  const [employeeId, setEmployeeId] = useState('');
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [department, setDepartment] = useState('');
  const [workHoursStd, setWorkHoursStd] = useState('160');
  const [workHoursAct, setWorkHoursAct] = useState('160');
  const [attDaysStd, setAttDaysStd] = useState('20');
  const [attDaysAct, setAttDaysAct] = useState('20');
  const [lateMinutes, setLateMinutes] = useState('0');
  const [earlyLeaveMinutes, setEarlyLeaveMinutes] = useState('0');
  const [leaveDays, setLeaveDays] = useState('0');
  const [absentDays, setAbsentDays] = useState('0');
  const [percentage, setPercentage] = useState('100');
  const [status, setStatus] = useState('Approved');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (summary) {
      setEmployeeId(summary.employee_id ? String(summary.employee_id) : '');
      setPeriod(summary.period || new Date().toISOString().slice(0, 7));
      setDepartment(summary.department || '');
      setWorkHoursStd(String(summary.work_hours_standard ?? 160));
      setWorkHoursAct(String(summary.work_hours_actual ?? 160));
      setAttDaysStd(String(summary.attendance_days_standard ?? 20));
      setAttDaysAct(String(summary.attendance_days_actual ?? 20));
      setLateMinutes(String(summary.late_minutes ?? 0));
      setEarlyLeaveMinutes(String(summary.early_leave_minutes ?? 0));
      setLeaveDays(String(summary.leave_days ?? 0));
      setAbsentDays(String(summary.absent_days ?? 0));
      setPercentage(String(summary.percentage ?? 100));
      setStatus(summary.status || 'Approved');
      setNotes(summary.notes || '');
    } else {
      setEmployeeId(employees[0]?.id ? String(employees[0].id) : '');
      setPeriod(new Date().toISOString().slice(0, 7));
      setDepartment('');
      setWorkHoursStd('160');
      setWorkHoursAct('160');
      setAttDaysStd('20');
      setAttDaysAct('20');
      setLateMinutes('0');
      setEarlyLeaveMinutes('0');
      setLeaveDays('0');
      setAbsentDays('0');
      setPercentage('100');
      setStatus('Approved');
      setNotes('');
    }
  }, [summary, employees, isOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast.error('Pilih karyawan terlebih dahulu');
      return;
    }

    onSave({
      id: summary?.id,
      employeeId: Number(employeeId),
      period,
      department,
      workHoursStandard: parseFloat(workHoursStd) || 0,
      workHoursActual: parseFloat(workHoursAct) || 0,
      attendanceDaysStandard: parseFloat(attDaysStd) || 0,
      attendanceDaysActual: parseFloat(attDaysAct) || 0,
      lateMinutes: parseInt(lateMinutes) || 0,
      earlyLeaveMinutes: parseInt(earlyLeaveMinutes) || 0,
      leaveDays: parseInt(leaveDays) || 0,
      absentDays: parseInt(absentDays) || 0,
      percentage: parseFloat(percentage) || 100,
      status,
      notes,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto p-6 md:p-8">
        <DialogHeader className="flex flex-row items-center gap-3.5 space-y-0 border-b pb-4">
          <div className="flex size-11 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 border border-purple-500/20 shrink-0">
            <FileText className="size-6" />
          </div>
          <div>
            <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
              {summary ? t('Edit Rekap Kehadiran') : t('Input Rekap Kehadiran Bulanan')}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              {t('Catatan statistik kehadiran bulanan, keterlambatan, dan persentase kehadiran.')}
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Karyawan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">{t('Karyawan')} <span className="text-destructive">*</span></label>
              <select
                required
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
              >
                <option value="">{t('Pilih Karyawan')}</option>
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.position ? `(${emp.position})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Periode */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Periode (Bulan-Tahun) <span className="text-destructive">*</span></label>
              <Input
                type="month"
                required
                value={period}
                onChange={e => setPeriod(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Departemen */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Departemen / Divisi</label>
              <Input
                type="text"
                placeholder="Contoh: Engineering / Marketing"
                value={department}
                onChange={e => setDepartment(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Hari Kerja Standar & Aktual */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Hari Kerja Standar</label>
              <Input
                type="number"
                min="0"
                value={attDaysStd}
                onChange={e => setAttDaysStd(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Hari Kehadiran Aktual</label>
              <Input
                type="number"
                min="0"
                value={attDaysAct}
                onChange={e => setAttDaysAct(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Terlambat (Menit) & Izin/Cuti */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Total Terlambat (Menit)</label>
              <Input
                type="number"
                min="0"
                value={lateMinutes}
                onChange={e => setLateMinutes(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Hari Izin / Sakit / Cuti</label>
              <Input
                type="number"
                min="0"
                value={leaveDays}
                onChange={e => setLeaveDays(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Alpha & Persentase */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Hari Alpha (Tanpa Keterangan)</label>
              <Input
                type="number"
                min="0"
                value={absentDays}
                onChange={e => setAbsentDays(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">Persentase Kehadiran (%)</label>
              <Input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={percentage}
                onChange={e => setPercentage(e.target.value)}
                className="h-10 bg-background font-bold text-foreground"
              />
            </div>

            {/* Catatan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">Catatan / Evaluasi</label>
              <Input
                type="text"
                placeholder="Catatan performa kehadiran karyawan"
                value={notes}
                onChange={e => setNotes(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
          </div>

          <DialogFooter className="border-t pt-4 mt-6 gap-2 sm:gap-0">
            <Button variant="outline" type="button" onClick={onClose} className="h-10 px-5">
              {t('Batal')}
            </Button>
            <Button type="submit" className="h-10 px-6 font-semibold shadow-sm">
              {summary ? t('Simpan Perubahan') : t('Simpan Rekap Kehadiran')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// 3. LEAVE REQUEST MODAL (PENGAJUAN IZIN, SAKIT & CUTI)
// -----------------------------------------------------------------------------
export function LeaveRequestModal({
  isOpen,
  onClose,
  onSave,
  leave,
  employees = []
}: {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: any) => void;
  leave?: any | null;
  employees: any[];
}) {
  const { t } = useLanguage();
  const [employeeId, setEmployeeId] = useState('');
  const [type, setType] = useState('Sakit');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [permitCategory, setPermitCategory] = useState('Keperluan Keluarga Mendesak');
  const [contactPhone, setContactPhone] = useState('');
  const [handoverPic, setHandoverPic] = useState('');
  const [specialCategory, setSpecialCategory] = useState('Menikah');
  const [attachment, setAttachment] = useState<string | null>(null);
  const [status, setStatus] = useState('Pending');
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    setClinicName('');
    setPermitCategory('Keperluan Keluarga Mendesak');
    setContactPhone('');
    setHandoverPic('');
    setSpecialCategory('Menikah');
    if (leave) {
      setEmployeeId(leave.employee_id ? String(leave.employee_id) : '');
      setType(leave.type || 'Sakit');
      setStartDate(leave.start_date ? new Date(leave.start_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
      setEndDate(leave.end_date ? new Date(leave.end_date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
      setReason(leave.reason || '');
      setAttachment(leave.attachment || null);
      setStatus(leave.status || 'Pending');
    } else {
      setEmployeeId(employees[0]?.id ? String(employees[0].id) : '');
      setType('Sakit');
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate(new Date().toISOString().slice(0, 10));
      setReason('');
      setAttachment(null);
      setStatus('Pending');
    }
  }, [leave, employees, isOpen]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      toast.error('Ukuran berkas maksimal 8MB');
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (data.url) {
        setAttachment(data.url);
        toast.success(t('Surat / dokumen bukti berhasil diunggah!'));
      } else {
        toast.error('Gagal mengunggah berkas.');
      }
    } catch (err) {
      toast.error('Terjadi kesalahan saat upload berkas.');
    } finally {
      setIsUploading(false);
    }
  };

  const isStatusLocked = Boolean(leave && leave.status && leave.status.toLowerCase() !== 'pending');

  const durationDays = (() => {
    if (!startDate || !endDate) return 0;
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || e < s) return 0;
    return Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  })();

  const typeMeta = (() => {
    switch (type) {
      case 'Izin':
        return {
          info: 'Izin — Untuk keperluan pribadi/keluarga mendesak, urusan resmi, atau izin setengah hari.',
          reasonLabel: 'Detail Keperluan Izin',
          reasonPlaceholder: 'Jelaskan keperluan mendesak atau alasan izin secara rinci...',
          attachmentLabel: 'Dokumen Pendukung / Bukti Izin (Opsional)',
          attachmentPrompt: 'Klik untuk upload bukti pendukung / surat keterangan (Maks. 8MB)',
        };
      case 'Cuti Tahunan':
        return {
          info: 'Cuti Tahunan — Pastikan tugas berjalan sudah di-handover ke rekan pengganti sebelum cuti dimulai.',
          reasonLabel: 'Rencana Cuti & Catatan Handover',
          reasonPlaceholder: 'Tuliskan rencana cuti dan ringkasan pekerjaan yang diserahkan...',
          attachmentLabel: 'Dokumen Handover / Persetujuan Atasan (Opsional)',
          attachmentPrompt: 'Klik untuk upload dokumen serah-terima tugas jika ada (Maks. 8MB)',
        };
      case 'Cuti Khusus':
        return {
          info: 'Cuti Khusus — Cuti resmi di luar kuota tahunan (Menikah, Melahirkan, Keluarga Meninggal, Ibadah).',
          reasonLabel: 'Keterangan Cuti Khusus',
          reasonPlaceholder: 'Jelaskan detail keperluan cuti khusus...',
          attachmentLabel: 'Dokumen Pendukung Resmi (Disarankan)',
          attachmentPrompt: 'Klik untuk upload undangan / surat keterangan resmi (Maks. 8MB)',
        };
      case 'Sakit':
      default:
        return {
          info: 'Sakit — Disarankan melampirkan Surat Keterangan Dokter (wajib untuk sakit lebih dari 1 hari).',
          reasonLabel: 'Keluhan / Diagnosa & Keterangan Sakit',
          reasonPlaceholder: 'Jelaskan kondisi kesehatan, gejala, atau diagnosa dokter...',
          attachmentLabel: durationDays > 1 ? 'Surat Keterangan Dokter (Wajib > 1 Hari)' : 'Surat Keterangan Dokter / Resep (Opsional)',
          attachmentPrompt: 'Klik untuk upload surat dokter / resep (JPG, PNG, PDF maks. 8MB)',
        };
    }
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast.error('Pilih karyawan terlebih dahulu');
      return;
    }

    const extraParts: string[] = [];
    if (type === 'Sakit' && clinicName.trim()) {
      extraParts.push(`Faskes/Dokter: ${clinicName.trim()}`);
    } else if (type === 'Izin') {
      if (permitCategory) extraParts.push(`Kategori: ${permitCategory}`);
      if (contactPhone.trim()) extraParts.push(`Kontak Darurat: ${contactPhone.trim()}`);
    } else if (type === 'Cuti Tahunan' && handoverPic.trim()) {
      extraParts.push(`PIC Handover: ${handoverPic.trim()}`);
    } else if (type === 'Cuti Khusus' && specialCategory) {
      extraParts.push(`Jenis Cuti Khusus: ${specialCategory}`);
    }

    const finalReason =
      extraParts.length > 0 && !leave
        ? `[${extraParts.join(' | ')}]\n${reason.trim()}`
        : reason.trim();

    onSave({
      id: leave?.id,
      employeeId: Number(employeeId),
      type,
      startDate,
      endDate,
      reason: finalReason,
      attachment,
      status: isStatusLocked ? leave.status : status,
    });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6">
        <DialogHeader className="flex flex-row items-center gap-3.5 space-y-0 border-b pb-4">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
            <FileText className="size-6" />
          </div>
          <div>
            <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
              {leave ? t('Edit Pengajuan Izin / Sakit') : t('Ajukan Permohonan Izin / Sakit / Cuti')}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              {t('Permohonan akan masuk ke antrean persetujuan HRD.')}
            </DialogDescription>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Karyawan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">Karyawan <span className="text-destructive">*</span></label>
              <select
                required
                value={employeeId}
                onChange={e => setEmployeeId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
              >
                <option value="">Pilih Karyawan</option>
                {employees.map(emp => (
                  <option key={emp.id} value={emp.id}>
                    {emp.name} {emp.position ? `(${emp.position})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {/* Jenis Pengajuan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">{t('Jenis Pengajuan')} <span className="text-destructive">*</span></label>
              <select
                value={type}
                onChange={e => setType(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground font-medium"
              >
                <option value="Sakit">{t('Sakit (Dengan Surat Dokter)')}</option>
                <option value="Izin">{t('Izin Keperluan Mendesak / Keluarga')}</option>
                <option value="Cuti Tahunan">{t('Cuti Tahunan (Annual Leave)')}</option>
                <option value="Cuti Khusus">{t('Cuti Khusus (Menikah, Melahirkan, Duka)')}</option>
              </select>
              <p className="text-[11px] text-muted-foreground bg-muted/40 border border-border/60 rounded-lg px-3 py-2">
                {typeMeta.info}
              </p>
            </div>

            {/* Tanggal Mulai & Tanggal Selesai */}
            <div className="space-y-1.5">
              <label className="text-sm font-semibold text-foreground">{t('Tanggal Mulai')} <span className="text-destructive">*</span></label>
              <Input
                type="date"
                required
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="h-10 bg-background"
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-foreground">{t('Tanggal Selesai')} <span className="text-destructive">*</span></label>
                {durationDays > 0 && (
                  <span className="text-[11px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                    {durationDays} Hari
                  </span>
                )}
              </div>
              <Input
                type="date"
                required
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="h-10 bg-background"
              />
            </div>

            {/* Dynamic Type-Specific Fields */}
            {type === 'Sakit' && (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">Fasilitas Kesehatan / Nama Dokter (Opsional)</label>
                <Input
                  placeholder="Contoh: RS Pondok Indah / Klinik Kimia Farma / dr. Budi"
                  value={clinicName}
                  onChange={e => setClinicName(e.target.value)}
                  className="h-10 bg-background"
                />
              </div>
            )}

            {type === 'Izin' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">Kategori Keperluan Izin</label>
                  <select
                    value={permitCategory}
                    onChange={e => setPermitCategory(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
                  >
                    <option value="Keperluan Keluarga Mendesak">Keperluan Keluarga Mendesak</option>
                    <option value="Urusan Administrasi / Dokumen Resmi">Urusan Administrasi / Dokumen Resmi</option>
                    <option value="Izin Setengah Hari / Terlambat">Izin Setengah Hari / Terlambat</option>
                    <option value="Lainnya">Lainnya</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold text-foreground">Kontak Darurat (WhatsApp, Opsional)</label>
                  <Input
                    placeholder="08..."
                    value={contactPhone}
                    onChange={e => setContactPhone(e.target.value)}
                    className="h-10 bg-background"
                  />
                </div>
              </>
            )}

            {type === 'Cuti Tahunan' && (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">PIC Pengganti / Handover Tugas</label>
                <select
                  value={handoverPic}
                  onChange={e => setHandoverPic(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
                >
                  <option value="">-- Pilih Rekan Pengganti (Opsional) --</option>
                  {employees
                    .filter(emp => String(emp.id) !== String(employeeId))
                    .map(emp => (
                      <option key={emp.id} value={emp.name}>
                        {emp.name}{emp.position ? ` (${emp.position})` : ''}
                      </option>
                    ))}
                </select>
              </div>
            )}

            {type === 'Cuti Khusus' && (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">Kategori Cuti Khusus</label>
                <select
                  value={specialCategory}
                  onChange={e => setSpecialCategory(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground"
                >
                  <option value="Menikah">Menikah</option>
                  <option value="Melahirkan / Istri Melahirkan">Melahirkan / Istri Melahirkan</option>
                  <option value="Keluarga Inti Meninggal Dunia">Keluarga Inti Meninggal Dunia</option>
                  <option value="Baptis / Khitanan Anak">Baptis / Khitanan Anak</option>
                  <option value="Ibadah Keagamaan">Ibadah Keagamaan</option>
                  <option value="Lainnya">Lainnya</option>
                </select>
              </div>
            )}

            {/* Status Approval Persetujuan HRD */}
            {isStatusLocked ? (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">{t('Status Persetujuan HRD')}</label>
                <div className={`flex items-center px-3.5 py-2.5 rounded-lg border text-xs font-semibold ${
                  (status || '').toLowerCase() === 'approved'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                }`}>
                  <div className="flex items-center gap-2">
                    {(status || '').toLowerCase() === 'approved' ? (
                      <CheckCircle2 className="size-4" />
                    ) : (
                      <XCircle className="size-4" />
                    )}
                    <span>
                      {(status || '').toLowerCase() === 'approved' ? t('Disetujui') : t('Ditolak')}
                    </span>
                  </div>
                </div>
              </div>
            ) : !leave ? (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">{t('Status Pengajuan Baru')}</label>
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-medium">
                  <Clock className="size-4 shrink-0 animate-pulse" />
                  <span>{t('Menunggu Persetujuan (Pending) — Otomatis masuk antrean review')}</span>
                </div>
              </div>
            ) : (
              <div className="space-y-1.5 md:col-span-2">
                <label className="text-sm font-semibold text-foreground">{t('Status Persetujuan HRD')}</label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('Pending')}
                    className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                      status === 'Pending'
                        ? 'bg-amber-500/15 border-amber-500 text-amber-600 dark:text-amber-400'
                        : 'border-border text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Clock className="size-3.5" /> {t('Pending')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('Approved')}
                    className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                      status === 'Approved'
                        ? 'bg-emerald-500/15 border-emerald-500 text-emerald-600 dark:text-emerald-400'
                        : 'border-border text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <CheckCircle2 className="size-3.5" /> {t('Disetujui')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('Rejected')}
                    className={`h-10 rounded-lg text-xs font-semibold border flex items-center justify-center gap-1.5 transition-all ${
                      status === 'Rejected'
                        ? 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400'
                        : 'border-border text-muted-foreground hover:bg-muted/50'
                    }`}
                  >
                    <XCircle className="size-3.5" /> {t('Ditolak')}
                  </button>
                </div>
              </div>
            )}

            {/* Alasan / Keperluan */}
            <div className="space-y-1.5 md:col-span-2">
              <label className="text-sm font-semibold text-foreground">{typeMeta.reasonLabel} <span className="text-destructive">*</span></label>
              <textarea
                required
                rows={3}
                placeholder={typeMeta.reasonPlaceholder}
                value={reason}
                onChange={e => setReason(e.target.value)}
                className="w-full rounded-lg border border-border bg-background p-3 text-sm focus:border-primary/50 focus:ring-2 focus:ring-primary/20 text-foreground outline-none resize-none"
              />
            </div>

            {/* Upload Bukti / Surat Dokter */}
            <div className="space-y-1.5 md:col-span-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-foreground">
                  {typeMeta.attachmentLabel}
                </label>
                {attachment && (
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    className="text-xs text-rose-500 hover:underline flex items-center font-medium"
                  >
                    <Trash2 className="size-3.5 mr-1" /> Hapus
                  </button>
                )}
              </div>

              {attachment ? (
                <div className="border border-border rounded-xl p-3 bg-muted/20 flex items-center justify-between">
                  <div className="flex items-center gap-2.5 overflow-hidden">
                    <FileText className="size-5 text-primary shrink-0" />
                    <span className="text-xs font-medium text-foreground truncate">{t('Dokumen Surat Terlampir')}</span>
                  </div>
                  <Button variant="ghost" size="sm" asChild className="h-8 text-xs text-primary">
                    <a href={attachment} target="_blank" rel="noopener noreferrer">
                      <ExternalLink className="size-3.5 mr-1" /> Lihat
                    </a>
                  </Button>
                </div>
              ) : (
                <div className="relative border-2 border-dashed border-border hover:border-primary/50 rounded-xl p-4 hover:bg-muted/30 transition-all text-center cursor-pointer flex flex-col items-center justify-center">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    disabled={isUploading}
                    onChange={handleFileUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  {isUploading ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="size-5 animate-spin text-primary" />
                      <span className="text-xs text-muted-foreground">Mengunggah berkas...</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Upload className="size-4 text-primary" />
                      <span className="text-xs font-medium text-foreground">{typeMeta.attachmentPrompt}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <DialogFooter className="border-t pt-4 mt-6 gap-2 sm:gap-0">
            <Button variant="outline" type="button" onClick={onClose} className="h-10 px-5">
              {t('Batal')}
            </Button>
            <Button type="submit" className="h-10 px-6 font-semibold shadow-sm">
              {leave ? t('Simpan Perubahan') : t('Kirim Permohonan')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// -----------------------------------------------------------------------------
// 4. CONFIRM DELETE MODAL
// -----------------------------------------------------------------------------
export function ConfirmDeleteDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  isPending = false
}: {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  description?: string;
  isPending?: boolean;
}) {
  const { t } = useLanguage();
  const finalTitle = title ? t(title) : t('Hapus Data?');
  const finalDescription = description ? t(description) : t('Tindakan ini tidak dapat dibatalkan. Data akan dihapus secara permanen.');

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-md p-6">
        <DialogHeader className="flex flex-row items-center gap-3 space-y-0">
          <div className="flex size-10 items-center justify-center rounded-full bg-rose-500/10 text-rose-600 shrink-0">
            <Trash2 className="size-5" />
          </div>
          <div>
            <DialogTitle className="text-lg font-bold text-foreground">{finalTitle}</DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground mt-0.5">
              {finalDescription}
            </DialogDescription>
          </div>
        </DialogHeader>
        <DialogFooter className="mt-4 gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            {t('Batal')}
          </Button>
          <Button variant="destructive" onClick={onConfirm} disabled={isPending}>
            {isPending ? t('Menghapus...') : t('Ya, Hapus')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
