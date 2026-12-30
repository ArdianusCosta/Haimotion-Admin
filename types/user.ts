export type HrEmployeeProfile = {
  id: number
  user_id: number | null
  employee_code: string | null
  nickname: string | null
  full_name_ktp: string | null
  name: string
  thp: number | null
  status: string
  employment_status: string | null
  department: string
  position: string | null
  rank_level: string | null
  join_date: string | null
  end_date: string | null
  email: string | null
  login_email: string | null
  company_gmail: string | null
  personal_email: string | null
  role: string
  gender: string | null
  nationality: string | null
  nik: string | null
  birth_place: string | null
  birth_date: string | null
  marital_status: string | null
  religion: string | null
  education: string | null
  phone: string | null
  emergency_phone: string | null
  address: string | null
  bank_account: string | null
}

export type User = {
  id: number
  firstname: string
  lastname: string
  jabatan: string | null
  email: string
  notification_email: string | null
  role_id: number | null
  role: { id: number; name: string } | null
  avatar: string
  date_created: string
  nik: string | null
  address: string | null
  status: string
  employee?: HrEmployeeProfile | null
}

export type Role = {
  id: number
  name: string
}
