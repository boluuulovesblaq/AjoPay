import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Icon } from './icons'
import { Reveal, SectionHeading, Stagger, StaggerItem } from './motion'

export function FinalCta() {
  return (
    <section>
      <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
        <Reveal y={30}>
          <div className="relative overflow-hidden rounded-3xl bg-accent px-6 py-14 text-center sm:px-12 sm:py-20">
            {/* Slow-moving rings for depth */}
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="absolute top-1/2 left-1/2 rounded-full border border-on-accent/10"
                style={{ width: 320 + i * 220, height: 320 + i * 220, x: '-50%', y: '-50%' }}
                animate={{ scale: [1, 1.06, 1], opacity: [0.6, 1, 0.6] }}
                transition={{ duration: 6, delay: i * 0.8, repeat: Infinity, ease: 'easeInOut' }}
                aria-hidden
              />
            ))}
            <div className="relative">
              <h2 className="text-3xl font-bold tracking-tight text-balance text-on-accent sm:text-5xl">Your next savings group deserves better.</h2>
              <p className="mx-auto mt-4 max-w-xl text-lg text-on-accent/80">
                Less chasing. Less confusion. Better organised contributions. Bring your people together and give your savings group a clearer
                way to manage every contribution.
              </p>
              <Link
                to="/sign-in"
                className="group mt-8 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#0a0a0a] px-7 font-medium text-white transition hover:bg-[#0a0a0a]/85"
              >
                Get started with AjoPay
                <Icon name="arrow" className="size-4 transition-transform group-hover:translate-x-0.5" />
              </Link>
              <p className="mt-4 text-sm text-on-accent/70">Start organising your savings today.</p>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  )
}

const FAQS = [
  {
    q: 'Does AjoPay hold my money?',
    a: "No. AjoPay's first version is a shared savings ledger. Members transfer money directly to the designated recipient through their bank. AjoPay records and tracks the transactions but does not hold or transfer funds.",
  },
  { q: 'Can I create a traditional ajo group?', a: 'Yes. You can create rotating savings groups, set contribution schedules and manage payout arrangements.' },
  {
    q: 'How do payments get confirmed?',
    a: 'The person making the payment submits a payment claim with a transfer receipt. The recipient reviews the claim and confirms or rejects it.',
  },
  {
    q: 'Can members see what everyone has contributed?',
    a: "That depends on the group's visibility settings. Members always have access to their own full records, while organisers have access to the full group records.",
  },
  { q: 'Can people contribute without an AjoPay account?', a: 'Yes. Eligible managed groups can accept one-time contributions through guest contribution links.' },
  {
    q: 'What types of groups can I create?',
    a: 'You can create traditional ajo circles, managed savings groups, individual group savings, project funds and one-time collections.',
  },
]

function FaqItem({ q, a, open, onToggle }: { q: string; a: string; open: boolean; onToggle: () => void }) {
  const id = useId()
  return (
    <div className="border-b border-border">
      <h3>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-6 py-5 text-left font-semibold transition hover:text-accent-strong"
        >
          {q}
          <motion.span
            animate={{ rotate: open ? 45 : 0 }}
            transition={{ duration: 0.2 }}
            className={open ? 'grid size-8 shrink-0 place-items-center rounded-full bg-accent text-on-accent' : 'grid size-8 shrink-0 place-items-center rounded-full bg-surface ring-1 ring-border'}
          >
            <Icon name="plus" className="size-4" />
          </motion.span>
        </button>
      </h3>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={id}
            role="region"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <p className="max-w-2xl pb-6 leading-relaxed text-ink-muted">{a}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function FaqSection() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="scroll-mt-16 border-t border-border">
      <div className="mx-auto grid max-w-6xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[1fr_1.6fr]">
        <SectionHeading eyebrow="FAQ" title="Frequently asked questions" intro="Everything you might want to know before starting your group." />
        <Stagger gap={0.06} className="border-t border-border">
          {FAQS.map((f, i) => (
            <StaggerItem key={f.q}>
              <FaqItem q={f.q} a={f.a} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  )
}
