import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Money } from '../components/ui/Money'
import { StatusBadge, type Status } from '../components/ui/StatusBadge'
import type { Kobo } from '../types/money'

const k = (naira: number) => (naira * 100) as Kobo

// Illustration only: what a managed ajo looks like inside the app.
const PREVIEW_MEMBERS: { name: string; initials: string; status: Status }[] = [
  { name: 'Tunde A.', initials: 'TA', status: 'paid' },
  { name: 'Ngozi O.', initials: 'NO', status: 'claimed' },
  { name: 'Ibrahim S.', initials: 'IS', status: 'paid' },
  { name: 'Funmi B.', initials: 'FB', status: 'overdue' },
]

const STEPS = [
  {
    title: 'Start or join a group',
    body: 'Pick a template, set the amount and schedule, and share the join link.',
  },
  {
    title: 'Pay by bank transfer',
    body: 'Send money the way you already do, then mark it as sent with your receipt.',
  },
  {
    title: 'The receiver confirms',
    body: 'Only the person who got the money can confirm it. Then it goes on the record.',
  },
]

const TEMPLATES = [
  { name: 'Ajo circle', body: 'Members pay each other in turn. Everyone gets the pot once.' },
  { name: 'Managed ajo', body: 'An alajo collects every round and pays out to whoever is next.' },
  { name: 'Group savings', body: 'Someone keeps savings for several people, each with a balance.' },
  { name: 'Project fund', body: 'Pool money toward a goal. Every expense has a receipt.' },
  { name: 'Quick collection', body: 'One-off gifts, levies and contributions. Guests can pay too.' },
]

const TRUST = [
  {
    title: 'Held and awaiting, always on show',
    body: 'In groups with a holder, every member sees how much is held and how much is waiting for confirmation. No setting can hide it.',
  },
  {
    title: 'Nothing is ever edited',
    body: 'Mistakes are fixed with a visible reversal. The history of every naira stays intact.',
  },
  {
    title: 'You decide what others see',
    body: 'Show members a head count, names, who has paid, or full amounts.',
  },
  {
    title: 'Every dispute has an owner',
    body: 'Rejections need a reason, and the organizer resolves disputes in the open.',
  },
]

function GroupPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-accent/25 via-accent/5 to-transparent blur-2xl" aria-hidden />
      <div className="rounded-2xl border border-border bg-background p-5 shadow-[0_24px_60px_-20px_rgba(10,10,10,0.25)] sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Managed ajo · Monthly</p>
            <p className="mt-1 text-lg font-semibold">December Squad</p>
          </div>
          <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-on-primary">Round 3 of 6</span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-inverse p-4 text-on-inverse ring-1 ring-border">
            <p className="text-xs text-on-inverse/60">Held</p>
            <Money kobo={k(480000)} className="mt-1 block text-2xl font-semibold" />
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-ink-muted">Awaiting confirmation</p>
            <Money kobo={k(20000)} className="mt-1 block text-2xl font-semibold text-pending" />
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-xs text-ink-muted">
            <span>This round</span>
            <span className="amount">
              <Money kobo={k(60000)} /> of <Money kobo={k(80000)} />
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface">
            <motion.div
              className="h-full rounded-full bg-accent"
              initial={{ width: 0 }}
              animate={{ width: '75%' }}
              transition={{ duration: 0.8, delay: 0.3, ease: 'easeOut' }}
            />
          </div>
        </div>

        <ul className="mt-5 divide-y divide-border">
          {PREVIEW_MEMBERS.map((m) => (
            <li key={m.name} className="flex items-center justify-between py-2.5">
              <span className="flex items-center gap-3 text-sm font-medium">
                <span className="grid size-8 place-items-center rounded-full bg-surface text-xs font-semibold text-ink-muted ring-1 ring-border">
                  {m.initials}
                </span>
                {m.name}
              </span>
              <StatusBadge status={m.status} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export default function LandingPage() {
  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_at_top_left,black_20%,transparent_70%)] opacity-60"
          aria-hidden
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:pt-24 lg:pb-28">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}>
            <p className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-ink-muted">
              <span className="size-1.5 rounded-full bg-accent" aria-hidden />
              Ajo · Esusu · Group savings · Collections
            </p>
            <h1 className="mt-6 text-4xl leading-[1.05] font-bold tracking-tight sm:text-6xl">
              Save together.
              <br />
              Trust the <span className="relative whitespace-nowrap text-accent-strong">
                record
                <svg className="absolute -bottom-2 left-0 w-full text-accent" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 9C50 3 150 3 198 9" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                </svg>
              </span>
              .
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-ink-muted">
              AjoPay keeps the books for your circle: who owes what, who paid, and who confirmed it. Everyone sees the same numbers.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                to="/sign-in"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-medium text-on-primary transition hover:bg-primary/85"
              >
                Start a group
                <span aria-hidden>→</span>
              </Link>
              <a
                href="#how"
                className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-background px-6 font-medium transition hover:bg-surface"
              >
                See how it works
              </a>
            </div>
            <p className="mt-6 text-sm text-ink-muted">AjoPay never holds your money. It moves between your own bank accounts.</p>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, delay: 0.1 }}>
            <GroupPreview />
          </motion.div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="scroll-mt-16 border-t border-border bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold text-accent-strong">How it works</p>
          <h2 className="mt-2 max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">Three steps. No cash changes hands in the app.</h2>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="relative">
                <span className="amount grid size-11 place-items-center rounded-xl bg-accent text-lg font-bold text-on-accent">{i + 1}</span>
                <h3 className="mt-5 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Templates */}
      <section id="templates" className="scroll-mt-16">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold text-accent-strong">Templates</p>
          <h2 className="mt-2 max-w-xl text-3xl font-bold tracking-tight sm:text-4xl">One app for every way your people save.</h2>
          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {TEMPLATES.map((t) => (
              <div
                key={t.name}
                className="group rounded-2xl border border-border bg-background p-5 transition hover:-translate-y-0.5 hover:border-ink hover:shadow-[0_12px_30px_-12px_rgba(10,10,10,0.2)]"
              >
                <span className="block h-1 w-8 rounded-full bg-accent transition-all group-hover:w-12" aria-hidden />
                <h3 className="mt-4 font-semibold">{t.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">{t.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Trust (black) */}
      <section className="border-y border-border bg-inverse text-on-inverse">
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <p className="text-sm font-semibold text-accent">Built for trust</p>
          <h2 className="mt-2 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
            The biggest risk in ajo is not knowing. AjoPay makes it visible.
          </h2>
          <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2">
            {TRUST.map((item) => (
              <div key={item.title} className="border-t border-on-inverse/15 pt-6">
                <h3 className="text-lg font-semibold">{item.title}</h3>
                <p className="mt-2 leading-relaxed text-on-inverse/65">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Call to action */}
      <section>
        <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-accent px-6 py-10 sm:flex-row sm:items-center sm:px-10">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-on-accent sm:text-3xl">Start your circle today.</h2>
              <p className="mt-2 text-on-accent/75">Set it up in a few minutes and share the link on WhatsApp.</p>
            </div>
            <Link
              to="/sign-in"
              className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-primary px-6 font-medium text-on-primary transition hover:bg-primary/85"
            >
              Get started
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}
