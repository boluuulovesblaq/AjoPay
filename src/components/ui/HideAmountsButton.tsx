import { useHideAmounts } from '../../privacy/HideAmountsProvider'
import { cn } from '../../lib/cn'
import { ICON_BUTTON } from './iconButton'

const EYE = 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'
const EYE_OFF =
  'M17.94 17.94A10.1 10.1 0 0 1 12 19c-6.5 0-10-7-10-7a18.4 18.4 0 0 1 5.06-5.94M9.9 4.24A9.1 9.1 0 0 1 12 4c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12a3 3 0 1 1-4.24-4.24M2 2l20 20'

/** Eye button: shows or hides every naira amount in the app. */
export function HideAmountsButton({ className }: { className?: string }) {
  const { hidden, toggle } = useHideAmounts()
  const label = hidden ? 'Show amounts' : 'Hide amounts'
  return (
    <button type="button" onClick={toggle} aria-pressed={hidden} aria-label={label} title={label} className={cn(ICON_BUTTON, className)}>
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={hidden ? EYE_OFF : EYE} />
      </svg>
    </button>
  )
}
