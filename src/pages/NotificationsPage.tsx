import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useMarkRead, useNotifications, type Notification } from '../api/notifications'
import { formatShortDate, formatWhen } from '../lib/dates'
import { asKobo } from '../lib/money'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'

type Tone = 'money' | 'good' | 'bad' | 'people' | 'info'

interface Shown {
  text: ReactNode
  tone: Tone
  /** Where tapping it goes. */
  to: string | null
}

/** Turns a notification into a sentence and a link. Unknown kinds still show, as plain text. */
function describe(n: Notification): Shown {
  const p = n.payload
  const group = <strong className="font-semibold">{n.group_name ?? 'a group'}</strong>
  const amount = p.amount_kobo != null ? <Money kobo={asKobo(p.amount_kobo)} className="font-semibold" /> : null
  const groupLink = p.group_id ? `/groups/${p.group_id}` : null
  const tx = p.transaction_id

  switch (n.type) {
    case 'payment.claimed':
      return {
        tone: 'money',
        text: <>{p.guest ? 'A guest' : 'A member'} says they sent you {amount} in {group}. Check your account, then confirm it.</>,
        to: tx ? `/transactions/${tx}/confirm` : groupLink,
      }
    case 'payment.confirmed':
      return { tone: 'good', text: <>Your {amount} payment in {group} was confirmed.</>, to: groupLink }
    case 'payment.rejected':
      return {
        tone: 'bad',
        text: <>Your payment in {group} wasn’t confirmed{p.reason ? <>: “{p.reason}”</> : '.'} You can raise a dispute if you did send it.</>,
        to: tx ? `/transactions/${tx}/dispute` : groupLink,
      }
    case 'payout.sent':
      return { tone: 'money', text: <>{amount} was paid out to you from {group}.</>, to: groupLink }
    case 'expense.recorded':
      return { tone: 'money', text: <>{amount} was spent from {group}{p.description ? <> on {p.description}</> : null}.</>, to: groupLink }
    case 'transaction.reversed':
      return { tone: 'bad', text: <>A payment in {group} was reversed{p.reason ? <>: “{p.reason}”</> : '.'}</>, to: groupLink }
    case 'group.shortfall':
      return {
        tone: 'bad',
        text: <>{group} is {p.shortfall_kobo != null ? <Money kobo={asKobo(p.shortfall_kobo)} className="font-semibold" /> : 'some money'} short after a dispute was settled.</>,
        to: groupLink,
      }
    case 'dispute.opened':
      return { tone: 'bad', text: <>A dispute was raised in {group}{p.reason ? <>: “{p.reason}”</> : '.'}</>, to: groupLink }
    case 'dispute.resolved':
      return { tone: 'info', text: <>A dispute in {group} was settled.</>, to: groupLink }
    case 'group.started':
      return { tone: 'good', text: <>{group} has started{p.start_date ? <>. First round {formatShortDate(p.start_date)}</> : null}.</>, to: groupLink }
    case 'group.cancelled':
      return { tone: 'bad', text: <>{group} was cancelled{p.reason ? <>: “{p.reason}”</> : '.'}</>, to: groupLink }
    case 'member.joined':
      return { tone: 'people', text: <>Someone new joined {group}.</>, to: groupLink }
    case 'member.requested':
      return { tone: 'people', text: <>Someone asked to join {group}. Approve or decline them in the group’s settings.</>, to: p.group_id ? `/groups/${p.group_id}/settings` : null }
    case 'member.approved':
      return { tone: 'good', text: <>You’re in! Your request to join {group} was approved.</>, to: groupLink }
    case 'member.removed':
      return { tone: 'bad', text: <>You were removed from {group}.</>, to: null }
    case 'bank.changed':
      return {
        tone: 'bad',
        text: (
          <>
            {p.is_holder ? 'The holder' : 'A member'} of {group} changed their bank account{p.bank ? <> to {p.bank}</> : null}. Check with them before you send money.
          </>
        ),
        to: groupLink,
      }
    case 'visibility.loosened':
      return { tone: 'info', text: <>{group} now shows members more about each other’s payments.</>, to: groupLink }
    default:
      return { tone: 'info', text: <>Something changed in {group}.</>, to: groupLink }
  }
}

const TONE: Record<Tone, { dot: string; icon: string }> = {
  money: { dot: 'bg-accent/10 text-accent-strong', icon: 'M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6' },
  good: { dot: 'bg-success/10 text-success', icon: 'M5 12l5 5L20 7' },
  bad: { dot: 'bg-danger/10 text-danger', icon: 'M12 8v5M12 16.5v.5M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z' },
  people: { dot: 'bg-surface text-ink', icon: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  info: { dot: 'bg-surface text-ink-muted', icon: 'M12 16v-4M12 8h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z' },
}

export default function NotificationsPage() {
  const list = useNotifications()
  const markRead = useMarkRead()
  const navigate = useNavigate()
  const unread = list.data?.filter((n) => !n.read_at).length ?? 0

  function open(n: Notification, to: string | null) {
    if (!n.read_at) markRead.mutate([n.id])
    if (to) navigate(to)
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
          <p className="mt-1 text-ink-muted">{unread ? `${unread} unread` : 'You’re all caught up.'}</p>
        </div>
        {unread > 0 && (
          <button
            type="button"
            onClick={() => markRead.mutate(undefined)}
            disabled={markRead.isPending}
            className="h-10 rounded-xl border border-border px-4 text-sm font-medium transition hover:bg-surface disabled:opacity-50"
          >
            Mark all as read
          </button>
        )}
      </header>

      {list.isPending ? (
        <div className="space-y-2" role="status" aria-label="Loading notifications">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-2xl bg-surface" />
          ))}
        </div>
      ) : list.isError ? (
        <div className="rounded-2xl border border-border p-6">
          <p className="font-semibold">We couldn’t load your notifications.</p>
          <button type="button" onClick={() => list.refetch()} className="mt-2 text-sm font-medium text-accent-strong hover:underline">
            Try again
          </button>
        </div>
      ) : list.data.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border p-10 text-center">
          <p className="font-semibold">No notifications yet</p>
          <p className="text-sm text-ink-muted">When someone pays you, confirms your payment or joins your group, it shows here.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          <AnimatePresence initial={false}>
            {list.data.map((n) => {
              const s = describe(n)
              const tone = TONE[s.tone]
              const isUnread = !n.read_at
              return (
                <motion.li key={n.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  <button
                    type="button"
                    onClick={() => open(n, s.to)}
                    className={cn(
                      'flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition',
                      isUnread ? 'border-accent/30 bg-accent/5 hover:bg-accent/10' : 'border-border hover:bg-surface',
                      !s.to && !isUnread && 'cursor-default',
                    )}
                  >
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-full', tone.dot)} aria-hidden>
                      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <path d={tone.icon} />
                      </svg>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={cn('block text-sm leading-relaxed', isUnread ? 'text-ink' : 'text-ink-muted')}>{s.text}</span>
                      <span className="mt-1 block text-xs text-ink-muted">
                        <time dateTime={n.created_at}>{formatWhen(n.created_at)}</time>
                      </span>
                    </span>
                    {isUnread && (
                      <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-accent" aria-label="Unread" />
                    )}
                  </button>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      )}
      {list.data && list.data.length >= 50 && <p className="text-center text-xs text-ink-muted">Showing your latest 50.</p>}
    </div>
  )
}
