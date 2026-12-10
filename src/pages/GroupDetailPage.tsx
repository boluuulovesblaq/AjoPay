import { Link, useLocation, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useDashboard } from '../api/dashboard'
import { ShareJoinLink } from '../components/groups/ShareJoinLink'
import { TEMPLATE_LABEL } from '../components/groups/GroupCards'
import { ScreenPlaceholder } from './ScreenPlaceholder'

export default function GroupDetailPage() {
  const { groupId } = useParams()
  const state = useLocation().state as { justCreated?: boolean; joined?: boolean; groupName?: string } | null
  const justCreated = Boolean(state?.justCreated)
  const joined = Boolean(state?.joined)
  const { data } = useDashboard()
  const group = data?.holding.find((g) => g.group_id === groupId) ?? data?.saving.find((g) => g.group_id === groupId)

  return (
    <div className="flex flex-col gap-6">
      {(justCreated || joined) && (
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
            {justCreated ? (
              <>
                <p className="font-semibold">{group ? `${group.name} is ready` : 'Your group is ready'}</p>
                <p className="text-sm text-ink-muted">Share the link below so members can join.</p>
              </>
            ) : (
              <>
                <p className="font-semibold">You’ve joined {group?.name ?? state?.groupName ?? 'the group'}</p>
                <p className="text-sm text-ink-muted">What you owe and pay in this group will show here.</p>
              </>
            )}
          </div>
        </motion.div>
      )}

      {group && (
        <header>
          <Link to="/groups" className="text-sm text-ink-muted hover:text-ink">← Groups</Link>
          <h1 className="mt-2 text-3xl font-bold tracking-tight">{group.name}</h1>
          <p className="mt-1 text-ink-muted">
            {TEMPLATE_LABEL[group.template]}
            {group.status === 'draft' && ' · Not started yet'}
          </p>
        </header>
      )}

      {/* only organizers can read the code; skip the call for everyone else */}
      {groupId && group?.is_organizer && <ShareJoinLink groupId={groupId} groupName={group.name} />}

      <ScreenPlaceholder
        title={group ? 'Group overview' : 'Group'}
        purpose="Rotation grid, balances list or project progress, with Held and Awaiting confirmation."
        requirements={['FR-26', 'FR-27']}
        calls={['get_group_overview']}
      />
    </div>
  )
}
