import { ThemeSelector } from '../theme/ThemeToggle'
import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function ProfilePage() {
  return (
    <ScreenPlaceholder
      title="Profile"
      purpose="Your details, bank accounts and notifications."
      requirements={['FR-03', 'FR-29']}
      calls={['update_my_profile', 'add_bank_account', 'deactivate_bank_account', 'mark_notifications_read']}
    >
      <section className="flex flex-col gap-4 rounded-2xl border border-border p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Appearance</h2>
          <p className="mt-1 text-sm text-ink-muted">System follows your phone or computer setting.</p>
        </div>
        <ThemeSelector />
      </section>
    </ScreenPlaceholder>
  )
}
