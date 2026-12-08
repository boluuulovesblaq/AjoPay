import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function ProfilePage() {
  return (
    <ScreenPlaceholder
      title="Profile"
      purpose="Your details, bank accounts and notifications."
      requirements={['FR-03', 'FR-29']}
      calls={['update_my_profile', 'add_bank_account', 'deactivate_bank_account', 'mark_notifications_read']}
    />
  )
}
