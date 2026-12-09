export type Department = string;
export type EmploymentStatus = 'Active' | 'Resign' | 'Cut' | 'On Leave' | 'Terminated';
export type LeaveType = 'Annual' | 'Sick' | 'Unpaid' | 'Maternity/Paternity';
export type LeaveStatus = 'Pending' | 'Approved' | 'Rejected';
export type CandidateStatus = 'Applied' | 'Screening' | 'Interview' | 'Offered' | 'Hired' | 'Rejected';

export interface Employee {
  id: string | number;
  userId?: number | null;
  employeeCode?: string;
  nickname?: string;
  fullNameKtp?: string;
  name: string;
  thp?: number;
  status: EmploymentStatus;
  employmentStatus?: string;
  department: Department;
  position?: string;
  rankLevel?: string;
  workSchedule?: string;
  joinDate: string;
  endDate?: string;
  email: string;
  loginEmail?: string;
  companyGmail?: string;
  personalEmail?: string;
  role: string;
  gender?: string;
  nationality?: string;
  nik?: string;
  birthPlace?: string;
  birthDate?: string;
  maritalStatus?: string;
  religion?: string;
  education?: string;
  phone?: string;
  emergencyPhone?: string;
  address?: string;
  bankAccount?: string;
  sourceTimestamp?: string;
  salary?: number;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string; // denormalized for easy display
  type: LeaveType;
  startDate: string;
  endDate: string;
  reason: string;
  status: LeaveStatus;
  appliedDate: string;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  period: string; // e.g. "2023-10"
  basicSalary: number;
  allowance: number;
  deduction: number;
  netPay: number;
  status: 'Paid' | 'Pending';
  paymentDate?: string;
}

export interface Candidate {
  id: string;
  name: string;
  email: string;
  roleApplied: string;
  appliedDate: string;
  status: CandidateStatus;
  rating: number; // 1-5
}
