import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function CreateGroupPage() {
  return (
    <ScreenPlaceholder
      title="Create a group"
      purpose="Pick a template, adjust the settings, set the schedule."
      requirements={['FR-04', 'FR-05', 'FR-06', 'FR-07', 'FR-08']}
      calls={['create_group', 'set_payout_positions', 'start_group']}
    />
  )
}
