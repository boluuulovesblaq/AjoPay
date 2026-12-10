import { useId, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import type { ToConfirm } from '../../api/dashboard'
import {
  startErrorMessage,
  useSetPayoutOrder,
  useStartGroup,
  type Activity,
  type Cycle,
  type GroupOverview,
  type OverviewMember,
} from '../../api/groupOverview'
import { formatShortDate, formatWhen } from '../../lib/dates'
import { cn } from '../../lib/cn'
import { Money } from '../ui/Money'
import { Button } from '../ui/Button'
import { StatusBadge, type Status } from '../ui/StatusBadge'

const FREQUENCY: Record<string, string> = { daily: 'every day', weekly: 'every week', biweekly: 'every 2 weeks', monthly: 'every month', once: 'once' }

const nameOf = (m: { name: string | null; is_me: boolean }) => (m.is_me ? 'You' : (m.name ?? 'A member'))

function Section({ title, aside, children, className }: { title: string; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('flex flex-col gap-4 rounded-2xl border border-border p-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

/** Member states that map onto the shared badge; the rest get their own wording. */
function MemberBadge({ state }: { state: string }) {
  if (state === 'up_to_date' || state === 'contributed')
    return <span className="inline-flex items-center rounded-full border border-success/20 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">{state === 'up_to_date' ? 'Up to date' : 'Contributed'}</span>
  if (state === 'none') return null
  return <StatusBadge status={state as Status} />
}

/* ---------------------------------------------------------------- money summary */

/** Holder groups: Held and Awaiting confirmation, which every member sees (HANDOFF rules). */
export function MoneySummary({ o }: { o: GroupOverview }) {
  const t = o.totals
  if (!t) return null
  const project = o.group.payout_mode === 'project'
  const target = t.target_kobo ?? o.group.target_kobo
  const pct = target && t.held_kobo !== null ? Math.min(100, Math.round(((t.held_kobo + (t.spent_kobo ?? 0)) / target) * 100)) : null

  return (
    <section className="grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl border border-border p-5">
        <p className="text-sm text-ink-muted">Held{o.holder ? <> by {nameOf(o.holder)}</> : null}</p>
        <Money kobo={t.held_kobo} className="mt-1 block text-3xl font-bold tracking-tight" />
        {project && target ? (
          <div className="mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct ?? undefined} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to target">
              <motion.div className="h-full rounded-full bg-accent" initial={{ width: 0 }} animate={{ width: `${pct ?? 0}%` }} transition={{ duration: 0.6 }} />
            </div>
            <p className="mt-1.5 text-xs text-ink-muted">
              {pct !== null ? `${pct}% of ` : 'Target '}
              <Money kobo={target} />
            </p>
          </div>
        ) : null}
        {project && t.spent_kobo ? (
          <p className="mt-2 text-xs text-ink-muted">
            <Money kobo={t.spent_kobo} /> spent so far
          </p>
        ) : null}
      </div>
      <div className="rounded-2xl border border-border p-5">
        <p className="text-sm text-ink-muted">Awaiting confirmation</p>
        <Money kobo={t.awaiting_kobo} className={cn('mt-1 block text-3xl font-bold tracking-tight', t.awaiting_count > 0 && 'text-pending')} />
        <p className="mt-1 text-xs text-ink-muted">
          {t.awaiting_count === 0 ? 'Nothing waiting' : `${t.awaiting_count} payment${t.awaiting_count === 1 ? '' : 's'} not confirmed yet`}
          {t.disputed_count ? ` · ${t.disputed_count} in dispute` : ''}
        </p>
      </div>
      {t.shortfall_kobo ? (
        <p role="alert" className="rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm sm:col-span-2">
          <span className="font-semibold text-danger">
            Shortfall <Money kobo={t.shortfall_kobo} />
          </span>
          <span className="text-ink-muted"> · money was spent that later turned out unpaid.</span>
        </p>
      ) : null}
    </section>
  )
}

/* ---------------------------------------------------------------- what needs me */

export function NeedsYou({ o, toConfirm }: { o: GroupOverview; toConfirm: ToConfirm[] }) {
  const next = o.me.contributes && o.group.status === 'active' ? o.me.next_obligation : null
  const payable = next && ['scheduled', 'due', 'overdue'].includes(next.state)
  if (!toConfirm.length && !next) return null

  return (
    <Section title="Your part">
      {toConfirm.length > 0 && (
        <ul className="flex flex-col gap-2">
          {toConfirm.map((c) => (
            <li key={c.transaction_id}>
              <Link
                to={`/transactions/${c.transaction_id}/confirm`}
                className="flex items-center justify-between gap-3 rounded-xl border border-pending/30 bg-pending/5 px-4 py-3 transition hover:bg-pending/10"
              >
                <span className="min-w-0 text-sm">
                  <span className="font-semibold">{c.is_anonymous ? 'An anonymous member' : (c.payer_name ?? 'A member')}</span> says they{' '}
                  {c.type === 'contribution' ? 'sent you' : 'paid you out'} <Money kobo={c.amount_kobo} reveal className="font-semibold" />
                </span>
                <span className="shrink-0 text-sm font-medium text-pending">Confirm →</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {next && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-medium">
              Round {next.cycle_number}
              {next.payee ? <> · pay {next.payee.name ?? 'this round’s collector'}</> : null}
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-ink-muted">
              <Money kobo={next.amount_kobo} /> due {formatShortDate(next.due_date)} <StatusBadge status={next.state as Status} />
            </p>
          </div>
          {payable && (
            <Link
              to={`/groups/${o.group.id}/pay?obligation=${next.obligation_id}`}
              className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary/85"
            >
              Pay now
            </Link>
          )}
        </div>
      )}
      {o.group.payout_mode === 'individual' && o.me.balance_kobo !== undefined && (
        <p className="text-sm text-ink-muted">
          Your balance: <Money kobo={o.me.balance_kobo ?? null} className="font-semibold text-ink" />
        </p>
      )}
    </Section>
  )
}

/* ---------------------------------------------------------------- rotation */

const PAYOUT_LABEL: Record<Cycle['payout_state'], { text: string; className: string }> = {
  upcoming: { text: 'Upcoming', className: 'text-ink-muted' },
  collecting: { text: 'Collecting', className: 'text-ink' },
  pending: { text: 'Payout due', className: 'text-ink' },
  sent: { text: 'Payout sent', className: 'text-pending' },
  received: { text: 'Collected', className: 'text-success' },
  disputed: { text: 'Disputed', className: 'text-danger' },
}

export function Rotation({ o }: { o: GroupOverview }) {
  const current = o.cycles.find((c) => c.payout_state !== 'received' && c.payout_state !== 'upcoming') ?? o.cycles.find((c) => c.payout_state === 'upcoming')
  return (
    <Section title="Rounds" aside={<span className="text-sm text-ink-muted">{FREQUENCY[o.group.frequency] ?? o.group.frequency}</span>}>
      <ol className="flex flex-col gap-2">
        {o.cycles.map((c) => {
          // holder groups report 'pending' from the due date on; until everyone has paid it's still collecting
          const label = PAYOUT_LABEL[c.payout_state === 'pending' && c.paid_count < c.expected_count ? 'collecting' : c.payout_state]
          const isCurrent = c.cycle_id === current?.cycle_id
          return (
            <li key={c.cycle_id} className={cn('rounded-xl border p-4', isCurrent ? 'border-ink/30' : 'border-border')}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      'amount grid size-8 place-items-center rounded-full text-xs font-semibold',
                      c.payout_state === 'received' ? 'bg-success/10 text-success' : isCurrent ? 'bg-primary text-on-primary' : 'bg-surface text-ink-muted',
                    )}
                    aria-hidden
                  >
                    {c.number}
                  </span>
                  <div>
                    <p className="font-medium">
                      {c.recipient ? (c.recipient.is_me ? 'Your turn' : `${c.recipient.name ?? 'A member'} collects`) : `Round ${c.number}`}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {formatShortDate(c.due_date)} · {c.paid_count} of {c.expected_count} paid
                      {c.collected_kobo !== null && c.expected_kobo !== null ? (
                        <>
                          {' '}· <Money kobo={c.collected_kobo} /> of <Money kobo={c.expected_kobo} />
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>
                <span className={cn('text-sm font-medium', label.className)}>{label.text}</span>
              </div>
              {c.cells && c.cells.length > 0 && (isCurrent || c.cells.some((x) => x.is_me)) && (
                <ul className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
                  {c.cells.map((cell) => (
                    <li key={cell.member_id} className="flex items-center gap-1.5 rounded-full bg-surface py-1 pr-1 pl-3 text-xs">
                      <span className={cn(cell.is_me && 'font-semibold')}>{nameOf(cell)}</span>
                      <MemberBadge state={cell.state} />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ol>
    </Section>
  )
}

/* ---------------------------------------------------------------- members */

export function Members({ o }: { o: GroupOverview }) {
  const showMoney = o.group.payout_mode !== 'rotating'
  return (
    <Section title="Members" aside={<span className="text-sm text-ink-muted">{o.group.member_count}</span>}>
      <ul className="divide-y divide-border">
        {o.members.map((m: OverviewMember) => (
          <li key={m.member_id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-sm font-semibold" aria-hidden>
                {(m.is_me ? 'Y' : (m.name ?? '?')).charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className={cn('truncate font-medium', m.is_me && 'font-semibold')}>{nameOf(m)}</p>
                <p className="text-xs text-ink-muted">
                  {[m.is_organizer && 'Organizer', m.is_holder && 'Holds the money', m.payout_position && `Collects round ${m.payout_position}`]
                    .filter(Boolean)
                    .join(' · ') || 'Member'}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-end gap-1">
              {showMoney && m.balance_kobo !== undefined && <Money kobo={m.balance_kobo ?? null} className="text-sm font-semibold" />}
              {o.group.status === 'active' && <MemberBadge state={m.state} />}
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}

/* ---------------------------------------------------------------- activity */

const ACTIVITY_STATUS: Record<string, Status> = { claimed: 'claimed', confirmed: 'confirmed', rejected: 'rejected', disputed: 'disputed', reversed: 'reversed' }

function describe(a: Activity): ReactNode {
  const payer = a.payer_name ?? (a.is_guest ? 'A guest' : 'A member')
  const to = a.recipient_name ?? 'a member'
  switch (a.type) {
    case 'contribution':
      return <>{payer} paid {to}</>
    case 'payout':
    case 'withdrawal':
      return <>Paid out to {to}</>
    case 'expense':
      return <>Spent{a.note ? <>: {a.note}</> : null}</>
    case 'reversal':
      return <>Reversal</>
    default:
      return <>{payer} → {to}</>
  }
}

export function RecentActivity({ o }: { o: GroupOverview }) {
  const items = o.activity ?? []
  return (
    <Section title="Recent activity">
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">No payments yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.slice(0, 10).map((a) => (
            <li key={a.transaction_id} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
              <div className="min-w-0 text-sm">
                <p className="truncate">{describe(a)}</p>
                <p className="text-xs text-ink-muted">
                  {formatWhen(a.confirmed_at ?? a.claimed_at)} · <span className="amount font-mono">{a.reference_code}</span>
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Money kobo={a.amount_kobo} className="text-sm font-semibold" />
                <StatusBadge status={a.self_recorded && a.status === 'confirmed' ? 'self_recorded' : (ACTIVITY_STATUS[a.status] ?? 'claimed')} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  )
}

/* ---------------------------------------------------------------- not started */

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date()) // YYYY-MM-DD

/** Before the group starts: who has joined, and for the organizer, the payout order and the Start button. */
export function NotStarted({ o }: { o: GroupOverview }) {
  const rotating = o.group.payout_mode === 'rotating'
  const payers = o.members.filter((m) => m.contributes)
  const canStart = o.me.is_organizer

  return (
    <Section title={canStart ? 'Start the group' : 'Waiting to start'}>
      {!canStart ? (
        <p className="text-sm text-ink-muted">
          The organizer will start {o.group.name} once everyone has joined. You’ll get a notification, and your first payment will show here.
        </p>
      ) : (
        <StartForm o={o} rotating={rotating} payers={payers} />
      )}
    </Section>
  )
}

function StartForm({ o, rotating, payers }: { o: GroupOverview; rotating: boolean; payers: OverviewMember[] }) {
  const start = useStartGroup()
  const setOrder = useSetPayoutOrder()
  const [date, setDate] = useState(today())
  const dateId = useId()
  // the order shown: saved positions first (manual), else join order
  const [order, setOrder_] = useState<string[]>(() =>
    [...payers].sort((a, b) => (a.payout_position ?? 1e9) - (b.payout_position ?? 1e9)).map((m) => m.member_id),
  )
  const [orderTouched, setOrderTouched] = useState(false)
  const byId = new Map(payers.map((m) => [m.member_id, m]))
  const tooFew = rotating && payers.length < 2
  const manual = o.group.payout_order === 'manual'

  function move(i: number, d: -1 | 1) {
    const next = [...order]
    ;[next[i], next[i + d]] = [next[i + d], next[i]]
    setOrder_(next)
    setOrderTouched(true)
  }

  async function begin() {
    // save a custom order first (also needed when the group was created with "manual")
    if (rotating && (orderTouched || manual)) await setOrder.mutateAsync({ groupId: o.group.id, memberIds: order })
    await start.mutateAsync({ groupId: o.group.id, startDate: date })
  }

  const error = start.error ?? setOrder.error
  const busy = start.isPending || setOrder.isPending
  const orderNote = rotating
    ? orderTouched || manual
      ? 'Members collect in this order.'
      : o.group.payout_order === 'random'
        ? 'The order will be drawn at random when you start. Move people to set it yourself.'
        : 'Members collect in the order they joined. Move people to change it.'
    : null

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-ink-muted">
        {o.group.member_count} member{o.group.member_count === 1 ? '' : 's'} so far.{' '}
        {rotating
          ? 'Starting creates one round per member and tells everyone what to pay and when. Nobody can join after that.'
          : 'Starting opens payments and tells every member.'}
      </p>

      {rotating && (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">Payout order</p>
          <ol className="flex flex-col gap-1.5">
            {order.map((id, i) => {
              const m = byId.get(id)
              if (!m) return null
              return (
                <motion.li layout key={id} className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
                  <span className="flex items-center gap-3 text-sm">
                    <span className="amount grid size-6 place-items-center rounded-full bg-surface text-xs font-semibold" aria-hidden>{i + 1}</span>
                    <span className={cn(m.is_me && 'font-semibold')}>{nameOf(m)}</span>
                  </span>
                  <span className="flex gap-1">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0 || busy} aria-label={`Move ${nameOf(m)} earlier`} className="grid size-8 place-items-center rounded-lg border border-border text-sm transition hover:bg-surface disabled:opacity-30">↑</button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === order.length - 1 || busy} aria-label={`Move ${nameOf(m)} later`} className="grid size-8 place-items-center rounded-lg border border-border text-sm transition hover:bg-surface disabled:opacity-30">↓</button>
                  </span>
                </motion.li>
              )
            })}
          </ol>
          {orderNote && <p className="text-xs text-ink-muted">{orderNote}</p>}
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={dateId} className="text-sm font-medium">{rotating ? 'First round is due on' : 'Start date'}</label>
        <input
          id={dateId}
          type="date"
          value={date}
          min={today()}
          onChange={(e) => setDate(e.target.value)}
          className="h-11 w-full max-w-xs rounded-xl border border-border bg-background px-3 text-ink focus:border-ink focus:outline-none"
        />
      </div>

      {tooFew && <p className="text-sm text-ink-muted">You need at least 2 members to start. Share the join link above.</p>}
      {error && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {startErrorMessage(error)}
        </p>
      )}

      <Button size="lg" onClick={begin} loading={busy} disabled={tooFew || !date}>
        Start {o.group.name}
      </Button>
    </div>
  )
}
