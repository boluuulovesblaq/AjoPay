import { useQuery } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'
import { asKobo } from '../lib/money'
import type { Kobo } from '../types/money'

/**
 * Shape of `get_my_dashboard()` (supabase/migrations/20261208000004_read_functions.sql).
 * Money fields arrive as numbers and are branded as Kobo here, once, at the edge.
 * While the user has "hide amounts" on, the server sends null for amounts (amounts_hidden: true),
 * except where they act on them: to_pay, to_confirm and open_disputes keep real amounts.
 */

/** An amount the server may leave out (hide amounts). <Money> shows the mask for null. */
export type MaybeKobo = Kobo | null

export type GroupTemplate = 'ajo_p2p' | 'managed_ajo' | 'group_savings' | 'project_fund' | 'quick_collection'
export type PayoutMode = 'rotating' | 'individual' | 'project'
export type ObligationState = 'scheduled' | 'due' | 'overdue' | 'claimed' | 'paid' | 'waived' | 'disputed'
export type MemberState = ObligationState | 'up_to_date' | 'contributed' | 'none'

export interface Obligation {
  obligation_id: string
  cycle_id: string
  cycle_number: number
  due_date: string
  amount_kobo: MaybeKobo
  reference_code: string
  state: ObligationState
  payee: { member_id: string; name: string | null } | null
}

export interface SavingGroup {
  group_id: string
  name: string
  template: GroupTemplate
  status: 'draft' | 'active'
  receiver_mode: 'direct' | 'holder'
  payout_mode: PayoutMode
  amount_mode: string
  amount_kobo: MaybeKobo
  frequency: string
  member_id: string
  is_organizer: boolean
  contributes: boolean
  state: MemberState
  next_obligation: Obligation | null
  my_turn: { cycle_number: number; due_date: string } | null
  paid_kobo: MaybeKobo
  claimed_kobo: MaybeKobo
  owed_kobo: MaybeKobo
  received_kobo: MaybeKobo
  balance_kobo: MaybeKobo
}

export interface HoldingGroup {
  group_id: string
  name: string
  template: GroupTemplate
  status: 'draft' | 'active'
  payout_mode: PayoutMode
  is_organizer: boolean
  member_count: number
  pending_requests: number | null
  held_kobo: MaybeKobo
  awaiting_kobo: MaybeKobo
  awaiting_count: number
  disputed_count: number
  spent_kobo: MaybeKobo
  target_kobo: MaybeKobo
  /** Money spent that later turned out unpaid: Held never goes below zero, this shows the gap. */
  shortfall_kobo: MaybeKobo
}

export interface ToPay extends Obligation {
  group_id: string
  group_name: string
}

export interface ToConfirm {
  transaction_id: string
  group_id: string
  group_name: string
  /** contribution: someone paid you. payout / withdrawal: the holder paid you out. */
  type: 'contribution' | 'payout' | 'withdrawal' | string
  amount_kobo: Kobo
  reference_code: string
  /** What the payer was told to put in the transfer description: look for it on your statement. */
  narration_ref: string | null
  payer_name: string | null
  is_anonymous: boolean
  is_guest: boolean
  note: string | null
  has_attachment: boolean
  claimed_at: string
}

export interface OpenDispute {
  dispute_id: string
  transaction_id: string
  group_id: string
  group_name: string
  amount_kobo: Kobo
  reason: string
  raised_by_name: string | null
  raised_by_me: boolean
  can_resolve: boolean
}

export interface Dashboard {
  saving: SavingGroup[]
  holding: HoldingGroup[]
  pending_groups: { group_id: string; name: string; member_id: string; requested_at: string }[]
  to_pay: ToPay[]
  to_confirm: ToConfirm[]
  open_disputes: OpenDispute[]
  totals: {
    held_kobo: MaybeKobo
    awaiting_kobo: MaybeKobo
    paid_kobo: MaybeKobo
    savings_balance_kobo: MaybeKobo
    owed_kobo: MaybeKobo
    to_pay_count: number
    to_confirm_count: number
    to_confirm_kobo: MaybeKobo
    open_dispute_count: number
  }
  /** True while hide amounts is on: most *_kobo fields above are null. */
  amounts_hidden: boolean
  unread_notifications: number
}

/** Brands every `*_kobo` field (at any depth) as Kobo, rejecting non-integers. */
export function brandKobo<T>(value: T): T {
  if (Array.isArray(value)) return value.map(brandKobo) as T
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        k.endsWith('_kobo') && (typeof v === 'number' || typeof v === 'string') ? asKobo(v) : brandKobo(v),
      ]),
    ) as T
  }
  return value
}

export function useDashboard() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['dashboard', user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<Dashboard> => {
      const { data, error } = await requireSupabase().rpc('get_my_dashboard')
      if (error) throw error
      return brandKobo(data as Dashboard)
    },
  })
}
