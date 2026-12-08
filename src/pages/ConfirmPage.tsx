import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function ConfirmPage() {
  return (
    <ScreenPlaceholder
      title="Confirm payment"
      purpose="Someone says they sent you money: mark it received, reject it, or dispute it."
      requirements={['FR-16']}
      calls={['confirm_transaction', 'reject_transaction', 'raise_dispute']}
    />
  )
}
