import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { normaliseInviteCode } from '../../lib/inviteCode'

/**
 * The panel the + button opens: start a group, or go to a group's join page with a typed code.
 * A bottom sheet on phones, a centred dialog from md up.
 */
export function NewGroupSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const titleId = useId()
  const [mode, setMode] = useState<'choose' | 'join'>('choose')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  // Reset each time it opens; close on Escape; move focus into the panel.
  useEffect(() => {
    if (!open) return
    setMode('choose')
    setCode('')
    setError(null)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    requestAnimationFrame(() => panelRef.current?.querySelector<HTMLElement>('button, input')?.focus())
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [open, onClose])

  function go(path: string) {
    onClose()
    navigate(path)
  }

  function submitCode(e: FormEvent) {
    e.preventDefault()
    const normalised = normaliseInviteCode(code)
    if (!normalised) {
      setError('Codes are 8 letters and numbers, like K7P2-QX9M.')
      return
    }
    go(`/j/${normalised}`)
  }

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center">
          <motion.div
            className="absolute inset-0 bg-black/50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            aria-hidden
          />
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            className="relative w-full rounded-t-3xl border border-border bg-background p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl md:max-w-md md:rounded-3xl md:pb-5"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-border md:hidden" aria-hidden />
            <div className="mb-4 flex items-center justify-between">
              <h2 id={titleId} className="text-lg font-semibold">
                {mode === 'choose' ? 'What would you like to do?' : 'Join with a code'}
              </h2>
              <button type="button" onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-full text-ink-muted hover:bg-surface hover:text-ink">
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                  <path d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>

            {mode === 'choose' ? (
              <div className="grid gap-3">
                <Choice
                  title="Create a group"
                  text="Start an ajo, group savings, project fund or collection."
                  icon="M12 5v14M5 12h14"
                  onClick={() => go('/groups/new')}
                />
                <Choice
                  title="Join with a code"
                  text="Type the code an organizer sent you."
                  icon="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
                  onClick={() => setMode('join')}
                />
              </div>
            ) : (
              <form onSubmit={submitCode} className="grid gap-3" noValidate>
                <label htmlFor="join-code" className="text-sm text-ink-muted">Invite code</label>
                <input
                  id="join-code"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value)
                    setError(null)
                  }}
                  placeholder="K7P2-QX9M"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'join-code-error' : undefined}
                  className="amount h-12 rounded-xl border border-border bg-background px-4 font-mono text-lg uppercase tracking-widest outline-none focus:border-ink aria-invalid:border-danger"
                />
                {error && <p id="join-code-error" className="text-sm text-danger">{error}</p>}
                <div className="mt-2 flex gap-3">
                  <button type="button" onClick={() => setMode('choose')} className="h-11 flex-1 rounded-xl border border-border text-sm font-medium hover:bg-surface">
                    Back
                  </button>
                  <button type="submit" className="h-11 flex-1 rounded-xl bg-primary text-sm font-medium text-on-primary hover:bg-primary/85">
                    Continue
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}

function Choice({ title, text, icon, onClick }: { title: string; text: string; icon: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-4 rounded-2xl border border-border p-4 text-left transition hover:border-ink/30 hover:bg-surface">
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d={icon} />
        </svg>
      </span>
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-ink-muted">{text}</span>
      </span>
    </button>
  )
}
