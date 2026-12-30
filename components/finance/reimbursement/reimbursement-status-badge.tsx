'use client'

import React from 'react'
import { Badge } from '@/components/ui/badge'
import type { ReimbursementStatus } from '@/types/reimbursement'

const STATUS_STYLES: Record<ReimbursementStatus, string> = {
  Draft: 'bg-muted text-muted-foreground border-border',
  Submitted: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  'Under Review': 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
  Approved: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  Rejected: 'bg-destructive/15 text-destructive border-destructive/30',
  'Processing Payment': 'bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30',
  Paid: 'bg-emerald-600/20 text-emerald-700 dark:text-emerald-300 border-emerald-600/40',
  Cancelled: 'bg-muted/70 text-muted-foreground border-border line-through',
}

export function ReimbursementStatusBadge({ status }: { status: ReimbursementStatus }) {
  return (
    <Badge variant="outline" className={`text-[11px] font-semibold ${STATUS_STYLES[status] || ''}`}>
      {status}
    </Badge>
  )
}
