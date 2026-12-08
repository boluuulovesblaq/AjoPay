import { Link, Outlet } from 'react-router-dom'
import { Logo } from '../ui/Logo'
import { useAuth } from '../../auth/AuthProvider'

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4">
          <Logo />
          <Link
            to={user ? '/home' : '/sign-in'}
            className="rounded-lg bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/85"
          >
            {user ? 'Open app' : 'Sign in'}
          </Link>
        </div>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border py-6 text-center text-sm text-ink-muted">
        AjoPay records contributions. It does not hold or move money.
      </footer>
    </div>
  )
}
