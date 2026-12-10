import { Link } from 'react-router-dom'
import { Money } from '../ui/Money'
import { StatusBadge, type Status } from '../ui/StatusBadge'
import { formatShortDate } from '../../lib/dates'
import type { GroupTemplate, HoldingGroup, MemberState, SavingGroup } from '../../api/dashboard'

export const TEMPLATE_LABEL: Record<GroupTemplate, string> = {
  ajo_p2p: 'Ajo circle',
  managed_ajo: 'Managed ajo',
  group_savings: 'Group savings',
  project_fund: 'Project fund',
  quick_collection: 'Collection',
}

const formatDate = formatShortDate

const MEMBER_STATE: Record<MemberState, { label: string; status?: Status }> = {
  scheduled: { label: 'Scheduled', status: 'scheduled' },
  due: { label: 'Due', status: 'due' },
  overdue: { label: 'Overdue', status: 'overdue' },
  claimed: { label: 'Awaiting confirmation', status: 'claimed' },
  disputed: { label: 'Disputed', status: 'disputed' },
  paid: { label: 'Paid', status: 'paid' },
  waived: { label: 'Waived', status: 'waived' },
  up_to_date: { label: 'Up to date', status: 'confirmed' },
  contributed: { label: 'Contributed', status: 'confirmed' },
  none: { label: 'No payments yet' },
}

export function SavingCard({ g }: { g: SavingGroup }) {
  const state = MEMBER_STATE[g.state]
  return (
    <li>
      <Link to={`/groups/${g.group_id}`} className="flex h-full flex-col gap-4 rounded-2xl border border-border p-5 transition hover:border-ink/30">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="text-xs text-ink-muted">
              {TEMPLATE_LABEL[g.template]}
              {g.is_organizer && ' · Organizer'}
              {g.status === 'draft' && ' · Not started'}
            </p>
          </div>
          {g.state === 'up_to_date' || g.state === 'contributed' ? (
            <span className="inline-flex items-center rounded-full border border-success/20 bg-success/10 px-2.5 py-0.5 text-xs font-medium text-success">{state.label}</span>
          ) : state.status ? (
            <StatusBadge status={state.status} />
          ) : (
            <span className="text-xs text-ink-muted">{state.label}</span>
          )}
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-ink-muted">{g.payout_mode === 'individual' ? 'My balance' : 'Paid in'}</dt>
            <dd><Money kobo={g.payout_mode === 'individual' ? g.balance_kobo : g.paid_kobo} className="font-semibold" /></dd>
          </div>
          {g.next_obligation ? (
            <div>
              <dt className="text-ink-muted">Next · {formatDate(g.next_obligation.due_date)}</dt>
              <dd><Money kobo={g.next_obligation.amount_kobo} className="font-semibold" /></dd>
            </div>
          ) : g.my_turn ? (
            <div>
              <dt className="text-ink-muted">My turn</dt>
              <dd className="font-semibold">Round {g.my_turn.cycle_number} · {formatDate(g.my_turn.due_date)}</dd>
            </div>
          ) : null}
        </dl>
      </Link>
    </li>
  )
}

export function HoldingCard({ g }: { g: HoldingGroup }) {
  // no progress bar while amounts are hidden (null): a percentage would give the amount away
  const progress =
    g.target_kobo && g.held_kobo !== null ? Math.min(100, Math.round((g.held_kobo / g.target_kobo) * 100)) : null
  return (
    <li>
      <Link to={`/groups/${g.group_id}`} className="flex h-full flex-col gap-4 rounded-2xl border border-border p-5 transition hover:border-ink/30">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{g.name}</p>
            <p className="text-xs text-ink-muted">
              {TEMPLATE_LABEL[g.template]} · {g.member_count} {g.member_count === 1 ? 'member' : 'members'}
              {g.status === 'draft' && ' · Not started'}
            </p>
          </div>
          {g.awaiting_count > 0 && <StatusBadge status="claimed" />}
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-ink-muted">Held</dt>
            <dd><Money kobo={g.held_kobo} className="font-semibold" /></dd>
          </div>
          <div>
            <dt className="text-ink-muted">Awaiting confirmation</dt>
            <dd><Money kobo={g.awaiting_kobo} className="font-semibold" /></dd>
          </div>
        </dl>
        {progress !== null && g.target_kobo && (
          <div>
            <div className="h-2 overflow-hidden rounded-full bg-surface ring-1 ring-border">
              <div className="h-full rounded-full bg-accent" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1 text-xs text-ink-muted">{progress}% of <Money kobo={g.target_kobo} /> target</p>
          </div>
        )}
        {(g.pending_requests ?? 0) > 0 && (
          <p className="text-xs font-medium text-accent-strong">{g.pending_requests} waiting to join</p>
        )}
      </Link>
    </li>
  )
}
