import type { Kobo } from '../types/ajo'

export function toKobo(nairaAmount: number): Kobo {
  if (!Number.isFinite(nairaAmount)) {
    throw new Error(`Invalid monetary amount: ${nairaAmount}`)
  }
  return Math.round(nairaAmount * 100) as Kobo
}

export function addKobo(a: Kobo, b: Kobo): Kobo {
  return (a + b) as Kobo
}

export function multiplyKobo(amount: Kobo, factor: number): Kobo {
  return Math.round(amount * factor) as Kobo
}

export function formatNaira(kobo: Kobo, compact = false): string {
  const naira = kobo / 100
  if (compact && Math.abs(naira) >= 1_000) {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(naira)
  }

  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: kobo % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(naira)
}