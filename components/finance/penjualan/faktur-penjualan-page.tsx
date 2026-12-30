'use client'

import { InvoicePage } from '@/components/finance/components/invoice-page'

export function FakturPenjualanPage({ outstandingOnly = false }: { outstandingOnly?: boolean }) {
  return (
    <InvoicePage
      type="SALES"
      outstandingOnly={outstandingOnly}
      customTitle={outstandingOnly ? 'Piutang Usaha' : undefined}
      customDescription={outstandingOnly ? 'Pantau dan kelola tagihan pelanggan yang belum lunas (Accounts Receivable)' : undefined}
    />
  )
}
