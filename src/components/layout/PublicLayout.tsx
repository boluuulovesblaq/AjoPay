import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Logo } from '../ui/Logo'
import { useAuth } from '../../auth/AuthProvider'
import { ThemeToggleButton } from '../../theme/ThemeToggle'
import { cn } from '../../lib/cn'

// "/#…" so the links also work from other public pages.
const SECTIONS = [
  { href: '/#how-it-works', label: 'How It Works' },
  { href: '/#features', label: 'Features' },
  { href: '/#who-its-for', label: "Who It's For" },
  { href: '/#faq', label: 'FAQ' },
]

export function PublicLayout() {
  const { user } = useAuth()
  const { pathname, hash } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => setMenuOpen(false), [pathname, hash])
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const onSignIn = pathname === '/sign-in'

  return (
    <div className="flex min-h-dvh flex-col">
      <header
        className={cn(
          'sticky top-0 z-30 border-b backdrop-blur-md transition-colors',
          scrolled || menuOpen ? 'border-border bg-background/90' : 'border-transparent bg-background/60',
        )}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Sections">
            {SECTIONS.map((s) => (
              <a key={s.href} href={s.href} className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted transition hover:text-ink">
                {s.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-2">
            <ThemeToggleButton />
            {user ? (
              <Link to="/home" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary/85">
                Open app
              </Link>
            ) : onSignIn ? (
              <Link to="/" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink">
                ← Back to home
              </Link>
            ) : (
              <>
                <Link to="/sign-in" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface sm:block">
                  Sign in
                </Link>
                <Link to="/sign-in" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary/85">
                  Get Started
                </Link>
              </>
            )}
            {!onSignIn && (
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-expanded={menuOpen}
                aria-controls="mobile-menu"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                className="grid size-9 place-items-center rounded-lg text-ink hover:bg-surface lg:hidden"
              >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
                  <path d={menuOpen ? 'M6 6l12 12' : 'M4 7h16'} />
                  <path d={menuOpen ? 'M6 18L18 6' : 'M4 17h16'} />
                </svg>
              </button>
            )}
          </div>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              id="mobile-menu"
              aria-label="Sections"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-border lg:hidden"
            >
              <div className="mx-auto flex max-w-6xl flex-col px-4 py-3 sm:px-6">
                {SECTIONS.map((s) => (
                  <a key={s.href} href={s.href} onClick={() => setMenuOpen(false)} className="rounded-lg px-2 py-3 font-medium hover:bg-surface">
                    {s.label}
                  </a>
                ))}
                {!user && (
                  <Link to="/sign-in" className="rounded-lg px-2 py-3 font-medium hover:bg-surface sm:hidden">
                    Sign in
                  </Link>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div>
            <Logo />
            <p className="mt-3 text-sm text-ink-muted">Saving together. Staying accountable.</p>
          </div>
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Footer">
            {SECTIONS.filter((s) => s.label !== "Who It's For").map((s) => (
              <a key={s.href} href={s.href} className="text-ink-muted transition hover:text-ink">
                {s.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="border-t border-border">
          <p className="amount mx-auto max-w-6xl px-4 py-6 text-sm text-ink-muted sm:px-6">© {new Date().getFullYear()} AjoPay. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}
