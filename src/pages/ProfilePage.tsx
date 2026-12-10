import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ThemeSelector } from '../theme/ThemeToggle'
import { useAuth } from '../auth/AuthProvider'
import { useDashboard } from '../api/dashboard'
import { useMyBankAccounts } from '../api/bankAccounts'
import { AddBankAccount } from '../components/bank/AddBankAccount'
import { VerifiedBadge } from '../components/bank/VerifiedBadge'
import { Button } from '../components/ui/Button'

/**
 * Profile and settings. On phones this is one page reached from the Profile tab;
 * on bigger screens the sidebar links straight to each section (#bank-accounts, ...).
 * Still to build: update_my_profile, deactivate_bank_account.
 */
export default function ProfilePage() {
  const { user, signOut } = useAuth()
  const { data } = useDashboard()
  const { hash } = useLocation()
  const name = (user?.user_metadata?.full_name as string | undefined) ?? ''

  useEffect(() => {
    if (!hash) return
    document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])

  return (
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Profile</h1>
        <p className="mt-2 text-ink-muted">Your details, bank accounts, notifications and settings.</p>
      </header>

      <Panel id="details" title="My details" soon>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-ink-muted">Name</dt>
            <dd className="font-medium">{name || 'Not set yet'}</dd>
          </div>
          <div>
            <dt className="text-ink-muted">Email</dt>
            <dd className="font-medium">{user?.email}</dd>
          </div>
        </dl>
      </Panel>

      <Panel id="bank-accounts" title="Bank accounts">
        <BankAccounts />
      </Panel>

      <Panel id="notifications" title="Notifications">
        <Link to="/notifications" className="flex items-center justify-between gap-3 rounded-xl text-sm hover:text-ink">
          <span className="text-ink-muted">
            {data?.unread_notifications ? `You have ${data.unread_notifications} unread.` : 'No unread notifications.'}
          </span>
          <span className="font-medium text-accent-strong">Open →</span>
        </Link>
      </Panel>

      <Panel id="appearance" title="Appearance">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">System follows your phone or computer setting.</p>
          <ThemeSelector />
        </div>
      </Panel>

      <Panel id="sign-out" title="Signed in">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-ink-muted">{user?.email}</p>
          <button type="button" onClick={signOut} className="h-11 rounded-xl border border-border px-5 text-sm font-medium hover:bg-surface">
            Sign out
          </button>
        </div>
      </Panel>
    </section>
  )
}

function Panel({ id, title, soon, children }: { id: string; title: string; soon?: boolean; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl border border-border p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        {soon && (
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            Editing coming next
          </span>
        )}
      </div>
      {children}
    </section>
  )
}

function BankAccounts() {
  const { data, isPending } = useMyBankAccounts()
  const [adding, setAdding] = useState(false)
  const [justSaved, setJustSaved] = useState<string | null>(null)

  if (isPending) return <div className="h-16 animate-pulse rounded-xl bg-surface" />
  const accounts = data ?? []

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-muted">The accounts people pay you into when you hold money or receive a payout.</p>
      {accounts.length > 0 && (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {accounts.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium">
                  {a.bank_name} · <span className="amount">{a.account_number}</span>
                </p>
                <p className="text-sm text-ink-muted">{a.account_name}</p>
              </div>
              <VerifiedBadge verified={Boolean(a.verified_at)} />
            </li>
          ))}
        </ul>
      )}
      {justSaved && !adding && <p role="status" className="text-sm text-success">{justSaved} saved.</p>}
      {adding ? (
        <AddBankAccount
          onSaved={(acc) => {
            setAdding(false)
            setJustSaved(`${acc.bank_name} account`)
          }}
          onCancel={() => setAdding(false)}
        />
      ) : accounts.length < 5 ? (
        <Button variant="secondary" className="self-start" onClick={() => setAdding(true)}>
          + Add bank account
        </Button>
      ) : (
        <p className="text-sm text-ink-muted">You have 5 accounts, the most allowed.</p>
      )}
    </div>
  )
}
