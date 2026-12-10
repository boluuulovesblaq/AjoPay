import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireSupabase } from '../lib/supabase'
import type { Kobo } from '../types/money'
import type { GroupTemplate } from './dashboard'

export type AmountMode = 'fixed' | 'minimum' | 'open'
export type Frequency = 'daily' | 'weekly' | 'biweekly' | 'monthly' | 'once'
export type Visibility = 'count' | 'names' | 'names_status' | 'full'
export type PayoutOrder = 'first_come' | 'random' | 'manual'

export interface CreateGroupInput {
  name: string
  description: string | null
  template: GroupTemplate
  amount_mode: AmountMode
  amount_kobo: Kobo | null
  frequency: Frequency
  target_kobo: Kobo | null
  visibility: Visibility
  payout_order: PayoutOrder | null
  require_join_approval: boolean
  organizer_contributes: boolean
  /** A saved (Paystack-verified) account: see api/bankAccounts.ts. */
  bank_account_id: string
}

/** Calls create_group. Returns the new group id. */
export function useCreateGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: CreateGroupInput): Promise<string> => {
      const sb = requireSupabase()
      const { data, error } = await sb.rpc('create_group', {
        p_name: input.name,
        p_template: input.template,
        p_amount_mode: input.amount_mode,
        p_frequency: input.frequency,
        p_amount_kobo: input.amount_kobo,
        p_description: input.description,
        p_visibility: input.visibility,
        p_payout_order: input.payout_order,
        p_target_kobo: input.target_kobo,
        p_require_join_approval: input.require_join_approval,
        p_bank_account_id: input.bank_account_id,
        p_organizer_contributes: input.organizer_contributes,
      })
      if (error) throw error
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboard'] }),
  })
}

export interface InviteCode {
  code: string
  expires_at: string | null
  max_uses: number | null
  use_count: number
}

/** The live join code for a group. Organizer only: anyone else gets `not_the_organizer`. */
export function useJoinCode(groupId: string | undefined) {
  return useQuery({
    queryKey: ['invite-code', groupId, 'join'],
    enabled: Boolean(groupId),
    retry: false,
    queryFn: async (): Promise<InviteCode> => {
      const { data, error } = await requireSupabase().rpc('get_invite_code', { p_group_id: groupId, p_link_type: 'join' })
      if (error) throw error
      return data as InviteCode
    },
  })
}

const MESSAGES: Record<string, string> = {
  bank_account_required: 'Add the bank account members will pay into.',
  amount_too_large: 'That amount is too large.',
  rotating_needs_a_schedule: 'A rotating ajo needs a schedule. Pick how often people pay.',
  too_many_bank_accounts: 'You already have 5 bank accounts. Pick one of them instead.',
  not_the_organizer: 'Only the organizer can do that.',
}

/** Turns a database error into a sentence a person can act on. */
export function friendlyError(error: unknown): string {
  const raw = (error as { message?: string })?.message ?? ''
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k))
  if (key) return MESSAGES[key]
  if (raw.includes('account_number')) return 'Account numbers are 10 digits.'
  if (raw.includes('violates check constraint')) return 'Something in the form is not valid. Check the fields and try again.'
  if (raw.includes('Failed to fetch')) return "Couldn't reach AjoPay. Check your connection and try again."
  return 'Something went wrong. Please try again.'
}
