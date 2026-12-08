import type { Kobo } from '../types/money'

const NAIRA_INPUT = /^\s*₦?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*$/

/**
 * Parse what a user typed ("10,000", "₦2500.5") into kobo without float arithmetic.
 * Returns null for anything that is not a valid non-negative naira amount.
 */
export function parseNairaToKobo(input: string): Kobo | null {
  const match = NAIRA_INPUT.exec(input)
  if (!match) return null
  const naira = match[1].replaceAll(',', '')
  const kobo = (match[2] ?? '').padEnd(2, '0')
  const value = Number(naira) * 100 + Number(kobo)
  return Number.isSafeInteger(value) ? (value as Kobo) : null
}

/** Database values arrive as numbers (or strings for very large bigints). */
export function asKobo(value: number | string): Kobo {
  const n = typeof value === 'string' ? Number(value) : value
  if (!Number.isSafeInteger(n)) throw new Error(`Invalid kobo amount: ${value}`)
  return n as Kobo
}

export function formatNaira(kobo: Kobo, { compact = false } = {}): string {
  const naira = kobo / 100 // display only; never stored or summed
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    notation: compact && Math.abs(naira) >= 1_000 ? 'compact' : 'standard',
    minimumFractionDigits: kobo % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(naira)
}
