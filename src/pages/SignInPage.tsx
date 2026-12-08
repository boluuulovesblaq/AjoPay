import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../auth/AuthProvider'
import { isSupabaseConfigured } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Logo } from '../components/ui/Logo'

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Only allow in-app paths as the post-sign-in destination. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/home'
}

const RESEND_SECONDS = 60 // Supabase allows one magic link per email per 60 seconds by default

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : ''
  if (/rate limit|too many|security purposes/i.test(msg)) return 'Too many attempts. Wait a minute, then try again.'
  if (msg && msg !== 'not_configured') return msg
  return "We couldn't send the link. Check your connection and try again."
}

/** Counts down once per second while above zero. */
function useCountdown(): [number, (seconds: number) => void] {
  const [left, setLeft] = useState(0)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => setLeft((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [left])
  return [left, setLeft]
}

export default function SignInPage() {
  const { user, signInWithMagicLink } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string>()
  const [resendNotice, setResendNotice] = useState<string>()
  const [cooldown, startCooldown] = useCountdown()

  if (user) return <Navigate to={next} replace />

  async function send(address: string) {
    setSending(true)
    setError(undefined)
    setResendNotice(undefined)
    try {
      await signInWithMagicLink(address, next)
      setSentTo(address)
      startCooldown(RESEND_SECONDS)
      return true
    } catch (err) {
      setError(friendlyError(err))
      return false
    } finally {
      setSending(false)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = email.trim()
    if (!EMAIL.test(trimmed)) return setError('Enter a valid email address, like name@example.com.')
    await send(trimmed)
  }

  async function onResend() {
    if (!sentTo || cooldown > 0) return
    if (await send(sentTo)) setResendNotice('A new link is on its way.')
  }

  return (
    <div className="grid min-h-[calc(100dvh-4rem)] lg:grid-cols-2">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden border-r border-border bg-inverse p-12 text-on-inverse lg:flex lg:flex-col lg:justify-between">
        <motion.div
          className="absolute -top-24 -right-24 size-80 rounded-full bg-accent/30 blur-3xl"
          animate={{ scale: [1, 1.12, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
        <Logo inverted />
        <div className="relative">
          <h2 className="max-w-md text-4xl leading-tight font-bold tracking-tight">
            Your money. Your people. <span className="text-accent">One clear record.</span>
          </h2>
          <ul className="mt-10 space-y-4 text-on-inverse/75">
            {['Know who has paid and what is still pending', 'Every payment confirmed by the person who received it', 'AjoPay never holds your money'].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-[10px] font-bold text-on-accent" aria-hidden>
                  ✓
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-on-inverse/40">Ajo · Group savings · Project funds · Collections</p>
      </aside>

      {/* Form */}
      <div className="flex items-center justify-center px-4 py-12 sm:px-6 sm:py-16">
        <div className="w-full max-w-sm">
          <AnimatePresence mode="wait" initial={false}>
            {sentTo ? (
              <motion.div key="sent" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                <motion.span
                  className="grid size-14 place-items-center rounded-2xl bg-accent text-on-accent"
                  initial={{ scale: 0.6, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                  aria-hidden
                >
                  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 5h18v14H3zM3 7l9 6 9-6" />
                  </svg>
                </motion.span>
                <h1 className="mt-6 text-3xl font-bold tracking-tight">Check your email</h1>
                <p className="mt-3 leading-relaxed text-ink-muted">
                  We sent a secure sign-in link to <span className="font-medium break-words text-ink">{sentTo}</span>. Open it on this device to continue.
                </p>
                <p className="mt-3 text-sm text-ink-muted">Can't find it? Check your spam or promotions folder.</p>

                <div className="mt-8 flex flex-col gap-3">
                  <Button variant="secondary" size="lg" onClick={onResend} loading={sending} disabled={cooldown > 0}>
                    {sending ? 'Sending link…' : cooldown > 0 ? (
                      <span className="amount">Resend link in {cooldown}s</span>
                    ) : (
                      'Resend link'
                    )}
                  </Button>
                  <button
                    type="button"
                    className="self-center text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
                    onClick={() => {
                      setSentTo(undefined)
                      setError(undefined)
                      setResendNotice(undefined)
                    }}
                  >
                    Use a different email
                  </button>
                </div>
                <div aria-live="polite" className="mt-4 min-h-5 text-sm">
                  {resendNotice && <p className="text-success">{resendNotice}</p>}
                  {error && <p className="text-danger">{error}</p>}
                </div>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                <p className="text-sm font-semibold text-accent-strong">Your savings journey starts here.</p>
                <h1 className="mt-2 text-3xl font-bold tracking-tight">Welcome to AjoPay</h1>
                <p className="mt-3 leading-relaxed text-ink-muted">
                  Manage your contributions, keep track of payments and stay connected with your savings group.
                </p>

                {!isSupabaseConfigured && (
                  <div className="mt-6 flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-danger" aria-hidden />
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
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      if (error) setError(undefined)
                    }}
                    error={error}
                  />
                  <Button type="submit" size="lg" loading={sending} disabled={!isSupabaseConfigured}>
                    {sending ? 'Sending link…' : 'Continue with email'}
                  </Button>
                </form>

                <p className="mt-4 text-sm leading-relaxed text-ink-muted">
                  We'll send you a secure link to access your account. No password needed.
                </p>
                <p className="mt-2 text-sm leading-relaxed text-ink-muted">Already have an account? Just enter your email to sign in.</p>

                <p className="mt-10 border-t border-border pt-6 text-xs leading-relaxed text-ink-muted">
                  By continuing, you agree to our Terms of Service and Privacy Policy.
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
