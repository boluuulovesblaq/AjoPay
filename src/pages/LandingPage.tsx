import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Card } from '../components/ui/Card'

const STEPS = [
  { title: 'Start or join a group', body: 'Pick a template: ajo circle, managed ajo, group savings, project fund or a quick collection. Share the join link.' },
  { title: 'Pay by bank transfer', body: "Send money the way you already do. Mark it as sent and attach the receipt. AjoPay never holds your money." },
  { title: 'The receiver confirms', body: 'Only the person who got the money can confirm it. Every confirmed payment goes on a record nobody can edit.' },
]

const TRUST = [
  { title: 'Held and awaiting, always visible', body: 'In groups with a holder, every member sees how much is held and how much is waiting to be confirmed.' },
  { title: 'No silent edits', body: 'Mistakes are fixed with a visible reversal, never by changing history.' },
  { title: 'You choose what others see', body: 'Show members a count, names, payment status, or full amounts.' },
]

export default function LandingPage() {
  return (
    <>
      <section className="mx-auto max-w-5xl px-4 pt-16 pb-12 sm:pt-24">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
          <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
            Save together, with a record <span className="text-accent-strong">everyone trusts</span>.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink-muted">
            AjoPay keeps the books for your ajo, esusu, group savings and collections: who owes what, who paid, and who confirmed it.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link to="/sign-in" className="inline-flex h-12 items-center justify-center rounded-lg bg-ink px-6 font-medium text-white hover:bg-ink/85">
              Get started
            </Link>
            <a href="#how" className="inline-flex h-12 items-center justify-center rounded-lg border border-border px-6 font-medium hover:bg-surface">
              How it works
            </a>
          </div>
        </motion.div>
      </section>

      <section id="how" className="mx-auto max-w-5xl scroll-mt-20 px-4 py-12">
        <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {STEPS.map((step, i) => (
            <Card key={step.title} className="bg-background">
              <span className="amount text-sm font-semibold text-accent-strong">0{i + 1}</span>
              <h3 className="mt-2 font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{step.body}</p>
            </Card>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12">
        <h2 className="text-2xl font-semibold tracking-tight">Built for trust</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {TRUST.map((item) => (
            <div key={item.title} className="border-l-2 border-accent pl-4">
              <h3 className="font-semibold">{item.title}</h3>
              <p className="mt-1 text-sm text-ink-muted">{item.body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
