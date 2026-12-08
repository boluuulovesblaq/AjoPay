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

function GoogleLogo() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

export default function SignInPage() {
  const { user, signInWithMagicLink, signInWithGoogle } = useAuth()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const [sending, setSending] = useState(false)
  const [sentTo, setSentTo] = useState<string>()
  const [resendNotice, setResendNotice] = useState<string>()
  const [cooldown, startCooldown] = useCountdown()
  const [googleLoading, setGoogleLoading] = useState(false)
  // Supabase sends people back here with ?error_description=… if Google sign-in fails.
  const [googleError, setGoogleError] = useState<string | undefined>(() => {
    const fromUrl = params.get('error_description') ?? new URLSearchParams(window.location.hash.slice(1)).get('error_description')
    return fromUrl ? "Google sign-in didn't complete. Try again, or continue with email." : undefined
  })

  if (user) return <Navigate to={next} replace />

  async function send(address: string) {
    setSending(true)
    setError(undefined)
    setResendNotice(undefined)
    try {
      await signInWithMagicLink(address, next)
      setSentTo(address)
      window.scrollTo({ top: 0 })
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

  async function onGoogle() {
    setGoogleError(undefined)
    setGoogleLoading(true)
    try {
      // Come back to this page so a failure can be shown here; on success the user is redirected to `next`.
      await signInWithGoogle(`/sign-in?next=${encodeURIComponent(next)}`)
      // The browser is now leaving for Google, so keep the loading state.
    } catch (err) {
      setGoogleError(friendlyError(err))
      setGoogleLoading(false)
    }
  }

  function backToSignIn() {
    setSentTo(undefined)
    setError(undefined)
    setResendNotice(undefined)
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
                <h1 className="mt-6 text-3xl font-bold tracking-tight">Check your inbox</h1>
                <p className="mt-3 leading-relaxed text-ink-muted">
                  We've sent a secure sign-in link to <span className="font-medium break-words text-ink">{sentTo}</span>.
                </p>
                <p className="mt-3 leading-relaxed text-ink-muted">Open the email and click the link to continue to AjoPay.</p>

                <div className="mt-8 rounded-2xl border border-border bg-surface p-5">
                  <p className="text-sm font-medium">Didn't receive the email?</p>
                  <p className="mt-1 text-sm text-ink-muted">Check your spam or promotions folder, or send a new link.</p>
                  <Button variant="secondary" size="lg" className="mt-4 w-full" onClick={onResend} loading={sending} disabled={cooldown > 0}>
                    {sending ? 'Sending link…' : cooldown > 0 ? <span className="amount">Resend link in {cooldown}s</span> : 'Resend link'}
                  </Button>
                  <div aria-live="polite" className="mt-3 min-h-5 text-sm">
                    {resendNotice && <p className="text-success">{resendNotice}</p>}
                    {error && <p className="text-danger">{error}</p>}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={backToSignIn}
                  className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline"
                >
                  <span aria-hidden>←</span> Back to sign in
                </button>
              </motion.div>
            ) : (
              <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
                <h1 className="text-3xl font-bold tracking-tight">Welcome to AjoPay</h1>
                <p className="mt-2 text-lg font-semibold text-accent-strong">Your savings journey starts here.</p>
                <p className="mt-3 leading-relaxed text-ink-muted">
                  Manage your contributions, stay on top of payments and keep your savings group organised, all in one place.
                </p>

                {!isSupabaseConfigured && (
                  <div className="mt-6 flex gap-3 rounded-xl border border-border bg-surface p-4 text-sm text-ink-muted">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-danger" aria-hidden />
                    <p>
                      Sign-in isn't connected yet. Add the Supabase URL and anon key to <code className="text-ink">.env.local</code>.
                    </p>
                  </div>
                )}

                <Button
                  variant="secondary"
                  size="lg"
                  className="mt-8 w-full"
                  onClick={onGoogle}
                  loading={googleLoading}
                  disabled={!isSupabaseConfigured || sending}
                >
                  {!googleLoading && <GoogleLogo />}
                  {googleLoading ? 'Opening Google…' : 'Continue with Google'}
                </Button>
                {googleError && (
                  <p className="mt-3 text-sm text-danger" role="alert">
                    {googleError}
                  </p>
                )}

                <div className="my-6 flex items-center gap-4 text-xs font-medium text-ink-muted" role="separator">
                  <span className="h-px flex-1 bg-border" />
                  Or continue with email
                  <span className="h-px flex-1 bg-border" />
                </div>

                <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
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
                  <Button type="submit" size="lg" loading={sending} disabled={!isSupabaseConfigured || googleLoading}>
                    {sending ? 'Sending link…' : 'Continue with email'}
                  </Button>
                </form>
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">We'll send you a secure sign-in link to your email. No password required.</p>

                <div className="mt-8 rounded-xl bg-surface px-4 py-3 text-sm leading-relaxed text-ink-muted">
                  <p>
                    <span className="font-medium text-ink">New to AjoPay?</span> Your account will be created when you continue.
                  </p>
                  <p className="mt-1">
                    <span className="font-medium text-ink">Already have an account?</span> Welcome back.
                  </p>
                </div>

                <p className="mt-8 border-t border-border pt-6 text-xs leading-relaxed text-ink-muted">
                  By continuing, you agree to our <span className="font-semibold text-ink">Terms of Service</span> and{' '}
                  <span className="font-semibold text-ink">Privacy Policy</span>.
                </p>

                {/* Brand sign-off (phones; desktop shows it in the side panel) */}
                <div className="mt-10 lg:hidden">
                  <p className="font-bold">
                    Ajo<span className="text-accent-strong">Pay</span>
                  </p>
                  <p className="mt-1 text-sm text-ink-muted">Your money. Your people. One clear record.</p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}
