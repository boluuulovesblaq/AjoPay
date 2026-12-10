import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useDashboard } from '../api/dashboard'
import { HoldingCard, SavingCard } from '../components/groups/GroupCards'
import { formatShortDate } from '../lib/dates'

/** Every group I save in, hold for, or have asked to join. Data: get_my_dashboard. */
export default function GroupsPage() {
  const { data, isPending, error, refetch } = useDashboard()

  return (
    <section className="flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Groups</h1>
          <p className="mt-2 text-ink-muted">Every group you save in or hold money for.</p>
        </div>
        <Link to="/groups/new" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85">
          <span aria-hidden>+</span> New group
        </Link>
      </header>

      {isPending ? (
        <div className="grid gap-3 md:grid-cols-2" role="status" aria-label="Loading your groups">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-36 animate-pulse rounded-2xl bg-surface" />)}
        </div>
      ) : error ? (
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-danger/30 bg-danger/5 p-6">
          <p className="font-semibold">We couldn't load your groups</p>
          <button type="button" onClick={() => refetch()} className="h-11 rounded-xl bg-primary px-5 text-sm font-medium text-on-primary">Try again</button>
        </div>
      ) : data.saving.length + data.holding.length + data.pending_groups.length === 0 ? (
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-border p-8">
          <p className="text-ink-muted">You're not in any group yet. Start one, or use the + button to join with a code.</p>
        </div>
      ) : (
        <>
          {data.holding.length > 0 && (
            <Section title="Saving with me" count={data.holding.length}>
              {data.holding.map((g) => <HoldingCard key={g.group_id} g={g} />)}
            </Section>
          )}
          {data.saving.length > 0 && (
            <Section title="I'm saving" count={data.saving.length}>
              {data.saving.map((g) => <SavingCard key={g.group_id} g={g} />)}
            </Section>
          )}
          {data.pending_groups.length > 0 && (
            <Section title="Waiting for approval" count={data.pending_groups.length}>
              {data.pending_groups.map((p) => (
                <li key={p.member_id} className="rounded-2xl border border-dashed border-border p-5">
                  <p className="font-semibold">{p.name}</p>
                  <p className="mt-1 text-sm text-ink-muted">Asked to join {formatShortDate(p.requested_at)}. The organizer will let you in.</p>
                </li>
              ))}
            </Section>
          )}
        </>
      )}
    </section>
  )
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold text-ink-muted">
        {title} <span className="amount">({count})</span>
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">{children}</ul>
    </div>
  )
}
