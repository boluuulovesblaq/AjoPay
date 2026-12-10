import { formatNaira } from '../../lib/money'
import { cn } from '../../lib/cn'
import { useHideAmounts } from '../../privacy/HideAmountsProvider'
import type { Kobo } from '../../types/money'

export function Money({ kobo, compact, className }: { kobo: Kobo; compact?: boolean; className?: string }) {
  const { hidden } = useHideAmounts()
  if (hidden) {
    return (
      <span className={cn('amount', className)} aria-label="Amount hidden">
        ₦••••••
      </span>
    )
  }
  return <span className={cn('amount', className)}>{formatNaira(kobo, { compact })}</span>
}
