import type { ReactNode } from 'react'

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
    <section className="flex flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="mt-2 max-w-2xl text-ink-muted">{purpose}</p>
      </header>

      {children}

      <div className="overflow-hidden rounded-2xl border border-border">
        <div className="flex items-center justify-between gap-4 border-b border-border bg-surface px-5 py-3">
          <span className="inline-flex items-center gap-2 text-sm font-medium">
            <span className="size-2 rounded-full bg-accent" aria-hidden />
            Coming next
          </span>
          <span className="amount text-xs text-ink-muted">{requirements.join(' · ')}</span>
        </div>
        {/* Skeleton hint of the content to come */}
        <div className="space-y-3 p-5" aria-hidden>
          <div className="h-4 w-1/3 rounded-full bg-surface" />
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="h-20 rounded-xl bg-surface" />
            <div className="h-20 rounded-xl bg-surface" />
            <div className="h-20 rounded-xl bg-surface" />
          </div>
          <div className="h-4 w-2/3 rounded-full bg-surface" />
          <div className="h-4 w-1/2 rounded-full bg-surface" />
        </div>
        <details className="border-t border-border px-5 py-3 text-sm">
          <summary className="cursor-pointer text-ink-muted hover:text-ink">For developers</summary>
          <p className="mt-2 font-mono text-xs leading-6 text-ink-muted">{calls.join(' · ')}</p>
        </details>
      </div>
    </section>
  )
}
