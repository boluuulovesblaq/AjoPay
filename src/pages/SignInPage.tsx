import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../auth/AuthProvider'
import { isSupabaseConfigured } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Only allow in-app paths as the post-sign-in destination. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/home'
}

export default function SignInPage() {
  const { user, signInWithMagicLink } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string>()

  if (user) return <Navigate to={next} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = email.trim()
    if (!EMAIL.test(trimmed)) return setError('Enter a valid email address.')
    setError(undefined)
    setSending(true)
    try {
      await signInWithMagicLink(trimmed, next)
      setSentTo(trimmed)
    } catch (err) {
      setError(err instanceof Error && err.message !== 'not_configured' ? err.message : 'Could not send the link. Try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden border-r border-border bg-inverse p-12 text-on-inverse lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -top-24 -right-24 size-80 rounded-full bg-accent/30 blur-3xl" aria-hidden />
        <p className="text-sm font-semibold text-accent">AjoPay</p>
        <div>
          <h2 className="max-w-md text-4xl leading-tight font-bold tracking-tight">Every contribution, confirmed by the person who received it.</h2>
          <ul className="mt-10 space-y-4 text-on-inverse/75">
            {['Held and awaiting totals every member can see', 'No edits, only visible reversals', 'Your money stays in your own bank account'].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-bold text-on-accent" aria-hidden>
                  ✓
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-on-inverse/40">Ajo · Esusu · Group savings · Collections</p>
      </aside>

      {/* Form */}
      <div className="flex items-center justify-center px-4 py-16 sm:px-6">
        <div className="w-full max-w-sm">
          <AnimatePresence mode="wait" initial={false}>
            {sentTo ? (
              <motion.div key="sent" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <span className="grid size-12 place-items-center rounded-2xl bg-accent/15 text-2xl" aria-hidden>
                  ✉
                </span>
                <h1 className="mt-6 text-3xl font-bold tracking-tight">Check your email</h1>
                <p className="mt-3 leading-relaxed text-ink-muted">
                  We sent a sign-in link to <span className="font-medium text-ink">{sentTo}</span>. Open it on this device to continue.
                </p>
                <Button variant="secondary" className="mt-8 w-full" size="lg" onClick={() => setSentTo(undefined)}>
                  Use a different email
                </Button>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <h1 className="text-3xl font-bold tracking-tight">Welcome to AjoPay</h1>
                <p className="mt-3 text-ink-muted">Sign in or create an account. No password needed: we'll email you a link.</p>
                {!isSupabaseConfigured && (
                  <div className="mt-6 flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
                    <span className="mt-0.5 size-2 shrink-0 rounded-full bg-danger" aria-hidden />
                    <p>
                      Sign-in isn't connected yet. Add the Supabase URL and anon key to <code className="text-ink">.env.local</code>.
                    </p>
                  </div>
                )}
                <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-4" noValidate>
                  <Field
                    label="Email address"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    error={error}
                  />
                  <Button type="submit" size="lg" loading={sending} disabled={!isSupabaseConfigured}>
                    Continue with email
                  </Button>
                </form>
                <p className="mt-6 text-xs leading-relaxed text-ink-muted">
                  AjoPay will never ask for your bank PIN, password or OTP.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
