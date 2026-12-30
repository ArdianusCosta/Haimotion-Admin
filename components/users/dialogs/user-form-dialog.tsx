'use client'

import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Loader2, Eye, EyeOff, Users as UsersIcon, Briefcase, User as UserIcon } from 'lucide-react'
import { useLanguage } from '@/components/language-provider'
import { User, Role } from '@/types/user'
import { useSaveUser, useRoles } from '@/hooks/use-users'
import { toast } from 'sonner'

type UserFormDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User | null
}

const EMPLOYMENT_STATUS_OPTIONS = ['Tetap', 'Kontrak', 'Percobaan', 'Magang', 'PKL', 'Freelance', 'Resign']
const GENDER_OPTIONS = ['Laki-laki', 'Perempuan']
const MARITAL_OPTIONS = ['Belum Menikah', 'Menikah', 'Cerai']
const RELIGION_OPTIONS = ['Islam', 'Kristen', 'Katolik', 'Hindu', 'Buddha', 'Konghucu', 'Lainnya']
const EDUCATION_OPTIONS = ['SMP', 'SMA/SMK', 'D3', 'D4/S1', 'S2', 'S3']

const EMPTY_FORM = {
  firstname: '',
  lastname: '',
  nickname: '',
  full_name_ktp: '',
  email: '',
  notification_email: '',
  company_gmail: '',
  personal_email: '',
  password: '',
  role_id: '',
  status: 'active',
  avatar: '',
  employee_code: '',
  department: '',
  jabatan: '',
  rank_level: '',
  employment_status: 'Tetap',
  join_date: '',
  end_date: '',
  thp: '',
  nik: '',
  gender: '',
  nationality: 'WNI',
  birth_place: '',
  birth_date: '',
  marital_status: '',
  religion: '',
  education: '',
  phone: '',
  emergency_phone: '',
  bank_account: '',
  address: '',
}

export function UserFormDialog({ open, onOpenChange, user }: UserFormDialogProps) {
  const { t } = useLanguage()
  const { data: rolesData } = useRoles()
  const rolesList: Role[] = rolesData?.roles || []

  const [activeTab, setActiveTab] = useState<'account' | 'personal'>('account')
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [isUploading, setIsUploading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  const saveMutation = useSaveUser(user?.id, () => onOpenChange(false))

  useEffect(() => {
    setActiveTab('account')
    if (user) {
      const emp = user.employee
      setFormData({
        firstname: user.firstname || '',
        lastname: user.lastname || '',
        nickname: emp?.nickname || '',
        full_name_ktp: emp?.full_name_ktp || '',
        email: user.email || '',
        notification_email: user.notification_email || '',
        company_gmail: emp?.company_gmail || '',
        personal_email: emp?.personal_email || '',
        password: '',
        role_id: user.role_id ? String(user.role_id) : '',
        status: user.status || 'active',
        avatar: user.avatar || '',
        employee_code: emp?.employee_code || '',
        department: emp?.department || '',
        jabatan: emp?.position || user.jabatan || '',
        rank_level: emp?.rank_level || '',
        employment_status: emp?.employment_status || 'Tetap',
        join_date: emp?.join_date ? emp.join_date.slice(0, 10) : '',
        end_date: emp?.end_date ? emp.end_date.slice(0, 10) : '',
        thp: emp?.thp ? String(emp.thp) : '',
        nik: emp?.nik || user.nik || '',
        gender: emp?.gender || '',
        nationality: emp?.nationality || 'WNI',
        birth_place: emp?.birth_place || '',
        birth_date: emp?.birth_date ? emp.birth_date.slice(0, 10) : '',
        marital_status: emp?.marital_status || '',
        religion: emp?.religion || '',
        education: emp?.education || '',
        phone: emp?.phone || '',
        emergency_phone: emp?.emergency_phone || '',
        bank_account: emp?.bank_account || '',
        address: emp?.address || user.address || '',
      })
    } else {
      setFormData(EMPTY_FORM)
    }
  }, [user, open])

  if (!open) return null

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    const form = new FormData()
    form.append('file', file)

    try {
      const res = await fetch('/api/upload', { method: 'POST', body: form })
      const uploadData = await res.json()
      if (res.ok) {
        setFormData((prev) => ({ ...prev, avatar: uploadData.url }))
        toast.success(t('Avatar uploaded successfully!'))
      } else {
        toast.error(t('Avatar upload failed!'))
      }
    } catch {
      toast.error(t('Error uploading avatar file'))
    } finally {
      setIsUploading(false)
    }
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    const payload: Record<string, any> = {
      ...formData,
      position: formData.jabatan,
    }
    if (user && !payload.password) delete payload.password
    saveMutation.mutate(payload)
  }

  const inputClass =
    'w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus:border-primary/50 focus:ring-1 focus:ring-primary/50'

  const modalNode = (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-xl animate-in zoom-in-95">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-semibold">{user ? t('Edit User') : t('Add New User')}</h2>
            <p className="text-xs text-muted-foreground">
              Data akun otomatis tersinkron dengan data Employee HR.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="flex gap-2 border-b border-border pb-3 mb-4">
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'account'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
          >
            <Briefcase className="size-3.5" />
            Akun &amp; Pekerjaan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              activeTab === 'personal'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted/50 text-muted-foreground hover:text-foreground'
            }`}
          >
            <UserIcon className="size-3.5" />
            Data Pribadi &amp; Kontak
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {activeTab === 'account' ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('First Name')} <span className="text-destructive">*</span></label>
                  <input required value={formData.firstname} onChange={(e) => setFormData({ ...formData, firstname: e.target.value })} placeholder="e.g. John" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('Last Name')}</label>
                  <input value={formData.lastname} onChange={(e) => setFormData({ ...formData, lastname: e.target.value })} placeholder="e.g. Doe" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Nama Panggilan (Nickname)</label>
                  <input value={formData.nickname} onChange={(e) => setFormData({ ...formData, nickname: e.target.value })} placeholder="e.g. Johnny" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Nama Lengkap (sesuai KTP)</label>
                  <input value={formData.full_name_ktp} onChange={(e) => setFormData({ ...formData, full_name_ktp: e.target.value })} placeholder="Nama lengkap sesuai KTP" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('Email')} Login <span className="text-destructive">*</span></label>
                  <input required type="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} placeholder="name@haimotion.com" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('Notification Email')}</label>
                  <input type="email" value={formData.notification_email} onChange={(e) => setFormData({ ...formData, notification_email: e.target.value })} placeholder="notifications@haimotion.com" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Email Perusahaan (Gmail)</label>
                  <input type="email" value={formData.company_gmail} onChange={(e) => setFormData({ ...formData, company_gmail: e.target.value })} placeholder="name.haimotion@gmail.com" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">ID Karyawan</label>
                  <input value={formData.employee_code} onChange={(e) => setFormData({ ...formData, employee_code: e.target.value })} placeholder="e.g. HMK-001" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Divisi / Departemen</label>
                  <input value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })} placeholder="e.g. Creative / IT" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('Jabatan')}</label>
                  <input value={formData.jabatan} onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })} placeholder="e.g. Web Developer" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Pangkat / Level</label>
                  <input value={formData.rank_level} onChange={(e) => setFormData({ ...formData, rank_level: e.target.value })} placeholder="e.g. Staff / Lead" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Status Karyawan</label>
                  <select value={formData.employment_status} onChange={(e) => setFormData({ ...formData, employment_status: e.target.value })} className={inputClass}>
                    {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Tanggal Gabung</label>
                  <input type="date" value={formData.join_date} onChange={(e) => setFormData({ ...formData, join_date: e.target.value })} className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Tanggal Selesai</label>
                  <input type="date" value={formData.end_date} onChange={(e) => setFormData({ ...formData, end_date: e.target.value })} className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">THP (IDR)</label>
                  <input type="number" min="0" value={formData.thp} onChange={(e) => setFormData({ ...formData, thp: e.target.value })} placeholder="0" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('Role')}</label>
                  <select value={formData.role_id} onChange={(e) => setFormData({ ...formData, role_id: e.target.value })} className={inputClass}>
                    <option value="">{t('-- Pilih Role --')}</option>
                    {rolesList.map((role) => (
                      <option key={role.id} value={role.id.toString()}>{role.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Status Akun</label>
                  <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className={inputClass}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="resign">Resign</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">
                    {t('Password')} {user && <span className="text-[10px] text-muted-foreground font-normal">{t('(Opsional)')}</span>}
                  </label>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} required={!user} value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} placeholder={user ? '••••••••' : t('Password...')} className={`${inputClass} pr-10`} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">{t('Avatar')}</label>
                <div className="flex items-center gap-4 mt-1">
                  <div className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border bg-muted/50 shadow-inner">
                    {formData.avatar ? (
                      <img src={formData.avatar} alt="Avatar Preview" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                        <UsersIcon className="size-5 opacity-50" />
                      </div>
                    )}
                    {isUploading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-background/60 backdrop-blur-sm">
                        <Loader2 className="size-4 animate-spin text-primary" />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="relative">
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10" title="Click to upload" />
                      <button type="button" className="inline-flex items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-muted">
                        {t('Choose File')}
                      </button>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate max-w-[200px]">
                      {!isUploading && formData.avatar ? formData.avatar.split('/').pop() : t('JPG, PNG, GIF up to 5MB')}
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">{t('NIK')} KTP</label>
                  <input value={formData.nik} onChange={(e) => setFormData({ ...formData, nik: e.target.value })} placeholder="3201xxxxxxxxxxxx" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Jenis Kelamin</label>
                  <select value={formData.gender} onChange={(e) => setFormData({ ...formData, gender: e.target.value })} className={inputClass}>
                    <option value="">-- Pilih --</option>
                    {GENDER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Kewarganegaraan</label>
                  <input value={formData.nationality} onChange={(e) => setFormData({ ...formData, nationality: e.target.value })} placeholder="WNI" className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Tempat Lahir</label>
                  <input value={formData.birth_place} onChange={(e) => setFormData({ ...formData, birth_place: e.target.value })} placeholder="e.g. Jakarta" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Tanggal Lahir</label>
                  <input type="date" value={formData.birth_date} onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })} className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Status Perkawinan</label>
                  <select value={formData.marital_status} onChange={(e) => setFormData({ ...formData, marital_status: e.target.value })} className={inputClass}>
                    <option value="">-- Pilih --</option>
                    {MARITAL_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Agama</label>
                  <select value={formData.religion} onChange={(e) => setFormData({ ...formData, religion: e.target.value })} className={inputClass}>
                    <option value="">-- Pilih --</option>
                    {RELIGION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Pendidikan Terakhir</label>
                  <select value={formData.education} onChange={(e) => setFormData({ ...formData, education: e.target.value })} className={inputClass}>
                    <option value="">-- Pilih --</option>
                    {EDUCATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">No. HP / WhatsApp</label>
                  <input value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} placeholder="08xxxxxxxxxx" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">No. Darurat (WhatsApp)</label>
                  <input value={formData.emergency_phone} onChange={(e) => setFormData({ ...formData, emergency_phone: e.target.value })} placeholder="08xxxxxxxxxx" className={inputClass} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Email Pribadi</label>
                  <input type="email" value={formData.personal_email} onChange={(e) => setFormData({ ...formData, personal_email: e.target.value })} placeholder="personal@gmail.com" className={inputClass} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">Nomor Rekening / e-Wallet</label>
                <input value={formData.bank_account} onChange={(e) => setFormData({ ...formData, bank_account: e.target.value })} placeholder="BCA / Mandiri / GoPay - No. Rekening a.n." className={inputClass} />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium">{t('Address')}</label>
                <textarea rows={2} value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} placeholder={t('e.g. Jl. Sudirman No. 123, Jakarta')} className={inputClass} />
              </div>
            </>
          )}

          <div className="pt-4 border-t border-border flex justify-end gap-3">
            <button type="button" onClick={() => onOpenChange(false)} className="rounded-lg px-4 py-2 text-sm font-medium text-muted-foreground hover:bg-muted">
              {t('Cancel')}
            </button>
            <button type="submit" disabled={saveMutation.isPending || isUploading} className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {(saveMutation.isPending || isUploading) && <Loader2 className="mr-2 size-4 animate-spin" />}
              {user ? t('Save Changes') : t('Create User')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode
}
