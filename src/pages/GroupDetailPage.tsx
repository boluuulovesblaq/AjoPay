import { Link, useLocation, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useDashboard } from '../api/dashboard'
import { useGroupOverview } from '../api/groupOverview'
import { ShareJoinLink } from '../components/groups/ShareJoinLink'
import { TEMPLATE_LABEL } from '../components/groups/GroupCards'
import { Members, MoneySummary, NeedsYou, NotStarted, RecentActivity, Rotation } from '../components/groups/Overview'
import { formatShortDate } from '../lib/dates'

/** /groups/:groupId: one group, from get_group_overview (filtered on the server by role and visibility). */
export default function GroupDetailPage() {
  const { groupId } = useParams()
  const state = useLocation().state as { justCreated?: boolean; joined?: boolean; groupName?: string } | null
  const overview = useGroupOverview(groupId)
  const dashboard = useDashboard()
  const o = overview.data
  const toConfirm = dashboard.data?.to_confirm.filter((c) => c.group_id === groupId) ?? []

  if (overview.isError) {
    const notMember = String((overview.error as Error)?.message).includes('not_a_member')
    return (
      <div className="mx-auto flex max-w-xl flex-col items-start gap-3 rounded-2xl border border-border p-6">
        <h1 className="text-xl font-semibold">{notMember ? 'You’re not in this group' : 'We couldn’t load this group'}</h1>
        <p className="text-ink-muted">{notMember ? 'Ask the organizer for a join link.' : 'Check your connection and try again.'}</p>
        {notMember ? (
          <Link to="/groups" className="text-sm font-medium text-accent-strong hover:underline">Your groups →</Link>
        ) : (
          <button type="button" onClick={() => overview.refetch()} className="text-sm font-medium text-accent-strong hover:underline">Try again</button>
        )}
      </div>
    )
  }

  const started = o && o.group.status !== 'draft'

  return (
    <div className="flex flex-col gap-6">
      {(state?.justCreated || state?.joined) && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-success/30 bg-success/5 p-4"
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-success text-white" aria-hidden>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12l5 5L20 7" />
            </svg>
          </span>
          <div>
            {state?.justCreated ? (
              <>
                <p className="font-semibold">{o ? `${o.group.name} is ready` : 'Your group is ready'}</p>
                <p className="text-sm text-ink-muted">Share the link below so members can join, then start the group.</p>
              </>
            ) : (
              <>
                <p className="font-semibold">You’ve joined {o?.group.name ?? state?.groupName ?? 'the group'}</p>
                <p className="text-sm text-ink-muted">What you owe and pay in this group shows below.</p>
              </>
            )}
          </div>
        </motion.div>
      )}

      <header>
        <Link to="/groups" className="text-sm text-ink-muted hover:text-ink">← Groups</Link>
        {o ? (
          <>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">{o.group.name}</h1>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <p className="text-ink-muted">
                {TEMPLATE_LABEL[o.group.template]}
                {o.group.status === 'draft' && ' · Not started yet'}
                {o.group.status === 'active' && o.group.start_date && ` · Started ${formatShortDate(o.group.start_date)}`}
                {o.group.status === 'completed' && ' · Finished'}
                {o.group.status === 'cancelled' && ' · Cancelled'}
              </p>
              {o.me.contributes && o.group.status === 'active' && (
                <Link
                  to={`/groups/${o.group.id}/pay`}
                  className="inline-flex h-10 items-center rounded-xl bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary/85"
                >
                  Make a payment
                </Link>
              )}
            </div>
            {o.group.description && <p className="mt-3 max-w-2xl text-sm text-ink-muted">{o.group.description}</p>}
          </>
        ) : (
          <div className="mt-2 h-9 w-56 animate-pulse rounded-lg bg-surface" />
        )}
      </header>

      {!o ? (
        <div className="space-y-4" role="status" aria-label="Loading group">
          <div className="h-32 animate-pulse rounded-2xl bg-surface" />
          <div className="h-56 animate-pulse rounded-2xl bg-surface" />
        </div>
      ) : (
        <>
          {o.group.holder_bank_changed_recently && (
            <p role="alert" className="rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm">
              <span className="font-semibold text-danger">The holder’s bank account changed recently.</span>{' '}
              <span className="text-ink-muted">Check with them before you send money.</span>
            </p>
          )}

          {started && <MoneySummary o={o} />}
          {started && <NeedsYou o={o} toConfirm={toConfirm} />}

          {/* only organizers can read the code (skip the call for everyone else), and a rotation
              can't take new members once it has started (join_with_code: group_already_started) */}
          {o.me.is_organizer &&
            (o.group.status === 'draft' || (o.group.status === 'active' && o.group.payout_mode !== 'rotating')) && (
            <ShareJoinLink groupId={o.group.id} groupName={o.group.name} />
          )}

          {o.group.status === 'draft' && <NotStarted o={o} />}

          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            {started && o.group.payout_mode === 'rotating' && o.cycles.length > 0 && <Rotation o={o} />}
            <Members o={o} />
            {started && <RecentActivity o={o} />}
          </div>
        </>
      )}
    </div>
  )
}
