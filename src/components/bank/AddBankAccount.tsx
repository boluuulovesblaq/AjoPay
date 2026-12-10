import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import {
  bankErrorMessage,
  useBanks,
  useResolveAccount,
  useSaveBankAccount,
  type Bank,
  type BankAccount,
} from '../../api/bankAccounts'

/** Shown first when the search box is empty: the banks most people use. */
const POPULAR = ['GTBank', 'Access', 'Zenith', 'First Bank', 'UBA', 'OPay', 'Kuda', 'Moniepoint', 'PalmPay', 'Wema']

/**
 * Add a bank account, verified: pick the bank, type the number, we look up the name with
 * Paystack, the person confirms it is theirs, then it is saved. Used anywhere an account is added.
 */
export function AddBankAccount({
  onSaved,
  onCancel,
}: {
  onSaved: (account: Pick<BankAccount, 'id' | 'bank_name' | 'account_number' | 'account_name'>) => void
  onCancel?: () => void
}) {
  const [bank, setBank] = useState<Bank | null>(null)
  const [number, setNumber] = useState('')
  const numberRef = useRef<HTMLInputElement>(null)
  const numberId = useId()

  const resolve = useResolveAccount(bank?.code ?? '', number)
  const save = useSaveBankAccount()
  const complete = number.length === 10

  function changeDetails() {
    setNumber('')
    save.reset()
    requestAnimationFrame(() => numberRef.current?.focus())
  }

  return (
    <div className="grid gap-4 rounded-2xl border border-border bg-surface p-4">
      <BankPicker
        value={bank}
        onChange={(b) => {
          setBank(b)
          save.reset()
          requestAnimationFrame(() => numberRef.current?.focus())
        }}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={numberId} className="text-sm font-medium">Account number</label>
        <input
          ref={numberRef}
          id={numberId}
          value={number}
          onChange={(e) => {
            setNumber(e.target.value.replace(/\D/g, '').slice(0, 10))
            save.reset()
          }}
          inputMode="numeric"
          autoComplete="off"
          placeholder="10 digits"
          aria-describedby={`${numberId}-status`}
          className="amount h-12 rounded-xl border border-border bg-background px-3 font-mono text-lg tracking-wider text-ink placeholder:font-sans placeholder:text-base placeholder:tracking-normal placeholder:text-ink-muted/60 focus:border-ink focus:outline-none"
        />
        {!bank && complete && <p className="text-sm text-ink-muted">Pick the bank to check this account.</p>}
      </div>

      {/* Lookup result: checking → found (confirm) → or not found */}
      <div id={`${numberId}-status`} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {bank && complete && resolve.isFetching && (
            <motion.p key="checking" {...fade} className="flex items-center gap-2 text-sm text-ink-muted">
              <span className="size-4 animate-spin rounded-full border-2 border-ink border-t-transparent" aria-hidden />
              Checking the account…
            </motion.p>
          )}
          {bank && complete && !resolve.isFetching && resolve.isError && (
            <motion.p key="error" {...fade} role="alert" className="text-sm text-danger">
              {bankErrorMessage(resolve.error)}
            </motion.p>
          )}
          {bank && complete && !resolve.isFetching && resolve.data && (
            <motion.div key="found" {...fade} className="grid gap-3 rounded-xl border border-success/30 bg-background p-4">
              <div className="flex items-start gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-success/10 text-success" aria-hidden>
                  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                </span>
                <div className="min-w-0">
                  <p className="text-xs text-ink-muted">Account name</p>
                  <p className="font-semibold">{resolve.data.account_name}</p>
                  <p className="text-sm text-ink-muted">
                    {bank.name} · <span className="amount">{number}</span>
                  </p>
                </div>
              </div>
              <p className="text-sm font-medium">Is this your account?</p>
              {save.isError && <p role="alert" className="text-sm text-danger">{bankErrorMessage(save.error)}</p>}
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button variant="secondary" onClick={changeDetails} disabled={save.isPending}>No, change details</Button>
                <Button
                  loading={save.isPending}
                  onClick={() => save.mutate({ bank_code: bank.code, account_number: number }, { onSuccess: onSaved })}
                >
                  Yes, save account
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {onCancel && (
        <button type="button" onClick={onCancel} className="justify-self-start text-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline">
          Cancel
        </button>
      )}
    </div>
  )
}

const fade = { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: 0.15 } }

/** Searchable bank list (a combobox): Paystack's list has ~200 banks, too many for a plain dropdown. */
function BankPicker({ value, onChange }: { value: Bank | null; onChange: (b: Bank) => void }) {
  const { data, isPending } = useBanks()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()

  const matches = useMemo(() => {
    const banks = data?.banks ?? []
    const q = query.trim().toLowerCase()
    if (!q) {
      const popular = POPULAR.map((p) => banks.find((b) => b.name.toLowerCase().startsWith(p.toLowerCase()))).filter(Boolean) as Bank[]
      return popular.length ? popular : banks.slice(0, 8)
    }
    return banks.filter((b) => b.name.toLowerCase().includes(q)).slice(0, 8)
  }, [data, query])

  function pick(b: Bank) {
    onChange(b)
    setQuery('')
    setOpen(false)
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((i) => Math.min(i + 1, matches.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault()
      pick(matches[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="relative flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">Bank</label>
      <input
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && matches[active] ? `${id}-${matches[active].code}` : undefined}
        value={open ? query : (value?.name ?? '')}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={onKey}
        placeholder={isPending ? 'Loading banks…' : value ? value.name : 'Search for your bank'}
        autoComplete="off"
        className="h-12 rounded-xl border border-border bg-background px-3 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:outline-none"
      />
      {open && (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute top-full z-10 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border border-border bg-background p-1 shadow-lg"
        >
          {!query && <li className="px-3 pt-1.5 pb-1 text-xs font-semibold tracking-wider text-ink-muted uppercase" role="presentation">Popular</li>}
          {matches.length === 0 && <li className="px-3 py-2.5 text-sm text-ink-muted">No bank matches “{query}”.</li>}
          {matches.map((b, i) => (
            <li
              key={b.code}
              id={`${id}-${b.code}`}
              role="option"
              aria-selected={value?.code === b.code}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(b)}
              onMouseEnter={() => setActive(i)}
              className={cn('cursor-pointer rounded-lg px-3 py-2.5 text-sm', i === active && 'bg-surface', value?.code === b.code && 'font-semibold')}
            >
              {b.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
