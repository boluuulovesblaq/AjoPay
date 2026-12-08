import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Money } from '../ui/Money'
import { StatusBadge, type Status } from '../ui/StatusBadge'
import { Icon } from './icons'
import type { Kobo } from '../../types/money'

const k = (naira: number) => (naira * 100) as Kobo

// Illustration only: what a managed ajo looks like inside the app.
const MEMBERS: { name: string; initials: string; status: Status }[] = [
  { name: 'Tunde A.', initials: 'TA', status: 'confirmed' },
  { name: 'Ngozi O.', initials: 'NO', status: 'claimed' },
  { name: 'Ibrahim S.', initials: 'IS', status: 'confirmed' },
  { name: 'Funmi B.', initials: 'FB', status: 'overdue' },
]

function GroupPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-8 -z-10 rounded-[2.5rem] bg-gradient-to-br from-accent/30 via-accent/5 to-transparent blur-2xl" aria-hidden />
      <motion.div
        className="rounded-2xl border border-border bg-background p-5 shadow-[0_24px_60px_-20px_rgba(10,10,10,0.3)] sm:p-6"
        animate={{ y: [0, -6, 0] }}
        transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Managed ajo · Monthly</p>
            <p className="mt-1 text-lg font-semibold">December Squad</p>
          </div>
          <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-on-primary">Round 3 of 6</span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-inverse p-4 text-on-inverse ring-1 ring-border">
            <p className="text-xs text-on-inverse/60">Confirmed</p>
            <Money kobo={k(480000)} className="mt-1 block text-xl font-semibold sm:text-2xl" />
          </div>
          <div className="rounded-xl border border-border bg-surface p-4">
            <p className="text-xs text-ink-muted">Awaiting confirmation</p>
            <Money kobo={k(20000)} className="mt-1 block text-xl font-semibold text-pending sm:text-2xl" />
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-xs text-ink-muted">
            <span>This round</span>
            <span className="amount">
              <Money kobo={k(60000)} /> of <Money kobo={k(80000)} />
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface ring-1 ring-border">
            <motion.div
              className="h-full rounded-full bg-accent"
              initial={{ width: 0 }}
              animate={{ width: '75%' }}
              transition={{ duration: 1, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>
        </div>

        <ul className="mt-5 divide-y divide-border">
          {MEMBERS.map((m, i) => (
            <motion.li
              key={m.name}
              className="flex items-center justify-between py-2.5"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.4, delay: 0.7 + i * 0.12 }}
            >
              <span className="flex items-center gap-3 text-sm font-medium">
                <span className="grid size-8 place-items-center rounded-full bg-surface text-xs font-semibold text-ink-muted ring-1 ring-border">
                  {m.initials}
                </span>
                {m.name}
              </span>
              <StatusBadge status={m.status} />
            </motion.li>
          ))}
        </ul>
      </motion.div>

      {/* Floating confirmation toast */}
      <motion.div
        className="absolute -bottom-5 -left-3 flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3 shadow-[0_12px_30px_-12px_rgba(10,10,10,0.35)] sm:-left-8"
        initial={{ opacity: 0, y: 16, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, delay: 1.5, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="grid size-8 place-items-center rounded-full bg-success/15 text-success">
          <Icon name="check" className="size-4" />
        </span>
        <span className="text-sm">
          <span className="block font-medium">Payment confirmed</span>
          <span className="amount text-xs text-ink-muted">
            Tunde A. · <Money kobo={k(20000)} />
          </span>
        </span>
      </motion.div>
    </div>
  )
}

const fadeUp = (delay: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, delay, ease: [0.22, 1, 0.36, 1] as const },
})

export function HeroSection() {
  return (
    <section className="relative overflow-hidden">
      <div
        className="absolute inset-0 -z-10 bg-[linear-gradient(to_right,var(--color-border)_1px,transparent_1px),linear-gradient(to_bottom,var(--color-border)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_top_left,black_20%,transparent_70%)] bg-size-[48px_48px] opacity-60"
        aria-hidden
      />
      <div className="mx-auto grid max-w-6xl items-center gap-16 px-4 pt-14 pb-24 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pt-24 lg:pb-32">
        <div>
          <motion.p
            {...fadeUp(0)}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1 text-xs font-semibold tracking-wide text-ink-muted uppercase"
          >
            <span className="size-1.5 rounded-full bg-accent" aria-hidden />
            Group savings, without the guesswork
          </motion.p>
          <motion.h1 {...fadeUp(0.08)} className="mt-6 text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-6xl">
            Stop chasing people for payment{' '}
            <span className="relative whitespace-nowrap text-accent-strong">
              screenshots
              <motion.span
                className="absolute -bottom-2 left-0 block h-3 w-full origin-left"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.8, delay: 0.6, ease: [0.22, 1, 0.36, 1] }}
                aria-hidden
              >
                <svg className="size-full text-accent" viewBox="0 0 200 12" preserveAspectRatio="none">
                  <path d="M2 9C50 3 150 3 198 9" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                </svg>
              </motion.span>
            </span>
            .
          </motion.h1>
          <motion.div {...fadeUp(0.16)} className="mt-6 max-w-xl">
            <p className="text-lg font-semibold">Managing group savings shouldn't feel like a full-time job.</p>
            <p className="mt-3 text-lg leading-relaxed text-ink-muted">
              From tracking contributions to confirming payments, AjoPay gives your savings group one organised place to manage everything.
              Know who has paid, what's pending and where every confirmed contribution stands.
            </p>
          </motion.div>
          <motion.div {...fadeUp(0.24)} className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/sign-in"
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-medium text-on-primary transition hover:bg-primary/85"
            >
              Create your savings group
              <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <a
              href="#how-it-works"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-border bg-background px-6 font-medium transition hover:bg-surface"
            >
              See how it works
            </a>
          </motion.div>
          <motion.p {...fadeUp(0.32)} className="mt-6 text-sm text-ink-muted">
            Built for ajo, group savings, shared projects and collections.
          </motion.p>
        </div>

        <motion.div {...fadeUp(0.2)} className="mx-auto w-full max-w-md lg:max-w-none">
          <GroupPreview />
        </motion.div>
      </div>
    </section>
  )
}
