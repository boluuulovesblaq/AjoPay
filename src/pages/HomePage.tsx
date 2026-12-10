import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'
import { StatusBadge, type Status } from '../components/ui/StatusBadge'
import { useAuth } from '../auth/AuthProvider'
import { useDashboard, type Dashboard } from '../api/dashboard'
import { HoldingCard, SavingCard } from '../components/groups/GroupCards'
import { formatShortDate as formatDate } from '../lib/dates'

const buttonClass = 'inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85'

export default function HomePage() {
  const { data, isPending, error, refetch } = useDashboard()

  if (isPending) return <HomeSkeleton />
  if (error) {
    return (
      <section className="flex flex-col items-start gap-4 rounded-2xl border border-danger/30 bg-danger/5 p-6">
        <h1 className="text-xl font-semibold">We couldn't load your groups</h1>
        <p className="text-sm text-ink-muted">Check your connection and try again.</p>
        <button type="button" onClick={() => refetch()} className={buttonClass}>Try again</button>
      </section>
    )
  }
  return <HomeContent data={data} />
}

function HomeContent({ data }: { data: Dashboard }) {
  const { user } = useAuth()
  const [tab, setTab] = useState<'saving' | 'holding'>(data.saving.length === 0 && data.holding.length > 0 ? 'holding' : 'saving')
  const t = data.totals
  const actionCount = t.to_pay_count + t.to_confirm_count + t.open_dispute_count
  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0]

  return (
    <section className="flex flex-col gap-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{firstName ? `Hi, ${firstName}` : 'Home'}</h1>
        <p className="mt-2 text-ink-muted">Everything you save in or hold for, in one place.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-inverse p-5 text-on-inverse ring-1 ring-border">
          <p className="text-sm text-on-inverse/60">I've paid in</p>
          <Money kobo={t.paid_kobo} className="mt-2 block text-3xl font-semibold" />
          <p className="mt-1 text-xs text-on-inverse/50">
            across {data.saving.length} {data.saving.length === 1 ? 'group' : 'groups'}
            {(t.owed_kobo ?? 0) > 0 && <> · <Money kobo={t.owed_kobo} /> due now</>}
          </p>
        </div>
        <div className="rounded-2xl border border-border p-5">
          <p className="text-sm text-ink-muted">Held for others</p>
          <Money kobo={t.held_kobo} className="mt-2 block text-3xl font-semibold" />
          <p className="mt-1 text-xs text-ink-muted">
            {(t.awaiting_kobo ?? 0) > 0 ? <><Money kobo={t.awaiting_kobo} /> awaiting your confirmation</> : `in ${data.holding.length} ${data.holding.length === 1 ? 'group' : 'groups'}`}
          </p>
        </div>
        <div className={cn('rounded-2xl border p-5', actionCount > 0 ? 'border-accent/40 bg-accent/5' : 'border-border')}>
          <p className="text-sm text-ink-muted">Action needed</p>
          <p className="amount mt-2 text-3xl font-semibold">{actionCount}</p>
          <p className="mt-1 text-xs text-ink-muted">payments to make, confirm or settle</p>
        </div>
      </div>

      <ActionList data={data} />

      <div>
        <div role="tablist" aria-label="Groups" className="flex gap-6 border-b border-border">
          {([['saving', "I'm saving", data.saving.length], ['holding', 'Saving with me', data.holding.length]] as const).map(([id, label, count]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={cn('relative pb-3 text-sm font-medium', tab === id ? 'text-ink' : 'text-ink-muted hover:text-ink')}
            >
              {label} <span className="amount text-ink-muted">({count})</span>
              {tab === id && <motion.span layoutId="home-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>

        <div role="tabpanel" className="mt-4">
          {tab === 'saving' ? (
            data.saving.length ? (
              <ul className="grid gap-3 md:grid-cols-2">{data.saving.map((g) => <SavingCard key={g.group_id} g={g} />)}</ul>
            ) : (
              <EmptyTab text="You're not saving in any group yet. Open a join link from an organizer, or start your own group." />
            )
          ) : data.holding.length ? (
            <ul className="grid gap-3 md:grid-cols-2">{data.holding.map((g) => <HoldingCard key={g.group_id} g={g} />)}</ul>
          ) : (
            <EmptyTab text="You don't hold money for any group yet." />
          )}
        </div>
      </div>

      {data.pending_groups.length > 0 && (
        <div className="rounded-2xl border border-border p-5">
          <h2 className="text-sm font-semibold">Waiting for approval</h2>
          <ul className="mt-2 space-y-1 text-sm text-ink-muted">
            {data.pending_groups.map((p) => (
              <li key={p.member_id}>{p.name} · asked {formatDate(p.requested_at)}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function ActionList({ data }: { data: Dashboard }) {
  const rows = [
    ...data.to_confirm.map((c) => ({
      key: `c-${c.transaction_id}`,
      to: `/transactions/${c.transaction_id}/confirm`,
      title: `Confirm ${c.is_guest ? 'guest payment' : c.type === 'contribution' ? 'payment' : c.type} from ${c.payer_name ?? 'someone'}`,
      sub: `${c.group_name} · claimed ${formatDate(c.claimed_at)} · ref ${c.reference_code}`,
      amount: c.amount_kobo,
      status: 'claimed' as Status,
      cta: 'Review',
    })),
    ...data.to_pay.map((p) => ({
      key: `p-${p.obligation_id}`,
      to: `/groups/${p.group_id}/pay?obligation=${p.obligation_id}`,
      title: p.payee?.name ? `Pay ${p.payee.name}` : `Pay into ${p.group_name}`,
      sub: `${p.group_name} · round ${p.cycle_number} · due ${formatDate(p.due_date)}`,
      amount: p.amount_kobo,
      status: p.state as Status,
      cta: 'Pay',
    })),
    ...data.open_disputes.map((d) => ({
      key: `d-${d.dispute_id}`,
      to: `/transactions/${d.transaction_id}/dispute`,
      title: d.raised_by_me ? 'Your dispute is open' : `${d.raised_by_name ?? 'A member'} raised a dispute`,
      sub: `${d.group_name} · ${d.reason}`,
      amount: d.amount_kobo,
      status: 'disputed' as Status,
      cta: d.can_resolve ? 'Resolve' : 'View',
    })),
  ]

  if (rows.length === 0) return null

  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <h2 className="border-b border-border bg-surface px-5 py-3 text-sm font-semibold">Needs your action</h2>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.key}>
            <Link to={r.to} className="flex items-center gap-4 px-5 py-4 transition hover:bg-surface">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.title}</p>
                <p className="truncate text-sm text-ink-muted">{r.sub}</p>
                <StatusBadge status={r.status} className="mt-2" />
              </div>
              <Money kobo={r.amount} className="shrink-0 self-start font-semibold" />
              <span className="hidden text-sm font-medium text-accent-strong sm:inline">{r.cta} →</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

function EmptyTab({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-border p-8">
      <p className="text-ink-muted">{text}</p>
      <Link to="/groups/new" className={buttonClass}>Create a group</Link>
    </div>
  )
}

function HomeSkeleton() {
  return (
    <section className="flex flex-col gap-8" role="status" aria-label="Loading your groups">
      <div className="h-9 w-40 animate-pulse rounded-lg bg-surface" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-surface" />)}
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-surface" />)}
      </div>
    </section>
  )
}
