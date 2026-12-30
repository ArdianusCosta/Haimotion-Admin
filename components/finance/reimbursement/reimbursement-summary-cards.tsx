'use client'

import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Receipt, Clock, CheckCircle2, XCircle, Wallet, AlertCircle } from 'lucide-react'
import type { ReimbursementSummary } from '@/types/reimbursement'

const formatRupiah = (v: number) => `Rp ${Number(v || 0).toLocaleString('id-ID')}`

export function ReimbursementSummaryCards({ summary }: { summary: ReimbursementSummary }) {
  const cards = [
    {
      label: 'Total Reimbursement',
      value: formatRupiah(summary.totalAmount),
      sub: `${summary.totalCount} pengajuan`,
      icon: Receipt,
      color: 'text-primary bg-primary/10',
    },
    {
      label: 'Pending / Review',
      value: formatRupiah(summary.pendingAmount),
      sub: `${summary.pendingCount} menunggu`,
      icon: Clock,
      color: 'text-amber-600 bg-amber-500/10',
    },
    {
      label: 'Approved',
      value: formatRupiah(summary.approvedAmount),
      sub: `${summary.approvedCount} siap bayar`,
      icon: CheckCircle2,
      color: 'text-emerald-600 bg-emerald-500/10',
    },
    {
      label: 'Rejected',
      value: formatRupiah(summary.rejectedAmount),
      sub: `${summary.rejectedCount} ditolak`,
      icon: XCircle,
      color: 'text-destructive bg-destructive/10',
    },
    {
      label: 'Paid',
      value: formatRupiah(summary.paidAmount),
      sub: `${summary.paidCount} lunas`,
      icon: Wallet,
      color: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/15',
    },
    {
      label: 'Outstanding',
      value: formatRupiah(summary.outstandingAmount),
      sub: 'Belum dibayarkan',
      icon: AlertCircle,
      color: 'text-blue-600 bg-blue-500/10',
    },
  ]

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      {cards.map((c) => {
        const Icon = c.icon
        return (
          <Card key={c.label} className="border-border bg-card rounded-xl shadow-xs">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">{c.label}</span>
                <div className={`p-1.5 rounded-lg ${c.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div>
                <p className="text-base font-bold font-mono text-foreground">{c.value}</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">{c.sub}</p>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
