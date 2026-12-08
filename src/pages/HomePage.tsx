import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { Money } from '../components/ui/Money'
import type { Kobo } from '../types/money'
import { ScreenPlaceholder } from './ScreenPlaceholder'

const TABS = [
  { id: 'saving', label: "I'm saving", empty: "You're not saving in any group yet. Open a join link from an organizer, or start your own group." },
  { id: 'holding', label: 'Saving with me', empty: "You don't hold money for any group yet." },
] as const

type TabId = (typeof TABS)[number]['id']

export default function HomePage() {
  const [tab, setTab] = useState<TabId>('saving')
  const active = TABS.find((t) => t.id === tab)!

  return (
    <ScreenPlaceholder
      title="Home"
      purpose="Every group you save in or hold for, combined totals, and what needs your action."
      requirements={['FR-25']}
      calls={['get_my_dashboard']}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl bg-inverse p-5 text-on-inverse ring-1 ring-border">
          <p className="text-sm text-on-inverse/60">I'm saving</p>
          <Money kobo={0 as Kobo} className="mt-2 block text-3xl font-semibold" />
          <p className="mt-1 text-xs text-on-inverse/50">across 0 groups</p>
        </div>
        <div className="rounded-2xl border border-border p-5">
          <p className="text-sm text-ink-muted">Saving with me</p>
          <Money kobo={0 as Kobo} className="mt-2 block text-3xl font-semibold" />
          <p className="mt-1 text-xs text-ink-muted">held for others</p>
        </div>
        <div className="rounded-2xl border border-accent/40 bg-accent/5 p-5">
          <p className="text-sm text-ink-muted">Action needed</p>
          <p className="amount mt-2 text-3xl font-semibold">0</p>
          <p className="mt-1 text-xs text-ink-muted">payments to make or confirm</p>
        </div>
      </div>

      <div role="tablist" aria-label="Groups" className="flex gap-6 border-b border-border">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn('relative pb-3 text-sm font-medium', tab === t.id ? 'text-ink' : 'text-ink-muted hover:text-ink')}
          >
            {t.label}
            {tab === t.id && <motion.span layoutId="home-tab" className="absolute inset-x-0 -bottom-px h-0.5 bg-accent" />}
          </button>
        ))}
      </div>

      <div role="tabpanel" className="flex flex-col items-start gap-4 rounded-2xl border border-dashed border-border p-8">
        <p className="text-ink-muted">{active.empty}</p>
        <Link to="/groups/new" className="inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary/85">
          Create a group
        </Link>
      </div>
    </ScreenPlaceholder>
  )
}
