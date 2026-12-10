import { formatNaira } from '../../lib/money'
import { cn } from '../../lib/cn'
import { useHideAmounts } from '../../privacy/HideAmountsProvider'
import type { Kobo } from '../../types/money'

/** A naira amount. Masked while hide amounts is on, or when the server left the amount out (null). */
export function Money({ kobo, compact, className }: { kobo: Kobo | null; compact?: boolean; className?: string }) {
  const { hidden } = useHideAmounts()
  if (hidden || kobo === null) {
    return (
      <span className={cn('amount', className)} aria-label="Amount hidden">
        ₦••••••
      </span>
    )
  }
  return <span className={cn('amount', className)}>{formatNaira(kobo, { compact })}</span>
}
