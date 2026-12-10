import { useCallback, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Logo } from '../ui/Logo'
import { useAuth } from '../../auth/AuthProvider'
import { useDashboard } from '../../api/dashboard'
import { cn } from '../../lib/cn'
import { ThemeSelector, ThemeToggleButton } from '../../theme/ThemeToggle'
import { NewGroupSheet } from './NewGroupSheet'
import { NotificationBell } from '../ui/NotificationBell'
import { HideAmountsButton } from '../ui/HideAmountsButton'

interface NavItem {
  to: string
  label: string
  icon: string
  /** Whether this item is the current page. */
  match: (path: string, hash: string) => boolean
}

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  groups: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  activity: 'M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4',
  profile: 'M20 21a8 8 0 1 0-16 0M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  bank: 'M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 21h18M12 3l9 5H3z',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  plus: 'M12 5v14M5 12h14',
  signOut: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
}

const HOME: NavItem = { to: '/home', label: 'Home', icon: ICONS.home, match: (p) => p === '/home' }
const GROUPS: NavItem = {
  to: '/groups',
  label: 'Groups',
  icon: ICONS.groups,
  match: (p) => p === '/groups' || (p.startsWith('/groups/') && p !== '/groups/new') || p.startsWith('/transactions/'),
}
const ACTIVITY: NavItem = { to: '/history', label: 'Activity', icon: ICONS.activity, match: (p) => p === '/history' }
const PROFILE: NavItem = { to: '/profile', label: 'Profile', icon: ICONS.profile, match: (p) => p === '/profile' }

/** Settings that live inside Profile on phones; listed one by one in the sidebar. */
const ACCOUNT: NavItem[] = [
  { to: '/profile', label: 'My details', icon: ICONS.profile, match: (p, h) => p === '/profile' && (h === '' || h === '#details') },
  { to: '/profile#bank-accounts', label: 'Bank accounts', icon: ICONS.bank, match: (p, h) => p === '/profile' && h === '#bank-accounts' },
  { to: '/profile#notifications', label: 'Notifications', icon: ICONS.bell, match: (p, h) => p === '/profile' && h === '#notifications' },
]

function Icon({ d, className = 'size-5' }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

export function AppLayout() {
  const { pathname, hash } = useLocation()
  const [sheetOpen, setSheetOpen] = useState(false)
  const openSheet = useCallback(() => setSheetOpen(true), [])
  const closeSheet = useCallback(() => setSheetOpen(false), [])

  return (
    <div className="min-h-dvh md:pl-64">
      <Sidebar pathname={pathname} hash={hash} onNew={openSheet} />

      {/* Top bar: logo on phones (the sidebar has it on bigger screens), quick actions on the right. */}
      <header className="sticky top-0 z-10 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6 md:justify-end md:px-10">
          <span className="md:hidden">
            <Logo to="/home" />
          </span>
          <TopActions />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-8 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:px-10 md:pb-12">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomBar pathname={pathname} hash={hash} onNew={openSheet} />
      <NewGroupSheet open={sheetOpen} onClose={closeSheet} />
    </div>
  )
}

function Sidebar({ pathname, hash, onNew }: { pathname: string; hash: string; onNew: () => void }) {
  const { user, signOut } = useAuth()
  const { data } = useDashboard()
  const unread = data?.unread_notifications ?? 0
  const actions = data ? data.totals.to_pay_count + data.totals.to_confirm_count + data.totals.open_dispute_count : 0
  const name = (user?.user_metadata?.full_name as string | undefined) ?? user?.email ?? ''

  const link = (item: NavItem, badge?: number) => {
    const active = item.match(pathname, hash)
    return (
      <li key={item.to + item.label}>
        <Link
          to={item.to}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
            active ? 'bg-surface text-ink ring-1 ring-border' : 'text-ink-muted hover:bg-surface hover:text-ink',
          )}
        >
          <Icon d={item.icon} className={cn('size-5', active && 'text-accent-strong')} />
          <span className="flex-1">{item.label}</span>
          {badge ? (
            <span className="amount grid min-w-5 place-items-center rounded-full bg-accent px-1.5 text-xs font-semibold text-on-accent">{badge}</span>
          ) : null}
        </Link>
      </li>
    )
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-border bg-background md:flex" aria-label="Sidebar">
      <div className="flex h-16 items-center px-5">
        <Logo to="/home" />
      </div>

      <div className="flex flex-1 flex-col gap-6 overflow-y-auto px-3 pb-4">
        <button
          type="button"
          onClick={onNew}
          aria-haspopup="dialog"
          className="mx-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-on-primary transition hover:bg-primary/85"
        >
          <Icon d={ICONS.plus} className="size-4" />
          New group or join
        </button>

        <nav aria-label="Main">
          <ul className="flex flex-col gap-1">
            {link(HOME, actions)}
            {link(GROUPS)}
            {link(ACTIVITY)}
          </ul>
        </nav>

        <nav aria-label="Account">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-ink-muted">Account</p>
          <ul className="flex flex-col gap-1">
            {link(ACCOUNT[0])}
            {link(ACCOUNT[1])}
            {link(ACCOUNT[2], unread)}
          </ul>
          <div className="mt-4 px-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-muted">Appearance</p>
            <ThemeSelector compact />
          </div>
        </nav>
      </div>

      <div className="flex items-center gap-3 border-t border-border p-4">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary" aria-hidden>
          {name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{name}</p>
          {user?.email && name !== user.email && <p className="truncate text-xs text-ink-muted">{user.email}</p>}
        </div>
        <button type="button" onClick={signOut} aria-label="Sign out" title="Sign out" className="grid size-9 place-items-center rounded-lg text-ink-muted hover:bg-surface hover:text-ink">
          <Icon d={ICONS.signOut} className="size-5" />
        </button>
      </div>
    </aside>
  )
}

/** Hide amounts, notifications and light/dark, side by side. */
function TopActions() {
  const { data } = useDashboard()
  return (
    <div className="flex items-center gap-2">
      <HideAmountsButton />
      <NotificationBell count={data?.unread_notifications ?? 0} />
      <ThemeToggleButton boxed />
    </div>
  )
}

/** Phones: 4 tabs around a raised black + button. */
function BottomBar({ pathname, hash, onNew }: { pathname: string; hash: string; onNew: () => void }) {
  const tab = (item: NavItem) => {
    const active = item.match(pathname, hash)
    return (
      <Link
        key={item.to}
        to={item.to}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
          active ? 'text-accent-strong' : 'text-ink-muted hover:text-ink',
        )}
      >
        <Icon d={item.icon} className={cn('size-6', active && 'stroke-[2.2]')} />
        {item.label}
      </Link>
    )
  }

  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
      <div className="grid h-16 grid-cols-5">
        {tab(HOME)}
        {tab(GROUPS)}
        <div className="flex justify-center">
          <button
            type="button"
            onClick={onNew}
            aria-label="Create or join a group"
            aria-haspopup="dialog"
            className="-mt-5 grid size-14 place-items-center rounded-full bg-primary text-on-primary shadow-lg ring-4 ring-background transition active:scale-95"
          >
            <Icon d={ICONS.plus} className="size-7" />
          </button>
        </div>
        {tab(ACTIVITY)}
        {tab(PROFILE)}
      </div>
    </nav>
  )
}
