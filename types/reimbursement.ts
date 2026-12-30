export const REIMBURSEMENT_STATUSES = [
  'Draft',
  'Submitted',
  'Under Review',
  'Approved',
  'Rejected',
  'Processing Payment',
  'Paid',
  'Cancelled',
] as const

export type ReimbursementStatus = (typeof REIMBURSEMENT_STATUSES)[number]

export interface SupportingDoc {
  name: string
  url: string
}

export interface ReimbursementRecord {
  id: number
  reimbursement_number: string
  employee_id: number
  employee_name: string
  submission_date: string
  expense_date: string
  category: string
  category_id: number | null
  coa_id: number | null
  coa_label?: string | null
  description: string
  amount: number
  payment_method: string
  receipt_url: string | null
  supporting_docs: SupportingDoc[]
  notes: string | null
  status: ReimbursementStatus
  submitted_by: number | null
  submitted_by_name?: string | null
  reviewed_by: number | null
  reviewed_by_name?: string | null
  approved_by: number | null
  approved_by_name?: string | null
  rejection_reason: string | null
  approval_date: string | null
  paid_by: number | null
  paid_by_name?: string | null
  payment_date: string | null
  payment_reference: string | null
  account_id: number | null
  account_name?: string | null
  journal_entry_id: number | null
  created_at: string
  updated_at: string
}

export interface ReimbursementSummary {
  totalCount: number
  totalAmount: number
  pendingCount: number
  pendingAmount: number
  approvedCount: number
  approvedAmount: number
  rejectedCount: number
  rejectedAmount: number
  paidCount: number
  paidAmount: number
  outstandingAmount: number
}

export interface ReimbursementFilters {
  employeeId?: number | null
  status?: string
  category?: string
  from?: string
  to?: string
  search?: string
}
