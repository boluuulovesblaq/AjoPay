import { formatNaira } from '../../lib/money'
import { cn } from '../../lib/cn'
import type { Kobo } from '../../types/money'

export function Money({ kobo, compact, className }: { kobo: Kobo; compact?: boolean; className?: string }) {
  return <span className={cn('amount', className)}>{formatNaira(kobo, { compact })}</span>
}
