/**
 * Centralized Currency Service for HAI Motion ERP (IDR / Rupiah).
 * All monetary values across Finance, HR/Payroll, CRM, and Projects
 * should use this service so formatting and parsing remain consistent.
 */

export const DEFAULT_CURRENCY = 'IDR' as const
export const DEFAULT_LOCALE = 'id-ID' as const

export interface FormatRupiahOptions {
  withPrefix?: boolean
  maximumFractionDigits?: number
  compact?: boolean
}

export function toNumericAmount(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0
  }
  if (typeof value === 'string') {
    const parsed = parseRupiah(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

/**
 * Format any numeric amount into Indonesian Rupiah (e.g., "Rp 1.500.000").
 */
export function formatRupiah(
  amount?: number | string | null,
  options: FormatRupiahOptions = {}
): string {
  const {
    withPrefix = true,
    maximumFractionDigits = 0,
    compact = false,
  } = options

  const num = toNumericAmount(amount)
  const isNegative = num < 0
  const abs = Math.abs(num)

  if (compact) {
    let formattedCompact = ''
    if (abs >= 1_000_000_000) {
      formattedCompact = `${(abs / 1_000_000_000).toLocaleString(DEFAULT_LOCALE, { maximumFractionDigits: 1 })} M`
    } else if (abs >= 1_000_000) {
      formattedCompact = `${(abs / 1_000_000).toLocaleString(DEFAULT_LOCALE, { maximumFractionDigits: 1 })} Jt`
    } else if (abs >= 1_000) {
      formattedCompact = `${(abs / 1_000).toLocaleString(DEFAULT_LOCALE, { maximumFractionDigits: 1 })} Rb`
    } else {
      formattedCompact = abs.toLocaleString(DEFAULT_LOCALE, { maximumFractionDigits })
    }
    const prefix = withPrefix ? 'Rp ' : ''
    return `${isNegative ? '-' : ''}${prefix}${formattedCompact}`
  }

  const formattedNumber = abs.toLocaleString(DEFAULT_LOCALE, {
    minimumFractionDigits: 0,
    maximumFractionDigits,
  })

  const prefix = withPrefix ? 'Rp ' : ''
  return `${isNegative ? '-' : ''}${prefix}${formattedNumber}`
}

/**
 * Alias for formatRupiah — ensures legacy formatCurrency() calls
 * render in Indonesian Rupiah (IDR) instead of USD.
 */
export function formatCurrency(
  amount?: number | string | null,
  options?: FormatRupiahOptions
): string {
  return formatRupiah(amount, options)
}

/**
 * Parse a formatted Rupiah string (e.g., "Rp 1.500.000") back to a number.
 */
export function parseRupiah(input: string | number | null | undefined): number {
  if (typeof input === 'number') return Number.isFinite(input) ? input : 0
  if (!input) return 0
  const cleaned = String(input)
    .replace(/Rp/gi, '')
    .replace(/\s+/g, '')
    .replace(/\./g, '')
    .replace(/,/g, '.')
    .replace(/[^0-9.-]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * Format raw input digits with Indonesian thousand separators for form inputs.
 */
export function formatRupiahInput(value: string | number | null | undefined): string {
  const num = parseRupiah(value)
  if (!num && value === '') return ''
  return Math.round(num).toLocaleString(DEFAULT_LOCALE)
}
