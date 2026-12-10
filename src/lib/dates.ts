const shortDate = new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short' })

/** "14 Dec". */
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso))

const time = new Intl.DateTimeFormat('en-NG', { hour: 'numeric', minute: '2-digit' })

/** "Just now", "5 min ago", "3 h ago", "Yesterday", then "14 Dec". */
export function formatWhen(iso: string, now = Date.now()): string {
  const then = new Date(iso)
  const mins = Math.round((now - then.getTime()) / 60_000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  if (mins < 60 * 12) return `${Math.round(mins / 60)} h ago`
  const today = new Date(now)
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  if (then.toDateString() === today.toDateString()) return `Today, ${time.format(then)}`
  if (then.toDateString() === yesterday.toDateString()) return `Yesterday, ${time.format(then)}`
  return formatShortDate(iso)
}
