import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function OnboardingPage() {
  return (
    <ScreenPlaceholder
      title="Set up your profile"
      purpose="Your name and the bank account people pay you into."
      requirements={['FR-02']}
      calls={['update_my_profile', 'add_bank_account', 'set_receiving_account']}
    />
  )
}
