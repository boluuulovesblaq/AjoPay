import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function GroupSettingsPage() {
  return (
    <ScreenPlaceholder
      title="Group settings"
      purpose="Visibility, join link, scramble interval, use limits and join approvals."
      requirements={['FR-08', 'FR-10', 'FR-11']}
      calls={['update_group_details', 'update_group_visibility', 'get_invite_code', 'regenerate_invite_code', 'set_member_status', 'cancel_group']}
    />
  )
}
