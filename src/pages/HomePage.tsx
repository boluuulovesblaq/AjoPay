import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { Card } from '../components/ui/Card'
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
      <Card className="border-pending/20 bg-pending/5 text-sm">
        <span className="font-medium">Action needed:</span> payments to make and claims to confirm will appear here.
      </Card>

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

      <div role="tabpanel" className="flex flex-col items-start gap-4 py-6">
        <p className="text-ink-muted">{active.empty}</p>
        <Link to="/groups/new" className="inline-flex h-10 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white hover:bg-ink/85">
          Create a group
        </Link>
      </div>
    </ScreenPlaceholder>
  )
}
