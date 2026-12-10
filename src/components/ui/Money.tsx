import { formatNaira } from '../../lib/money'
import { cn } from '../../lib/cn'
import { useHideAmounts } from '../../privacy/HideAmountsProvider'
import type { Kobo } from '../../types/money'

/**
 * A naira amount. Masked while hide amounts is on, or when the server left the amount out (null).
 * `reveal`: always show it, for screens where the person acts on the amount (paying, confirming).
 */
export function Money({ kobo, compact, reveal, className }: { kobo: Kobo | null; compact?: boolean; reveal?: boolean; className?: string }) {
  const { hidden } = useHideAmounts()
  if ((hidden && !reveal) || kobo === null) {
    return (
      <span className={cn('amount', className)} aria-label="Amount hidden">
        ₦••••••
      </span>
    )
  }
  return <span className={cn('amount', className)}>{formatNaira(kobo, { compact })}</span>
}
