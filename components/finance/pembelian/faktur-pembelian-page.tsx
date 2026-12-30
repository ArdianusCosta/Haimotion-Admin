'use client'

import { InvoicePage } from '@/components/finance/components/invoice-page'

export function FakturPembelianPage({ outstandingOnly = false }: { outstandingOnly?: boolean }) {
  return (
    <InvoicePage
      type="PURCHASE"
      outstandingOnly={outstandingOnly}
      customTitle={outstandingOnly ? 'Utang Usaha' : undefined}
      customDescription={outstandingOnly ? 'Pantau dan kelola tagihan pemasok yang belum lunas (Accounts Payable)' : undefined}
    />
  )
}
