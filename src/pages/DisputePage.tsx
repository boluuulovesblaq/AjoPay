import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function DisputePage() {
  return (
    <ScreenPlaceholder
      title="Dispute"
      purpose="Raise a dispute with a reason, or resolve one as organizer."
      requirements={['FR-24']}
      calls={['raise_dispute', 'resolve_dispute']}
    />
  )
}
