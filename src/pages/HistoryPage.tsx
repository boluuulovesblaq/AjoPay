import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function HistoryPage() {
  return (
    <ScreenPlaceholder
      title="History"
      purpose="Every transaction across your groups, with filters."
      requirements={['FR-30']}
      calls={['transactions (RLS select)']}
    />
  )
}
