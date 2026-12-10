import { useId, useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useDashboard, type ToConfirm } from '../api/dashboard'
import { confirmErrorMessage, useDecide, useReceipt, useTransactionStatus } from '../api/confirm'
import { formatWhen } from '../lib/dates'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'
import { Button } from '../components/ui/Button'
import { StatusBadge } from '../components/ui/StatusBadge'

/**
 * /transactions/:transactionId/confirm
 * Someone says they sent you money. Check your bank app for the amount and the code, then say whether
 * it arrived. Only the receiver can do this (the server refuses anyone else).
 */
export default function ConfirmPage() {
  const { transactionId } = useParams()
  const dashboard = useDashboard()
  const item = dashboard.data?.to_confirm.find((c) => c.transaction_id === transactionId)
  // once decided here, keep showing the result even though the dashboard drops the item
  const [decided, setDecided] = useState<{ item: ToConfirm; status: 'confirmed' | 'rejected' } | null>(null)
  const status = useTransactionStatus(transactionId, dashboard.isSuccess && !item && !decided)

  let body: ReactNode
  if (decided) body = <Decided item={decided.item} status={decided.status} />
  else if (dashboard.isPending || (!item && status.isPending)) body = <Skeleton />
  else if (item) body = <Decide item={item} onDecided={(s) => setDecided({ item, status: s })} />
  else body = <NotWaiting status={status.data ?? null} />

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <header>
        <Link to="/home" className="text-sm text-ink-muted hover:text-ink">← Home</Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Confirm a payment</h1>
      </header>
      {body}
    </div>
  )
}

function who(item: ToConfirm): string {
  if (item.is_anonymous) return 'An anonymous member'
  if (item.is_guest) return item.payer_name ? `${item.payer_name} (guest)` : 'A guest'
  return item.payer_name ?? 'A member'
}

const QUICK_REASONS = ['Nothing has arrived in my account', 'The amount is different', 'I can’t find the code on my statement']

function Decide({ item, onDecided }: { item: ToConfirm; onDecided: (s: 'confirmed' | 'rejected') => void }) {
  const decide = useDecide()
  const receipt = useReceipt(item.transaction_id, item.has_attachment)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState(false)
  const reasonId = useId()
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const payout = item.type !== 'contribution'

  function confirm() {
    decide.mutate({ transactionId: item.transaction_id, received: true }, { onSuccess: () => onDecided('confirmed') })
  }
  function reject() {
    if (!reason.trim()) {
      setReasonError(true)
      reasonRef.current?.focus()
      return
    }
    decide.mutate({ transactionId: item.transaction_id, received: false, reason: reason.trim() }, { onSuccess: () => onDecided('rejected') })
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-4 rounded-2xl border border-border p-5">
        <div>
          <p className="text-sm text-ink-muted">
            {who(item)} says {payout ? 'they paid you out' : 'they sent you'} · {item.group_name}
          </p>
          <Money kobo={item.amount_kobo} reveal className="mt-1 block text-4xl font-bold tracking-tight" />
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <StatusBadge status="claimed" />
            <span>{formatWhen(item.claimed_at)}</span>
          </p>
        </div>

        {item.note && (
          <blockquote className="rounded-xl bg-surface px-4 py-3 text-sm">
            <span className="text-ink-muted">Their note: </span>“{item.note}”
          </blockquote>
        )}

        {item.has_attachment && <ReceiptView state={receipt} />}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl border border-border p-5">
        <h2 className="font-semibold">Check your bank app first</h2>
        <ol className="flex flex-col gap-2 text-sm text-ink-muted">
          <li className="flex gap-2">
            <Num n={1} />
            <span>
              Look for <Money kobo={item.amount_kobo} reveal className="font-semibold text-ink" /> coming in
              {item.claimed_at ? ` around ${formatWhen(item.claimed_at).toLowerCase()}` : ''}.
            </span>
          </li>
          {item.narration_ref && (
            <li className="flex gap-2">
              <Num n={2} />
              <span>
                The description should include <span className="amount font-mono font-semibold text-accent-strong">{item.narration_ref}</span>.
                Some banks leave it out, so the amount and the sender’s name matter most.
              </span>
            </li>
          )}
        </ol>
        <p className="text-sm text-ink-muted">Only confirm money you can see in your account. You can’t undo a confirmation here.</p>
      </section>

      <AnimatePresence mode="wait" initial={false}>
        {!rejecting ? (
          <motion.div key="choose" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button size="lg" className="flex-1" onClick={confirm} loading={decide.isPending}>
              Yes, I received it
            </Button>
            <Button size="lg" variant="secondary" className="flex-1" onClick={() => setRejecting(true)} disabled={decide.isPending}>
              No, I didn’t
            </Button>
          </motion.div>
        ) : (
          <motion.section
            key="reject"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-col gap-3 rounded-2xl border border-danger/30 p-5"
          >
            <h2 className="font-semibold">Why didn’t it arrive?</h2>
            <p className="text-sm text-ink-muted">
              We’ll tell {item.is_anonymous ? 'them' : who(item)} with your reason, and they’ll be able to pay again or raise a dispute.
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setReason(r)
                    setReasonError(false)
                  }}
                  aria-pressed={reason === r}
                  className={cn(
                    'rounded-full border px-3 py-1.5 text-sm transition',
                    reason === r ? 'border-ink bg-ink text-background' : 'border-border hover:bg-surface',
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
            <label htmlFor={reasonId} className="sr-only">Reason</label>
            <textarea
              ref={reasonRef}
              id={reasonId}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value)
                setReasonError(false)
              }}
              rows={2}
              maxLength={500}
              placeholder="Or write your own reason"
              aria-invalid={reasonError || undefined}
              className="rounded-xl border border-border bg-background px-3 py-2.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:outline-none aria-invalid:border-danger"
            />
            {reasonError && <p className="text-sm text-danger">Pick or write a reason.</p>}
            <div className="flex flex-col gap-2 sm:flex-row-reverse">
              <Button variant="danger" className="flex-1" onClick={reject} loading={decide.isPending}>
                Tell them it didn’t arrive
              </Button>
              <Button variant="secondary" className="flex-1" onClick={() => setRejecting(false)} disabled={decide.isPending}>
                Back
              </Button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {decide.isError && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {confirmErrorMessage(decide.error)}
        </p>
      )}
    </div>
  )
}

function ReceiptView({ state }: { state: ReturnType<typeof useReceipt> }) {
  if (state.isPending) return <div className="h-48 animate-pulse rounded-xl bg-surface" aria-label="Loading screenshot" />
  if (state.isError || !state.data)
    return <p className="text-sm text-ink-muted">They added a screenshot, but we couldn’t load it.</p>
  const { url, isImage } = state.data
  return isImage ? (
    <a href={url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-xl border border-border bg-surface" title="Open the screenshot full size">
      <img src={url} alt="The payer’s screenshot of the transfer" className="max-h-96 w-full object-contain" />
    </a>
  ) : (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-sm font-medium text-accent-strong hover:underline">
      Open their receipt (PDF) →
    </a>
  )
}

function Decided({ item, status }: { item: ToConfirm; status: 'confirmed' | 'rejected' }) {
  const ok = status === 'confirmed'
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex flex-col gap-5 rounded-2xl border border-border p-6">
      <span className={cn('grid size-12 place-items-center rounded-full', ok ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger')} aria-hidden>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          {ok ? <path d="M5 12l5 5L20 7" /> : <path d="M6 6l12 12M18 6L6 18" />}
        </svg>
      </span>
      <div>
        <h2 className="text-xl font-semibold">{ok ? 'Payment confirmed' : 'Marked as not received'}</h2>
        <p className="mt-1 text-ink-muted">
          {ok ? (
            <>
              <Money kobo={item.amount_kobo} reveal /> from {who(item)} is now recorded in {item.group_name}. We’ve let them know.
            </>
          ) : (
            <>We’ve told {item.is_anonymous ? 'them' : who(item)}. They can pay again or raise a dispute.</>
          )}
        </p>
      </div>
      <Actions groupId={item.group_id} />
    </motion.div>
  )
}

function NotWaiting({ status }: { status: import('../api/confirm').TransactionStatus | null }) {
  if (!status)
    return (
      <Box title="Nothing to confirm here" text="This payment isn’t waiting for you. It may be for someone else, or the link is wrong.">
        <Actions />
      </Box>
    )
  const text: Record<typeof status.status, string> = {
    claimed: 'It’s waiting for the person who received the money. Only they can confirm it.',
    confirmed: 'It was already confirmed.',
    rejected: 'It was marked as not received.',
    disputed: 'It’s in a dispute.',
    reversed: 'It was reversed.',
  }
  return (
    <Box title="Already handled" text={text[status.status]} badge={<StatusBadge status={status.status} />}>
      <Actions groupId={status.group_id} />
    </Box>
  )
}

function Box({ title, text, badge, children }: { title: string; text: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div role="status" className="flex flex-col gap-4 rounded-2xl border border-border p-6">
      <div>
        <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold">
          {title} {badge}
        </h2>
        <p className="mt-1 text-ink-muted">{text}</p>
      </div>
      {children}
    </div>
  )
}

function Actions({ groupId }: { groupId?: string }) {
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {groupId && (
        <Link to={`/groups/${groupId}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85">
          Open the group
        </Link>
      )}
      <Link to="/home" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border px-5 text-sm font-medium hover:bg-surface">
        Home
      </Link>
    </div>
  )
}

function Num({ n }: { n: number }) {
  return (
    <span className="amount mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-surface text-[11px] font-semibold text-ink" aria-hidden>
      {n}
    </span>
  )
}

function Skeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading payment">
      <div className="h-48 animate-pulse rounded-2xl bg-surface" />
      <div className="h-32 animate-pulse rounded-2xl bg-surface" />
    </div>
  )
}
