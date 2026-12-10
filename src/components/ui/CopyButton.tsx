import { useState } from 'react'
import { cn } from '../../lib/cn'

/**
 * Copies `text`. Where the clipboard is blocked (some in-app browsers) it falls back to execCommand,
 * and failing that says so, so the person can copy the visible text by hand.
 */
export function CopyButton({ text, label = 'Copy', className }: { text: string; label?: string; className?: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')

  async function copy() {
    let ok = false
    try {
      await navigator.clipboard.writeText(text)
      ok = true
    } catch {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      try {
        ok = document.execCommand('copy')
      } catch {
        ok = false
      }
      area.remove()
    }
    setState(ok ? 'copied' : 'failed')
    setTimeout(() => setState('idle'), 2000)
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-live="polite"
      className={cn(
        'inline-flex h-8 shrink-0 items-center rounded-lg border border-border px-3 text-xs font-medium transition hover:bg-surface',
        state === 'copied' && 'border-success/40 text-success',
        className,
      )}
    >
      {state === 'copied' ? 'Copied' : state === 'failed' ? 'Select to copy' : label}
    </button>
  )
}
