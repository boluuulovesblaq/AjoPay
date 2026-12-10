import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useDashboard, type Obligation, type SavingGroup } from '../api/dashboard'
import {
  paymentErrorMessage,
  RECEIPT_MAX_BYTES,
  RECEIPT_TYPES,
  useClaimPayment,
  usePaymentDetails,
  type ClaimResult,
  type PaymentDetails,
} from '../api/payments'
import { formatShortDate } from '../lib/dates'
import { formatNaira, parseNairaToKobo } from '../lib/money'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'
import { Button } from '../components/ui/Button'
import { CopyButton } from '../components/ui/CopyButton'
import { StatusBadge, type Status } from '../components/ui/StatusBadge'
import type { Kobo } from '../types/money'

/**
 * /groups/:groupId/pay?obligation=<id>
 * Step 1: transfer from your own bank to the account shown, with the code in the description.
 * Step 2: tell the receiver ("I've sent it"), optionally with a screenshot. They confirm it later.
 */
export default function PayPage() {
  const { groupId } = useParams()
  const [params] = useSearchParams()
  const dashboard = useDashboard()
  // set once this visit records the payment: the dashboard then drops the round, which must not
  // replace the "Sent for confirmation" screen with "already recorded"
  const justPaid = useRef(false)

  const group = dashboard.data?.saving.find((g) => g.group_id === groupId)
  const needsObligation = group ? group.receiver_mode === 'direct' || group.payout_mode === 'rotating' : false
  const asked = params.get('obligation')
  const obligationId = asked ?? group?.next_obligation?.obligation_id ?? null
  const ready = Boolean(group) && group!.status === 'active' && (!needsObligation || Boolean(obligationId))
  const details = usePaymentDetails(groupId, obligationId, ready)

  // what we know about this round from the dashboard (number, due date, who it goes to)
  const obligation: Obligation | undefined =
    dashboard.data?.to_pay.find((o) => o.obligation_id === obligationId) ??
    (group?.next_obligation?.obligation_id === obligationId ? group?.next_obligation ?? undefined : undefined)

  // The dashboard lists every round still waiting for payment (to_pay, next_obligation). A round asked for
  // in the link but in neither has already been claimed or settled: don't offer to pay it again.
  const alreadyHandled = Boolean(asked) && !obligation && dashboard.isSuccess

  let body: ReactNode
  if (dashboard.isPending || (ready && details.isPending)) body = <Skeleton />
  else if (!group) body = <Notice title="You don’t pay into this group" text="Only members who save in a group can record payments here." />
  else if (group.status !== 'active')
    body = <Notice title="This group hasn’t started yet" text="You’ll be able to pay once the organizer starts it." />
  else if (alreadyHandled && !justPaid.current)
    body = (
      <Notice
        title="This payment is already recorded"
        text="You’ve told the receiver about this round, or it’s settled. If it’s waiting, they’ll confirm it once they see the money."
      />
    )
  else if (needsObligation && !obligationId)
    body = <Notice title="Nothing to pay right now" text="You’re up to date in this group. We’ll show your next payment here when it’s due." />
  else if (details.isError) body = <Notice title="We couldn’t load the payment details" text={paymentErrorMessage(details.error)} />
  else body = <PayForm group={group} obligation={obligation} details={details.data!} onPaid={() => (justPaid.current = true)} />

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <header>
        <Link to={groupId ? `/groups/${groupId}` : '/groups'} className="text-sm text-ink-muted hover:text-ink">
          ← {group?.name ?? 'Group'}
        </Link>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">Make a payment</h1>
        {obligation && (
          <p className="mt-2 flex flex-wrap items-center gap-2 text-ink-muted">
            Round {obligation.cycle_number} · due {formatShortDate(obligation.due_date)}
            <StatusBadge status={obligation.state as Status} />
          </p>
        )}
      </header>
      {body}
    </div>
  )
}

function PayForm({
  group,
  obligation,
  details,
  onPaid,
}: {
  group: SavingGroup
  obligation?: Obligation
  details: PaymentDetails
  onPaid: () => void
}) {
  const claim = useClaimPayment()
  const fixed = details.amount_mode === 'fixed' && details.amount_kobo !== null
  const [amount, setAmount] = useState(details.amount_mode === 'minimum' && details.amount_kobo ? formatNaira(details.amount_kobo).replace('₦', '') : '')
  const [note, setNote] = useState('')
  const [receipt, setReceipt] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const amountId = useId()
  const noteId = useId()

  const amountKobo: Kobo | null = fixed ? details.amount_kobo : parseNairaToKobo(amount)
  // Kept from first render: after paying, the dashboard no longer lists this round (and its payee name).
  const [receiver] = useState(group.receiver_mode === 'direct' ? (obligation?.payee?.name ?? details.account_name) : details.account_name)
  const hasBank = Boolean(details.account_number)

  function submit(e: FormEvent) {
    e.preventDefault()
    if (!amountKobo || amountKobo <= 0) return setError('Enter the amount you sent, like 20,000.')
    if (details.amount_mode === 'minimum' && details.amount_kobo && amountKobo < details.amount_kobo)
      return setError(`The minimum for this group is ${formatNaira(details.amount_kobo)}.`)
    setError(null)
    onPaid()
    claim.mutate({ groupId: group.group_id, obligationId: details.obligation_id, amountKobo, note: note.trim() || null, receipt })
  }

  if (claim.data) return <Recorded result={claim.data} receiver={receiver} amount={amountKobo!} groupId={group.group_id} />

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {details.bank_changed_recently && (
        <div role="alert" className="rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm">
          <p className="font-semibold text-danger">These bank details changed recently</p>
          <p className="mt-1 text-ink-muted">
            They were updated{details.bank_changed_at ? ` on ${formatShortDate(details.bank_changed_at)}` : ''}. Check with the organizer that
            this is the right account before you send money.
          </p>
        </div>
      )}

      {details.self_payment && (
        <p className="rounded-2xl border border-border bg-surface p-4 text-sm text-ink-muted">
          You hold this group’s money, so there’s no one to send it to. Recording it here marks your own payment as paid
          (shown as <span className="font-medium text-ink">self-recorded</span> to members).
        </p>
      )}

      {!details.self_payment && (
        <Step n={1} title="Transfer from your bank app">
          {hasBank ? (
            <dl className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              <Row
                label="Amount"
                value={fixed ? <Money kobo={details.amount_kobo} reveal className="text-lg font-bold" /> : details.amount_mode === 'minimum' ? <>At least <Money kobo={details.amount_kobo} reveal /></> : 'Any amount'}
                // bank apps want plain digits: 20000, or 20000.50
                action={fixed ? <CopyButton text={(details.amount_kobo! / 100).toFixed(details.amount_kobo! % 100 ? 2 : 0)} /> : undefined}
              />
              <Row label="Bank" value={details.bank_name} />
              <Row
                label="Account number"
                value={<span className="amount font-mono text-lg font-semibold tracking-wider">{details.account_number}</span>}
                action={<CopyButton text={details.account_number!} />}
              />
              <Row label="Account name" value={details.account_name} />
              <Row
                label="Description / narration"
                value={<span className="amount font-mono font-semibold tracking-wider text-accent-strong">{details.narration_ref}</span>}
                action={<CopyButton text={details.narration_ref} />}
              />
            </dl>
          ) : (
            <p className="rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
              {receiver ?? 'The receiver'} hasn’t added a bank account yet. Ask them for their details before you pay.
            </p>
          )}
          <p className="text-sm text-ink-muted">
            Put <span className="font-mono font-semibold text-ink">{details.narration_ref}</span> in the transfer description so{' '}
            {receiver ?? 'they'} can match your payment.
          </p>
        </Step>
      )}

      <Step n={details.self_payment ? 1 : 2} title={details.self_payment ? 'Record your payment' : 'Tell them you’ve sent it'}>
        {fixed ? (
          <div className="flex items-baseline justify-between rounded-xl border border-border px-4 py-3">
            <span className="text-sm text-ink-muted">Amount</span>
            <Money kobo={details.amount_kobo} reveal className="text-lg font-bold" />
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={amountId} className="text-sm font-medium">{details.self_payment ? 'Amount (₦)' : 'Amount you sent (₦)'}</label>
            <input
              id={amountId}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputMode="decimal"
              placeholder="20,000"
              aria-invalid={Boolean(error) || undefined}
              className="amount h-12 rounded-xl border border-border bg-background px-3 text-lg text-ink focus:border-ink focus:outline-none aria-invalid:border-danger"
            />
          </div>
        )}

        {!details.self_payment && <ReceiptPicker file={receipt} onChange={setReceipt} />}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={noteId} className="text-sm font-medium">Note (optional)</label>
          <textarea
            id={noteId}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            maxLength={500}
            placeholder="e.g. Sent from my Opay account"
            className="rounded-xl border border-border bg-background px-3 py-2.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:outline-none"
          />
        </div>
      </Step>

      {(error || claim.isError) && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {error ?? paymentErrorMessage(claim.error)}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" loading={claim.isPending}>
          {details.self_payment ? 'Record my payment' : 'I’ve sent it'}
          {amountKobo ? <> · <Money kobo={amountKobo} reveal /></> : null}
        </Button>
        {!details.self_payment && (
          <p className="text-center text-xs text-ink-muted">
            Only tap this after the transfer has gone through. {receiver ?? 'The receiver'} will confirm it once they see the money.
          </p>
        )}
      </div>
    </form>
  )
}

function ReceiptPicker({ file, onChange }: { file: File | null; onChange: (f: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const id = useId()

  function pick(f: File | undefined) {
    if (!f) return
    if (!RECEIPT_TYPES[f.type]) return setProblem('Use a photo (JPG, PNG, WebP, HEIC) or a PDF.')
    if (f.size > RECEIPT_MAX_BYTES) return setProblem('That file is over 5 MB.')
    setProblem(null)
    onChange(f)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">Screenshot of the transfer (optional)</label>
      <input
        ref={input}
        id={id}
        type="file"
        accept={Object.keys(RECEIPT_TYPES).join(',')}
        className="sr-only"
        onChange={(e) => {
          pick(e.target.files?.[0])
          e.target.value = '' // let the same file be picked again
        }}
      />
      {file ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-ink-muted">{Math.max(1, Math.round(file.size / 1024))} KB</p>
          </div>
          <button type="button" onClick={() => onChange(null)} className="text-sm text-ink-muted hover:text-danger">Remove</button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          className="flex h-20 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border text-sm text-ink-muted transition hover:border-ink/30 hover:text-ink"
        >
          <span className="font-medium text-ink">Add a screenshot</span>
          <span className="text-xs">Helps the receiver find your transfer. Photo or PDF, up to 5 MB.</span>
        </button>
      )}
      {problem && <p className="text-sm text-danger">{problem}</p>}
    </div>
  )
}

function Recorded({ result, receiver, amount, groupId }: { result: ClaimResult; receiver: string | null; amount: Kobo; groupId: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} role="status" className="flex flex-col gap-5 rounded-2xl border border-border p-6">
      <span className={cn('grid size-12 place-items-center rounded-full', result.self_recorded ? 'bg-success/10 text-success' : 'bg-pending/10 text-pending')} aria-hidden>
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
          {result.self_recorded ? <path d="M5 12l5 5L20 7" /> : <path d="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z" />}
        </svg>
      </span>
      <div>
        <h2 className="text-xl font-semibold">{result.self_recorded ? 'Payment recorded' : 'Sent for confirmation'}</h2>
        <p className="mt-1 text-ink-muted">
          {result.self_recorded ? (
            <>Your <Money kobo={amount} reveal /> is recorded as paid.</>
          ) : (
            <>We’ve told {receiver ?? 'the receiver'} you sent <Money kobo={amount} reveal />. It shows as awaiting confirmation until they check their account.</>
          )}
        </p>
      </div>
      <div className="flex items-center justify-between rounded-xl bg-surface px-4 py-3 text-sm">
        <span className="text-ink-muted">Reference</span>
        <span className="amount font-mono font-semibold">{result.reference_code}</span>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to={`/groups/${groupId}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85">
          Back to the group
        </Link>
        <Link to="/home" className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-border px-5 text-sm font-medium hover:bg-surface">
          Home
        </Link>
      </div>
    </motion.div>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border p-5">
      <h2 className="flex items-center gap-3 font-semibold">
        <span className="amount grid size-7 place-items-center rounded-full bg-primary text-xs text-on-primary" aria-hidden>{n}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function Row({ label, value, action }: { label: string; value: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <dt className="text-xs text-ink-muted">{label}</dt>
        <dd className="mt-0.5 font-medium">{value ?? '—'}</dd>
      </div>
      {action}
    </div>
  )
}

function Notice({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-2xl border border-border p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-ink-muted">{text}</p>
      <Link to="/home" className="text-sm font-medium text-accent-strong hover:underline">Go to Home →</Link>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading payment details">
      <div className="h-64 animate-pulse rounded-2xl bg-surface" />
      <div className="h-40 animate-pulse rounded-2xl bg-surface" />
    </div>
  )
}
