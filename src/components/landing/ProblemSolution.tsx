import { motion } from 'framer-motion'
import { Money } from '../ui/Money'
import { StatusBadge, type Status } from '../ui/StatusBadge'
import { Icon } from './icons'
import { Reveal, SectionHeading, Stagger, StaggerItem } from './motion'
import type { Kobo } from '../../types/money'

const k = (naira: number) => (naira * 100) as Kobo

// Illustration: the group chat every organiser knows.
const CHAT: { from: string; text: string; mine?: boolean; receipt?: boolean }[] = [
  { from: 'You', text: 'Good morning all. Please, who has paid for this month?', mine: true },
  { from: 'Ngozi', text: "I've transferred since Monday" },
  { from: 'Ibrahim', text: 'Sent. Check your account', receipt: true },
  { from: 'Funmi', text: 'How much have we collected so far?' },
  { from: 'Tunde', text: 'Did my own enter? I sent it to the old account 😩' },
  { from: 'You', text: 'Abeg everyone resend your screenshots', mine: true },
]

const PAINS = [
  'Payment screenshots buried in endless conversations.',
  'Members constantly asking whether their contributions have been received.',
  'Difficulty knowing who has paid and who is still owing.',
  'Confusion about how much has been collected or paid out.',
  'Arguments caused by missing or unclear transaction records.',
]

function ChatMock() {
  return (
    <div className="rounded-2xl border border-border bg-surface p-4 shadow-[0_24px_60px_-30px_rgba(10,10,10,0.35)] sm:p-5">
      <div className="mb-4 flex items-center gap-3 border-b border-border pb-3">
        <span className="grid size-9 place-items-center rounded-full bg-accent/15 text-accent-strong">
          <Icon name="users" className="size-4" />
        </span>
        <span>
          <span className="block text-sm font-semibold">December Squad 💰</span>
          <span className="block text-xs text-ink-muted">12 members · 47 unread</span>
        </span>
      </div>
      <Stagger gap={0.35} className="flex flex-col gap-2.5">
        {CHAT.map((m, i) => (
          <StaggerItem key={i} className={m.mine ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={
                m.mine
                  ? 'max-w-[85%] rounded-2xl rounded-br-md bg-primary px-3.5 py-2 text-sm text-on-primary'
                  : 'max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-background px-3.5 py-2 text-sm'
              }
            >
              {!m.mine && <span className="block text-xs font-semibold text-accent-strong">{m.from}</span>}
              {m.receipt && (
                <span className="my-1.5 flex h-16 w-40 items-center justify-center gap-2 rounded-lg bg-surface text-xs text-ink-muted ring-1 ring-border">
                  <Icon name="receipt" className="size-4" /> screenshot.jpg
                </span>
              )}
              {m.text}
            </div>
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  )
}

export function ProblemSection() {
  return (
    <section className="border-t border-border bg-surface">
      <div className="mx-auto grid max-w-6xl gap-14 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHeading
            eyebrow="Sound familiar?"
            title={'How many times have you had to ask, "Have you paid?"'}
            intro="One person says they've transferred. Another sends a screenshot. Someone else asks how much has been collected. Before you know it, your WhatsApp is filled with payment receipts, reminders and questions."
          />
          <Stagger className="mt-8 flex flex-col gap-3">
            {PAINS.map((p) => (
              <StaggerItem key={p} className="flex items-start gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-danger/10 text-danger">
                  <Icon name="x" className="size-3" />
                </span>
                <span className="text-ink-muted">{p}</span>
              </StaggerItem>
            ))}
          </Stagger>
          <Reveal className="mt-8">
            <p className="text-lg font-semibold">
              The problem isn't saving together. <span className="text-accent-strong">It's keeping everything organised.</span>
            </p>
          </Reveal>
        </div>
        <Reveal y={30} className="mx-auto w-full max-w-md">
          <ChatMock />
        </Reveal>
      </div>
    </section>
  )
}

const LEDGER: { who: string; what: string; amount: number; status: Status }[] = [
  { who: 'Tunde A.', what: 'Contribution · Round 3', amount: 20000, status: 'confirmed' },
  { who: 'Ngozi O.', what: 'Contribution · Round 3', amount: 20000, status: 'claimed' },
  { who: 'Ibrahim S.', what: 'Contribution · Round 3', amount: 20000, status: 'confirmed' },
  { who: 'Amaka E.', what: 'Payout · Round 2', amount: 80000, status: 'confirmed' },
  { who: 'Funmi B.', what: 'Contribution · Round 3', amount: 20000, status: 'overdue' },
]

function LedgerMock() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-[0_24px_60px_-30px_rgba(10,10,10,0.35)]">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <span className="font-semibold">Group record</span>
        <span className="rounded-full bg-accent/15 px-2.5 py-1 text-xs font-medium text-accent-strong">Up to date</span>
      </div>
      <Stagger gap={0.12} className="divide-y divide-border">
        {LEDGER.map((row) => (
          <StaggerItem key={row.who + row.what} className="flex items-center justify-between gap-3 px-5 py-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium">{row.who}</span>
              <span className="block truncate text-xs text-ink-muted">{row.what}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <Money kobo={k(row.amount)} className="text-sm font-semibold" />
              <StatusBadge status={row.status} />
            </span>
          </StaggerItem>
        ))}
      </Stagger>
    </div>
  )
}

export function SolutionSection() {
  return (
    <section>
      <div className="mx-auto grid max-w-6xl gap-14 px-4 py-24 sm:px-6 lg:grid-cols-2 lg:items-center">
        <Reveal y={30} className="order-2 mx-auto w-full max-w-md lg:order-1">
          <LedgerMock />
        </Reveal>
        <div className="order-1 lg:order-2">
          <SectionHeading
            eyebrow="Meet AjoPay"
            title="A better way to manage money together."
            intro="Bring your savings group into one organised space. Track contributions, review payment receipts, confirm transactions and keep a clear record of your group's financial activity."
          />
          <Reveal delay={0.1}>
            <p className="mt-4 text-lg leading-relaxed text-ink-muted">
              Whether you're running a traditional ajo, managing group savings or collecting money for a shared project, you have the tools to stay organised.
            </p>
          </Reveal>
          <Reveal delay={0.2} className="mt-8 inline-flex items-center gap-3 rounded-xl border border-border bg-surface px-4 py-3">
            <motion.span
              className="grid size-8 place-items-center rounded-full bg-accent text-on-accent"
              initial={{ scale: 0 }}
              whileInView={{ scale: 1 }}
              viewport={{ once: true }}
              transition={{ type: 'spring', stiffness: 300, damping: 15, delay: 0.4 }}
            >
              <Icon name="check" className="size-4" />
            </motion.span>
            <span className="font-medium">Everyone knows what's happening. Nothing gets lost in the chat.</span>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
