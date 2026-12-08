import type { ReactNode } from 'react'
import { Card } from '../components/ui/Card'

interface Props {
  title: string
  purpose: string
  requirements: string[]
  /** RPCs / edge functions this screen will call. */
  calls: string[]
  children?: ReactNode
}

/** Stand-in for a screen that is not built yet: says what it is for and what it will call. */
export function ScreenPlaceholder({ title, purpose, requirements, calls, children }: Props) {
  return (
    <section className="flex flex-col gap-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-ink-muted">{purpose}</p>
      </header>
      {children}
      <Card className="border-dashed">
        <p className="text-sm font-medium">Not built yet</p>
        <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-[8rem_1fr]">
          <dt className="text-ink-muted">Requirements</dt>
          <dd>{requirements.join(', ')}</dd>
          <dt className="text-ink-muted">Backend calls</dt>
          <dd className="font-mono text-xs leading-6">{calls.join(' · ')}</dd>
        </dl>
      </Card>
    </section>
  )
}
