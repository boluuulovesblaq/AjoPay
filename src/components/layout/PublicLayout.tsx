import { Link, Outlet, useLocation } from 'react-router-dom'
import { Logo } from '../ui/Logo'
import { useAuth } from '../../auth/AuthProvider'
import { ThemeToggleButton } from '../../theme/ThemeToggle'

export function PublicLayout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const onLanding = pathname === '/'

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-1 sm:gap-2" aria-label="Main">
            {onLanding && (
              <>
                <a href="#how" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:block">
                  How it works
                </a>
                <a href="#templates" className="hidden rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink sm:block">
                  Templates
                </a>
              </>
            )}
            <ThemeToggleButton />
            {user ? (
              <Link to="/home" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary/85">
                Open app
              </Link>
            ) : pathname === '/sign-in' ? (
              <Link to="/" className="rounded-lg px-3 py-2 text-sm font-medium text-ink-muted hover:text-ink">
                ← Back to home
              </Link>
            ) : (
              <>
                <Link to="/sign-in" className="rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-surface">
                  Sign in
                </Link>
                <Link to="/sign-in" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:bg-primary/85">
                  Get started
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Logo />
          <p>AjoPay records contributions. It never holds or moves your money.</p>
          <p className="amount">© {new Date().getFullYear()} AjoPay</p>
        </div>
      </footer>
    </div>
  )
}
