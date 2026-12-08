import { useState, type FormEvent } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { useAuth } from '../auth/AuthProvider'
import { isSupabaseConfigured } from '../lib/supabase'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Card } from '../components/ui/Card'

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
    <div className="mx-auto max-w-sm px-4 py-16">
      <AnimatePresence mode="wait" initial={false}>
        {sentTo ? (
          <motion.div key="sent" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
            <p className="mt-2 text-ink-muted">
              We sent a sign-in link to <span className="font-medium text-ink">{sentTo}</span>. Open it on this device.
            </p>
            <Button variant="ghost" className="mt-6 -ml-4" onClick={() => setSentTo(undefined)}>
              Use a different email
            </Button>
          </motion.div>
        ) : (
          <motion.div key="form" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <h1 className="text-2xl font-semibold tracking-tight">Sign in to AjoPay</h1>
            <p className="mt-2 text-ink-muted">No password. We'll email you a link.</p>
            {!isSupabaseConfigured && (
              <Card className="mt-6 border-danger/30 text-sm">
                Supabase is not configured. Copy <code>.env.example</code> to <code>.env.local</code> and add the URL and anon key.
              </Card>
            )}
            <form onSubmit={onSubmit} className="mt-6 flex flex-col gap-4" noValidate>
              <Field
                label="Email"
                type="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={error}
              />
              <Button type="submit" size="lg" loading={sending} disabled={!isSupabaseConfigured}>
                Email me a link
              </Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
