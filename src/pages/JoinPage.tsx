import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../auth/AuthProvider'
import { formatInviteCode, normaliseInviteCode } from '../lib/inviteCode'
import { formatShortDate } from '../lib/dates'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'
import { Button } from '../components/ui/Button'
import { VerifiedBadge } from '../components/bank/VerifiedBadge'
import { TEMPLATE_LABEL } from '../components/groups/GroupCards'
import { useMyBankAccounts } from '../api/bankAccounts'
import { useDashboard } from '../api/dashboard'
import { joinErrorMessage, useInvitePreview, useJoinGroup, type InvitePreview } from '../api/invites'
import type { Frequency } from '../api/groups'

const EVERY: Record<Frequency, string> = {
  daily: 'every day',
  weekly: 'every week',
  biweekly: 'every 2 weeks',
  monthly: 'every month',
  once: '',
}

/** /j/:code: see the group behind a join link, then sign in and join (or ask to join). */
export default function JoinPage() {
  const code = normaliseInviteCode(useParams().code)
  const preview = useInvitePreview(code)

  return (
    <div className="mx-auto w-full max-w-lg px-4 py-10 sm:py-16">
      {!code ? (
        <Problem title="This link doesn’t look right" text="Join codes are 8 letters and numbers, like K7P2-QX9M. Check the link the organizer sent you." />
      ) : preview.isPending ? (
        <div className="space-y-4" role="status" aria-label="Loading the group">
          <div className="h-8 w-2/3 animate-pulse rounded-lg bg-surface" />
          <div className="h-56 animate-pulse rounded-2xl bg-surface" />
        </div>
      ) : preview.isError ? (
        <Problem title="We couldn’t load this link" text="Check your connection and try again." action={<Button onClick={() => preview.refetch()}>Try again</Button>} />
      ) : preview.data.link_type === 'contribute' ? (
        // a payment link opened at the join address: send it to the right page
        <Navigate to={`/c/${code}`} replace />
      ) : (
        <Invite code={code} preview={preview.data} />
      )}
    </div>
  )
}

function Invite({ code, preview }: { code: string; preview: InvitePreview }) {
  const g = preview.group
  const reason = preview.reason

  if (reason === 'not_found' || !g) {
    return (
      <Problem
        title="That code doesn’t match any group"
        text={`We couldn’t find a group for ${formatInviteCode(code)}. Check the code with the organizer: it may have been changed.`}
      />
    )
  }
  if (reason === 'closed') return <Problem title={`${g.name} has closed`} text="This group isn’t taking new members any more." />
  if (reason === 'already_started') {
    return (
      <Problem
        title={`${g.name} has already started`}
        text="In an ajo, everyone has to be in before the rotation begins. Ask the organizer about the next round."
      />
    )
  }

  // ok, expired or used_up: show the group; the last two can still ask to join
  const canOnlyAsk = reason === 'expired' || reason === 'used_up'
  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-sm font-medium text-accent-strong">You’re invited to join</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">{g.name}</h1>
        <p className="mt-2 text-ink-muted">
          {TEMPLATE_LABEL[g.template]}
          {g.organizer_name && <> · organized by <span className="font-medium text-ink">{g.organizer_name}</span></>}
        </p>
      </header>

      <GroupFacts preview={preview} />

      {canOnlyAsk && (
        <p className="rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
          {reason === 'expired' ? 'This link has expired.' : 'This link has been used the most times allowed.'} You can still ask{' '}
          {g.organizer_name ?? 'the organizer'} to let you in.
        </p>
      )}

      <JoinAction code={code} groupId={g.id} groupName={g.name} request={canOnlyAsk || g.require_join_approval} askOnly={canOnlyAsk} rotating={g.payout_mode === 'rotating'} />
    </div>
  )
}

function GroupFacts({ preview }: { preview: InvitePreview }) {
  const g = preview.group!
  const every = EVERY[g.frequency]
  const rows: { label: string; value: ReactNode }[] = []

  if (g.amount_mode === 'open') rows.push({ label: 'Amount', value: 'Any amount you choose' })
  else if (g.amount_kobo !== null) {
    rows.push({
      label: g.payout_mode === 'rotating' ? 'Each round' : 'Amount',
      value: (
        <>
          {g.amount_mode === 'minimum' && 'At least '}
          <Money kobo={g.amount_kobo} />
          {every && ` ${every}`}
        </>
      ),
    })
  }
  if (g.target_kobo !== null) rows.push({ label: 'Target', value: <Money kobo={g.target_kobo} /> })
  rows.push({ label: 'Members', value: `${g.member_count} so far` })
  if (g.start_date) rows.push({ label: g.status === 'active' ? 'Started' : 'Starts', value: formatShortDate(g.start_date) })
  else if (g.status === 'draft') rows.push({ label: 'Starts', value: 'When the organizer starts it' })
  rows.push({
    label: 'Who you pay',
    value: g.receiver_mode === 'direct' ? 'Each other, directly' : `${g.organizer_name ?? 'The organizer'} holds the money`,
  })

  return (
    <div className="overflow-hidden rounded-2xl border border-border">
      <dl className="divide-y divide-border">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-4 px-5 py-3.5">
            <dt className="text-sm text-ink-muted">{r.label}</dt>
            <dd className="text-right font-medium">{r.value}</dd>
          </div>
        ))}
      </dl>
      {g.description && <p className="border-t border-border bg-surface px-5 py-4 text-sm text-ink-muted">{g.description}</p>}
      {g.require_join_approval && (
        <p className="border-t border-border px-5 py-3 text-xs text-ink-muted">The organizer approves each new member.</p>
      )}
    </div>
  )
}

function JoinAction({
  code,
  groupId,
  groupName,
  request,
  askOnly,
  rotating,
}: {
  code: string
  groupId: string
  groupName: string
  /** Approval needed (or link expired): the person asks, the organizer decides. */
  request: boolean
  /** The link itself can't be used any more: only request_to_join works. */
  askOnly: boolean
  rotating: boolean
}) {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const join = useJoinGroup()
  const [bankId, setBankId] = useState<string | null>(null)
  const dashboard = useDashboard() // only runs when signed in
  const isMember = dashboard.data?.saving.some((x) => x.group_id === groupId) || dashboard.data?.holding.some((x) => x.group_id === groupId)
  const isPending = dashboard.data?.pending_groups.some((x) => x.group_id === groupId)

  if (loading || (user && dashboard.isPending)) return <div className="h-12 animate-pulse rounded-xl bg-surface" />

  if (!user) {
    return (
      <div className="flex flex-col gap-3">
        <Link
          to={`/sign-in?next=${encodeURIComponent(`/j/${code}`)}`}
          className="inline-flex h-12 items-center justify-center rounded-xl bg-primary px-6 font-medium text-on-primary hover:bg-primary/85"
        >
          Sign in to {request ? 'ask to join' : 'join'}
        </Link>
        <p className="text-center text-sm text-ink-muted">New to AjoPay? Signing in creates your account. You’ll come straight back here.</p>
      </div>
    )
  }

  if (isMember && !join.data) {
    return (
      <Done
        title="You’re already in this group"
        text={`You joined ${groupName} earlier.`}
        action={
          <Link to={`/groups/${groupId}`} className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85">
            Open group
          </Link>
        }
      />
    )
  }

  if (join.data?.status === 'pending' || (isPending && !join.data)) {
    return (
      <Done
        title={!join.data || join.data.already_member ? 'You’ve already asked to join' : 'Request sent'}
        text={`We’ll let you know when the organizer of ${groupName} lets you in.`}
        action={<Link to="/home" className="text-sm font-medium text-accent-strong hover:underline">Go to Home →</Link>}
      />
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {rotating && !askOnly && <PayoutAccount value={bankId} onChange={setBankId} />}
      {join.isError && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {joinErrorMessage(join.error)}
        </p>
      )}
      <Button
        size="lg"
        loading={join.isPending}
        onClick={() =>
          join.mutate(
            { code, request: askOnly, bankAccountId: bankId || null }, // '' = decide later
            {
              onSuccess: (r) => {
                if (r.status === 'active') navigate(`/groups/${r.group_id}`, { state: { joined: !r.already_member, groupName } })
              },
            },
          )
        }
      >
        {request ? 'Ask to join' : 'Join group'}
      </Button>
      <p className="text-center text-xs text-ink-muted">
        Signed in as {user.email}. AjoPay records payments; you still transfer money through your own bank.
      </p>
    </div>
  )
}

/** Rotating groups pay each member out in turn: let them pick where (optional, can be set later). */
function PayoutAccount({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { data, isPending } = useMyBankAccounts()

  // default to the first saved account once they load
  useEffect(() => {
    if (data?.length && value === null) onChange(data[0].id)
  }, [data, value, onChange])

  if (isPending) return null
  if (!data?.length) {
    return (
      <p className="rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
        When it’s your turn, you’ll be paid into a bank account. You can add one in Profile after joining.
      </p>
    )
  }
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">Where should your payout go?</legend>
      {data.map((b) => (
        <Choice key={b.id} checked={value === b.id} onSelect={() => onChange(b.id)}>
          <span className="font-medium">{b.bank_name} · <span className="amount">{b.account_number}</span></span>
          <span className="mt-0.5 flex items-center gap-2 text-sm text-ink-muted">
            {b.account_name} <VerifiedBadge verified={Boolean(b.verified_at)} />
          </span>
        </Choice>
      ))}
      <Choice checked={value === ''} onSelect={() => onChange('')}>
        <span className="font-medium">Decide later</span>
      </Choice>
    </fieldset>
  )
}

function Choice({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition', checked ? 'border-ink bg-surface' : 'border-border hover:border-ink/30')}
    >
      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2', checked ? 'border-ink' : 'border-border')} aria-hidden>
        {checked && <span className="size-2.5 rounded-full bg-ink" />}
      </span>
      <span className="min-w-0">{children}</span>
    </button>
  )
}

function Problem({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4">
      <span className="grid size-12 place-items-center rounded-2xl bg-surface text-ink-muted ring-1 ring-border" aria-hidden>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M10 14a3.5 3.5 0 0 0 5 0l4-4a3.5 3.5 0 0 0-5-5l-.5.5M14 10a3.5 3.5 0 0 0-5 0l-4 4a3.5 3.5 0 0 0 5 5l.5-.5" />
        </svg>
      </span>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <p className="text-ink-muted">{text}</p>
      {action ?? <Link to="/" className="text-sm font-medium text-accent-strong hover:underline">Go to AjoPay →</Link>}
    </div>
  )
}

function Done({ title, text, action }: { title: string; text: string; action: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex flex-col items-start gap-3 rounded-2xl border border-success/30 bg-success/5 p-5">
      <p className="font-semibold">{title}</p>
      <p className="text-sm text-ink-muted">{text}</p>
      {action}
    </motion.div>
  )
}
