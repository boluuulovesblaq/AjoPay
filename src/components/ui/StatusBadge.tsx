import { cn } from '../../lib/cn'

/** Obligation states (computed by `_obligation_state`) and transaction statuses from the schema. */
export type Status =
  | 'scheduled' | 'due' | 'overdue' | 'claimed' | 'paid' | 'waived' | 'disputed'
  | 'confirmed' | 'rejected' | 'reversed' | 'self_recorded'

// Spec: status colours never use orange/amber; claimed/awaiting are blue.
const STYLES: Record<Status, { label: string; className: string }> = {
  scheduled: { label: 'Scheduled', className: 'bg-surface text-ink-muted border-border' },
  due: { label: 'Due', className: 'bg-background text-ink border-ink/30' },
  overdue: { label: 'Overdue', className: 'bg-danger/10 text-danger border-danger/20' },
  claimed: { label: 'Awaiting confirmation', className: 'bg-pending/10 text-pending border-pending/20' },
  paid: { label: 'Paid', className: 'bg-success/10 text-success border-success/20' },
  confirmed: { label: 'Confirmed', className: 'bg-success/10 text-success border-success/20' },
  self_recorded: { label: 'Self-recorded', className: 'bg-surface text-ink border-border' },
  waived: { label: 'Waived', className: 'bg-surface text-ink-muted border-border' },
  disputed: { label: 'Disputed', className: 'bg-danger/10 text-danger border-danger/20' },
  rejected: { label: 'Rejected', className: 'bg-danger/10 text-danger border-danger/20' },
  reversed: { label: 'Reversed', className: 'bg-surface text-ink-muted border-border line-through' },
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const s = STYLES[status]
  return (
    <span className={cn('inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium', s.className, className)}>
      {s.label}
    </span>
  )
}
