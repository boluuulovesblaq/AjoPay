import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function GroupDetailPage() {
  return (
    <ScreenPlaceholder
      title="Group"
      purpose="Rotation grid, balances list or project progress, with Held and Awaiting confirmation."
      requirements={['FR-26', 'FR-27']}
      calls={['get_group_overview']}
    />
  )
}
