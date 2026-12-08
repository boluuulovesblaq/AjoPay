import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function ReviewQueuePage() {
  return (
    <ScreenPlaceholder
      title="Review queue"
      purpose="Each claim beside its screenshot, with one-tap confirm or reject."
      requirements={['FR-23']}
      calls={['confirm_transaction', 'reject_transaction']}
    />
  )
}
