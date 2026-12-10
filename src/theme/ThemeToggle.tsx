import { useId } from 'react'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { useTheme, type ThemeMode } from './ThemeProvider'
import { ICON_BUTTON } from '../components/ui/iconButton'

const SUN = 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.66-5.66 1.41-1.41M4.93 19.07l1.41-1.41m0-11.32L4.93 4.93m14.14 14.14-1.41-1.41M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z'
const MOON = 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'
const MONITOR = 'M3 4h18v12H3zM8 20h8m-4-4v4'

function Icon({ d, className }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-4', className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/** Small icon button for headers: flips between light and dark. `boxed` matches the app's icon row. */
export function ThemeToggleButton({ className, boxed = false }: { className?: string; boxed?: boolean }) {
  const { resolved, toggle } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
      className={cn(boxed ? ICON_BUTTON : 'grid size-9 place-items-center rounded-lg text-ink-muted transition hover:bg-surface hover:text-ink', className)}
    >
      <motion.span key={resolved} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={{ duration: 0.2 }}>
        <Icon d={resolved === 'dark' ? MOON : SUN} className="size-[18px]" />
      </motion.span>
    </button>
  )
}

const OPTIONS: { value: ThemeMode; label: string; icon: string }[] = [
  { value: 'light', label: 'Light', icon: SUN },
  { value: 'dark', label: 'Dark', icon: MOON },
  { value: 'system', label: 'System', icon: MONITOR },
]

/** Three-way control for settings: Light / Dark / System. `compact` shows icons only (sidebar). */
export function ThemeSelector({ compact = false }: { compact?: boolean }) {
  const { mode, setMode } = useTheme()
  const pillId = useId() // each selector animates its own pill, even with two on screen
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn('inline-grid grid-cols-3 gap-1 rounded-xl border border-border bg-surface p-1', compact && 'w-full')}>
      {OPTIONS.map((o) => {
        const active = mode === o.value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={compact ? o.label : undefined}
            title={compact ? o.label : undefined}
            onClick={() => setMode(o.value)}
            className={cn('relative flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition', compact ? 'px-2' : 'px-4', active ? 'text-on-primary' : 'text-ink-muted hover:text-ink')}
          >
            {active && <motion.span layoutId={`theme-pill-${pillId}`} className="absolute inset-0 rounded-lg bg-primary" transition={{ duration: 0.2 }} />}
            <span className="relative flex items-center gap-2">
              <Icon d={o.icon} />
              {!compact && o.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
