import type { AjoCircle, Kobo, LedgerTransaction } from '../types/ajo'
import { addKobo, toKobo } from './money'

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function formatPlainNaira(kobo: Kobo): string {
  return (kobo / 100).toFixed(2)
}

export function exportRoomLedgerCsv(
  circle: AjoCircle,
  transactions: LedgerTransaction[]
): void {
  const confirmedTotal = transactions.reduce<Kobo>(
    (acc, tx) => (tx.status === 'confirmed' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  const pendingTotal = transactions.reduce<Kobo>(
    (acc, tx) => (tx.status === 'pending' ? addKobo(acc, tx.amountKobo) : acc),
    toKobo(0)
  )

  const summaryRows = [
    ['Room Name', circle.name],
    ['Contribution Rule', circle.contributionMode === 'fixed' ? `Fixed (NGN ${formatPlainNaira(circle.amountKobo)})` : `Minimum (NGN ${formatPlainNaira(circle.amountKobo)})`],
    ['Ledger Visibility', circle.visibility.toUpperCase()],
    ['Confirmed Total (NGN)', formatPlainNaira(confirmedTotal)],
    ['Pending Total (NGN)', formatPlainNaira(pendingTotal)],
    ['Exported At', new Date().toLocaleString('en-NG')],
    [],
    ['Transaction ID', 'Member', 'Type', 'Note / Reference', 'Date', 'Status', 'Amount (NGN)', 'Exact Kobo'],
  ]

  const txRows = transactions.map((tx) => [
    tx.id,
    tx.memberName,
    tx.type === 'payout' ? 'Incoming (Payout)' : 'Outgoing (Contribution)',
    tx.note ?? '',
    tx.date,
    tx.status.toUpperCase(),
    formatPlainNaira(tx.amountKobo),
    String(tx.amountKobo),
  ])

  const csvContent = [...summaryRows, ...txRows]
    .map((row) => row.map((cell) => escapeCsvCell(cell)).join(','))
    .join('\n')

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)

  const slug = circle.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', `${slug || 'ajo-room'}-ledger.csv`)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}