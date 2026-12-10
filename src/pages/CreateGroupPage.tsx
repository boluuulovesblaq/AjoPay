import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { cn } from '../lib/cn'
import { parseNairaToKobo } from '../lib/money'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import type { GroupTemplate } from '../api/dashboard'
import { AddBankAccount } from '../components/bank/AddBankAccount'
import { VerifiedBadge } from '../components/bank/VerifiedBadge'
import { useMyBankAccounts } from '../api/bankAccounts'
import {
  friendlyError,
  useCreateGroup,
  type AmountMode,
  type Frequency,
  type PayoutOrder,
  type Visibility,
} from '../api/groups'

interface TemplateRules {
  label: string
  text: string
  rotating: boolean
  holder: boolean
  amountModes: AmountMode[]
  frequencies: Frequency[]
  defaults: { amountMode: AmountMode; frequency: Frequency; visibility: Visibility; contributes: boolean }
  hasTarget: boolean
}

const SCHEDULED: Frequency[] = ['daily', 'weekly', 'biweekly', 'monthly']

/** What each template allows. The database applies the same presets (create_group). */
const TEMPLATES: Record<GroupTemplate, TemplateRules> = {
  managed_ajo: {
    label: 'Managed ajo',
    text: 'Everyone pays you. Each round, you pay one member the whole pot.',
    rotating: true,
    holder: true,
    amountModes: ['fixed'],
    frequencies: SCHEDULED,
    defaults: { amountMode: 'fixed', frequency: 'monthly', visibility: 'names_status', contributes: true },
    hasTarget: false,
  },
  ajo_p2p: {
    label: 'Ajo circle',
    text: 'Members pay each other directly. Whoever’s turn it is collects.',
    rotating: true,
    holder: false,
    amountModes: ['fixed'],
    frequencies: SCHEDULED,
    defaults: { amountMode: 'fixed', frequency: 'monthly', visibility: 'names_status', contributes: true },
    hasTarget: false,
  },
  group_savings: {
    label: 'Group savings',
    text: 'Members save with you. Each person keeps their own balance.',
    rotating: false,
    holder: true,
    amountModes: ['fixed', 'minimum'],
    frequencies: SCHEDULED,
    defaults: { amountMode: 'fixed', frequency: 'weekly', visibility: 'names', contributes: true },
    hasTarget: false,
  },
  project_fund: {
    label: 'Project fund',
    text: 'Pool money towards a goal and spend it with receipts.',
    rotating: false,
    holder: true,
    amountModes: ['open', 'fixed', 'minimum'],
    frequencies: ['once', ...SCHEDULED],
    defaults: { amountMode: 'open', frequency: 'once', visibility: 'full', contributes: true },
    hasTarget: true,
  },
  quick_collection: {
    label: 'Quick collection',
    text: 'Collect once for a gift, dues or an event.',
    rotating: false,
    holder: true,
    amountModes: ['open', 'fixed'],
    frequencies: ['once'],
    defaults: { amountMode: 'open', frequency: 'once', visibility: 'full', contributes: false },
    hasTarget: true,
  },
}

const ORDER: GroupTemplate[] = ['managed_ajo', 'ajo_p2p', 'group_savings', 'project_fund', 'quick_collection']

const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: 'Every day',
  weekly: 'Every week',
  biweekly: 'Every 2 weeks',
  monthly: 'Every month',
  once: 'No schedule (pay any time)',
}

const AMOUNT_MODE_LABEL: Record<AmountMode, string> = {
  fixed: 'Everyone pays the same amount',
  minimum: 'At least a minimum amount',
  open: 'Any amount',
}

const VISIBILITY: { value: Visibility; label: string; text: string }[] = [
  { value: 'count', label: 'Just the count', text: 'Members see how many people have paid, not who.' },
  { value: 'names', label: 'Names', text: 'Members see who is in the group.' },
  { value: 'names_status', label: 'Names and who has paid', text: 'Members see who has paid and who hasn’t.' },
  { value: 'full', label: 'Everything', text: 'Members also see how much each person paid.' },
]

const selectClass = 'h-12 w-full rounded-xl border border-border bg-background px-3 text-base text-ink focus:border-ink focus:outline-none'

export default function CreateGroupPage() {
  const navigate = useNavigate()
  const banks = useMyBankAccounts()

  const [template, setTemplate] = useState<GroupTemplate>('managed_ajo')
  const rules = TEMPLATES[template]
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [amountMode, setAmountMode] = useState<AmountMode>(rules.defaults.amountMode)
  const [amount, setAmount] = useState('')
  const [frequency, setFrequency] = useState<Frequency>(rules.defaults.frequency)
  const [target, setTarget] = useState('')
  const [payoutOrder, setPayoutOrder] = useState<PayoutOrder>('first_come')
  const [visibility, setVisibility] = useState<Visibility>(rules.defaults.visibility)
  const [approval, setApproval] = useState(false)
  const [contributes, setContributes] = useState(rules.defaults.contributes)

  // Bank account: a saved one's id, or 'new' while adding (and verifying) one.
  const [bankChoice, setBankChoice] = useState<string>('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const create = useCreateGroup()

  // Default to the first saved account once they load; with none, show the add form.
  useEffect(() => {
    if (banks.data && bankChoice === '') setBankChoice(banks.data[0]?.id ?? 'new')
  }, [banks.data, bankChoice])

  function pickTemplate(t: GroupTemplate) {
    const r = TEMPLATES[t]
    setTemplate(t)
    setAmountMode(r.defaults.amountMode)
    setFrequency(r.defaults.frequency)
    setVisibility(r.defaults.visibility)
    setContributes(r.defaults.contributes)
    setErrors({})
  }

  function validate() {
    const e: Record<string, string> = {}
    const trimmed = name.trim()
    if (trimmed.length < 2 || trimmed.length > 80) e.name = 'Give the group a name (2 to 80 characters).'
    let amountKobo = null
    if (amountMode !== 'open') {
      amountKobo = parseNairaToKobo(amount)
      if (!amountKobo || amountKobo <= 0) e.amount = 'Enter an amount in naira, like 20,000.'
    }
    let targetKobo = null
    if (rules.hasTarget && target.trim()) {
      targetKobo = parseNairaToKobo(target)
      if (!targetKobo || targetKobo <= 0) e.target = 'Enter a target in naira, or leave it empty.'
    }
    if (bankChoice === 'new') e.bank = 'Confirm and save your bank account first.'
    else if (!bankChoice) e.bank = 'Pick the account members will pay into.'
    return { e, amountKobo, targetKobo }
  }

  function submit(ev: FormEvent) {
    ev.preventDefault()
    const { e, amountKobo, targetKobo } = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      // after React has drawn the errors
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    create.mutate(
      {
        name: name.trim(),
        description: description.trim() || null,
        template,
        amount_mode: amountMode,
        amount_kobo: amountKobo,
        frequency,
        target_kobo: targetKobo,
        visibility,
        payout_order: rules.rotating ? payoutOrder : null,
        require_join_approval: approval,
        organizer_contributes: rules.holder ? contributes : true,
        bank_account_id: bankChoice,
      },
      { onSuccess: (groupId) => navigate(`/groups/${groupId}`, { state: { justCreated: true } }) },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex max-w-2xl flex-col gap-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Create a group</h1>
        <p className="mt-2 text-ink-muted">You’ll get a link to share with members once it’s created.</p>
      </header>

      <Section n={1} title="What kind of group?">
        <div role="radiogroup" aria-label="Group type" className="grid gap-3 sm:grid-cols-2">
          {ORDER.map((t) => {
            const active = t === template
            return (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => pickTemplate(t)}
                className={cn(
                  'relative rounded-2xl border p-4 text-left transition',
                  active ? 'border-ink ring-1 ring-ink' : 'border-border hover:border-ink/30',
                )}
              >
                {active && (
                  <motion.span layoutId="template-dot" className="absolute top-4 right-4 size-2.5 rounded-full bg-accent" aria-hidden />
                )}
                <span className="block pr-6 font-semibold">{TEMPLATES[t].label}</span>
                <span className="mt-1 block text-sm text-ink-muted">{TEMPLATES[t].text}</span>
              </button>
            )
          })}
        </div>
      </Section>

      <Section n={2} title="Name it">
        <Field label="Group name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Office Esusu" maxLength={80} error={errors.name} />
        <TextArea label="Description (optional)" value={description} onChange={setDescription} placeholder="Who it's for and how it works" />
      </Section>

      <Section n={3} title="Money">
        {rules.amountModes.length > 1 && (
          <Choices
            label="How much do people pay?"
            value={amountMode}
            onChange={(v) => setAmountMode(v as AmountMode)}
            options={rules.amountModes.map((m) => ({ value: m, label: AMOUNT_MODE_LABEL[m] }))}
          />
        )}
        {amountMode !== 'open' && (
          <Field
            label={amountMode === 'minimum' ? 'Minimum amount (₦)' : rules.rotating ? 'Amount each person pays per round (₦)' : 'Amount (₦)'}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="decimal"
            placeholder="20,000"
            className="amount"
            error={errors.amount}
          />
        )}
        {rules.frequencies.length > 1 && (
          <SelectField label="How often?" value={frequency} onChange={(v) => setFrequency(v as Frequency)}>
            {rules.frequencies.map((f) => (
              <option key={f} value={f}>{FREQUENCY_LABEL[f]}</option>
            ))}
          </SelectField>
        )}
        {rules.hasTarget && (
          <Field label="Target (₦, optional)" value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="500,000" className="amount" error={errors.target} />
        )}
        {rules.rotating && (
          <Choices
            label="Who collects first?"
            value={payoutOrder}
            onChange={(v) => setPayoutOrder(v as PayoutOrder)}
            options={[
              { value: 'first_come', label: 'In the order people join' },
              { value: 'random', label: 'Random draw when the group starts' },
              { value: 'manual', label: 'I’ll set the order myself' },
            ]}
          />
        )}
      </Section>

      <Section n={4} title={rules.holder ? 'Where members pay you' : 'Where you receive your payout'}>
        <p className="-mt-1 text-sm text-ink-muted">
          {rules.holder
            ? 'Members see these details on the pay screen and transfer to you.'
            : 'When it’s your turn, members transfer to this account.'}
        </p>
        {banks.isPending ? (
          <div className="h-16 animate-pulse rounded-xl bg-surface" />
        ) : (
          <div role="radiogroup" aria-label="Bank account" className="grid gap-2">
            {banks.data?.map((b) => (
              <RadioRow key={b.id} checked={bankChoice === b.id} onSelect={() => setBankChoice(b.id)}>
                <span className="font-medium">{b.bank_name} · <span className="amount">{b.account_number}</span></span>
                <span className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  {b.account_name} <VerifiedBadge verified={Boolean(b.verified_at)} />
                </span>
              </RadioRow>
            ))}
            {(banks.data?.length ?? 0) > 0 && (
              <RadioRow checked={bankChoice === 'new'} onSelect={() => setBankChoice('new')}>
                <span className="font-medium">Add another account</span>
              </RadioRow>
            )}
            {errors.bank && <p className="text-sm text-danger">{errors.bank}</p>}
          </div>
        )}
        {bankChoice === 'new' && (
          <AddBankAccount
            onSaved={(acc) => {
              setBankChoice(acc.id)
              setErrors((x) => ({ ...x, bank: '' }))
            }}
            onCancel={(banks.data?.length ?? 0) > 0 ? () => setBankChoice(banks.data![0].id) : undefined}
          />
        )}
      </Section>

      <Section n={5} title="Options">
        <Choices
          label="What can members see of each other?"
          hint="You always see everything, and each member always sees their own payments."
          value={visibility}
          onChange={(v) => setVisibility(v as Visibility)}
          options={VISIBILITY.map((v) => ({ value: v.value, label: v.label, text: v.text }))}
        />
        <Toggle checked={approval} onChange={setApproval} label="Approve each person before they join" text="Otherwise anyone with the link joins straight away." />
        {rules.holder && (
          <Toggle checked={contributes} onChange={setContributes} label="I’m also saving in this group" text="Turn off if you only hold the money for others." />
        )}
      </Section>

      {create.isError && (
        <p role="alert" className="rounded-xl border border-danger/30 bg-danger/5 p-4 text-sm text-danger">
          {friendlyError(create.error)}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button variant="secondary" size="lg" onClick={() => navigate(-1)}>Cancel</Button>
        <Button type="submit" size="lg" loading={create.isPending}>Create group</Button>
      </div>
    </form>
  )
}

function Section({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-border p-5">
      <h2 className="flex items-center gap-3 font-semibold">
        <span className="amount grid size-7 place-items-center rounded-full bg-primary text-xs text-on-primary" aria-hidden>{n}</span>
        {title}
      </h2>
      {children}
    </section>
  )
}

function TextArea({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={1000}
        rows={3}
        className="rounded-xl border border-border bg-background px-3 py-2.5 text-base text-ink placeholder:text-ink-muted/60 focus:border-ink focus:outline-none"
      />
    </div>
  )
}

function SelectField({ label, value, onChange, error, children }: { label: string; value: string; onChange: (v: string) => void; error?: string; children: ReactNode }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? true : undefined}
        className={cn(selectClass, error && 'border-danger')}
      >
        {children}
      </select>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  )
}

function Choices({
  label,
  hint,
  value,
  onChange,
  options,
}: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string; text?: string }[]
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {hint && <p className="-mt-1 mb-1 text-sm text-ink-muted">{hint}</p>}
      {options.map((o) => (
        <RadioRow key={o.value} checked={value === o.value} onSelect={() => onChange(o.value)}>
          <span className="font-medium">{o.label}</span>
          {o.text && <span className="block text-sm text-ink-muted">{o.text}</span>}
        </RadioRow>
      ))}
    </fieldset>
  )
}

function RadioRow({ checked, onSelect, children }: { checked: boolean; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      onClick={onSelect}
      className={cn(
        'flex items-start gap-3 rounded-xl border px-4 py-3 text-left transition',
        checked ? 'border-ink bg-surface' : 'border-border hover:border-ink/30',
      )}
    >
      <span className={cn('mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2', checked ? 'border-ink' : 'border-border')} aria-hidden>
        {checked && <span className="size-2.5 rounded-full bg-ink" />}
      </span>
      <span className="min-w-0">{children}</span>
    </button>
  )
}

function Toggle({ checked, onChange, label, text }: { checked: boolean; onChange: (v: boolean) => void; label: string; text: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex items-start justify-between gap-4 text-left">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="block text-sm text-ink-muted">{text}</span>
      </span>
      <span className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-primary' : 'bg-border')} aria-hidden>
        <motion.span
          className="absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow"
          animate={{ x: checked ? 20 : 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 35 }}
        />
      </span>
    </button>
  )
}
