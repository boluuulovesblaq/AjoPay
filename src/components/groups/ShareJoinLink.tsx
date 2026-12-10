import { useRef, useState } from 'react'
import { useJoinCode } from '../../api/groups'
import { formatInviteCode } from '../../lib/inviteCode'
import { Button } from '../ui/Button'

const COPY = 'M8 8h12v12H8zM4 16V4h12'
const CHECK = 'M5 12l5 5L20 7'
const SHARE = 'M4 12v8h16v-8M12 3v13M7 8l5-5 5 5'

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  )
}

/**
 * The group's join link with copy and share buttons. Only organizers can read the code
 * (get_invite_code); for anyone else this renders nothing.
 */
export function ShareJoinLink({ groupId, groupName }: { groupId: string; groupName?: string }) {
  const { data, isPending, error } = useJoinCode(groupId)
  const [copied, setCopied] = useState<'yes' | 'selected' | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  if (error) return null
  if (isPending) return <div className="h-48 animate-pulse rounded-2xl bg-surface" />

  const url = `${window.location.origin}/j/${data.code}`
  const message = `Join ${groupName ? `"${groupName}"` : 'my group'} on AjoPay: ${url}`
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator

  async function copy() {
    let ok = false
    try {
      await navigator.clipboard.writeText(url)
      ok = true
    } catch {
      // Clipboard API blocked (some in-app browsers): fall back to selecting the text.
      inputRef.current?.focus()
      inputRef.current?.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        ok = false
      }
    }
    setCopied(ok ? 'yes' : 'selected')
    setTimeout(() => setCopied(null), 2500)
  }

  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border p-5" aria-labelledby="share-title">
      <div>
        <h2 id="share-title" className="font-semibold">Invite members</h2>
        <p className="mt-1 text-sm text-ink-muted">Send this link. People open it, sign in and join.</p>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-border bg-surface p-1.5 pl-3">
        <input
          ref={inputRef}
          readOnly
          value={url}
          aria-label="Join link"
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 bg-transparent font-mono text-sm text-ink outline-none"
        />
        <Button size="md" onClick={copy}>
          <Icon d={copied === 'yes' ? CHECK : COPY} />
          {copied === 'yes' ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p aria-live="polite" className="-mt-2 min-h-0 text-xs text-ink-muted empty:hidden">
        {copied === 'selected' ? 'Link selected. Press copy on your keyboard (Ctrl+C or ⌘C).' : ''}
      </p>

      <p className="text-sm text-ink-muted">
        Or they can tap + and type the code{' '}
        <span className="amount rounded-md bg-surface px-2 py-0.5 font-mono font-semibold tracking-widest text-ink ring-1 ring-border">
          {formatInviteCode(data.code)}
        </span>
      </p>

      <div className="flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-4 text-sm font-medium hover:bg-surface"
        >
          Share on WhatsApp
        </a>
        {canShare && (
          <Button variant="secondary" onClick={() => navigator.share({ title: 'Join on AjoPay', text: message, url }).catch(() => {})}>
            <Icon d={SHARE} />
            More options
          </Button>
        )}
      </div>

      {(data.max_uses || data.expires_at) && (
        <p className="text-xs text-ink-muted">
          {data.max_uses ? `Used ${data.use_count} of ${data.max_uses} times. ` : ''}
          {data.expires_at ? 'This link changes on a timer; copy it fresh before sending.' : ''}
        </p>
      )}
    </section>
  )
}
