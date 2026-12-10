import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'
import { brandKobo, type GroupTemplate, type MaybeKobo, type MemberState, type Obligation, type PayoutMode } from './dashboard'
import type { AmountMode, Frequency, PayoutOrder, Visibility } from './groups'

/**
 * Shape of get_group_overview (20261208000004_read_functions.sql, hide amounts in 20261210000009).
 * The server filters by role and visibility: names can be null, amounts null (hidden or not allowed),
 * and holder/totals null in direct (pay-each-other) groups.
 */
export interface OverviewMember {
  member_id: string
  name: string | null
  is_me: boolean
  is_organizer: boolean
  is_holder: boolean
  contributes: boolean
  state: MemberState
  payout_position: number | null
  // only for me, or when the group shows full details / I manage it
  paid_kobo?: MaybeKobo
  claimed_kobo?: MaybeKobo
  owed_kobo?: MaybeKobo
  received_kobo?: MaybeKobo
  balance_kobo?: MaybeKobo
}

export interface Cycle {
  cycle_id: string
  number: number
  due_date: string
  recipient: { member_id: string; name: string | null; is_me: boolean } | null
  /** direct: upcoming | collecting | received. holder: upcoming | pending | sent | received | disputed */
  payout_state: 'upcoming' | 'collecting' | 'pending' | 'sent' | 'received' | 'disputed'
  paid_count: number
  expected_count: number
  expected_kobo: MaybeKobo
  collected_kobo: MaybeKobo
  /** Each payer's state this round; only when visibility allows (names_status / full, or managers). */
  cells?: { member_id: string; name: string | null; is_me: boolean; state: MemberState }[] | null
}

export interface Activity {
  transaction_id: string
  type: 'contribution' | 'payout' | 'withdrawal' | 'expense' | 'reversal' | string
  status: 'claimed' | 'confirmed' | 'rejected' | 'disputed' | 'reversed'
  amount_kobo: MaybeKobo
  payer_name: string | null
  recipient_name: string | null
  reference_code: string
  is_mine: boolean
  is_guest: boolean
  self_recorded: boolean
  has_attachment: boolean
  note: string | null
  claimed_at: string
  confirmed_at: string | null
  rejected_reason: string | null
}

export interface GroupOverview {
  group: {
    id: string
    name: string
    description: string | null
    template: GroupTemplate
    status: 'draft' | 'active' | 'completed' | 'cancelled'
    receiver_mode: 'direct' | 'holder'
    payout_mode: PayoutMode
    payout_order: PayoutOrder | null
    amount_mode: AmountMode
    amount_kobo: MaybeKobo
    target_kobo: MaybeKobo
    frequency: Frequency
    visibility: Visibility
    start_date: string | null
    end_date: string | null
    total_cycles: number | null
    member_count: number
    require_join_approval: boolean
    holder_bank_changed_recently: boolean
  }
  me: OverviewMember & {
    is_manager: boolean
    next_obligation: Obligation | null
    obligations?: Obligation[]
    to_confirm_count: number
    bank_account: { id: string; bank_name: string; account: string } | null
  }
  holder: { member_id: string; name: string | null; is_me: boolean } | null
  totals: {
    held_kobo: MaybeKobo
    awaiting_kobo: MaybeKobo
    awaiting_count: number
    disputed_count: number
    spent_kobo: MaybeKobo
    target_kobo: MaybeKobo
    shortfall_kobo: MaybeKobo
  } | null
  members: OverviewMember[]
  cycles: Cycle[]
  activity: Activity[] | null
  pending_members: { member_id: string; name: string | null; requested_at: string }[] | null
  amounts_hidden: boolean
}

export function useGroupOverview(groupId: string | undefined) {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['group-overview', groupId, user?.id],
    enabled: Boolean(groupId && user),
    retry: (count, error) => !String((error as Error)?.message).includes('not_a_member') && count < 2,
    queryFn: async (): Promise<GroupOverview> => {
      const { data, error } = await requireSupabase().rpc('get_group_overview', { p_group_id: groupId })
      if (error) throw error
      return brandKobo(data as GroupOverview)
    },
  })
}

function useInvalidate() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['group-overview'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
  }
}

/** Organizer only. The server builds the rounds and what everyone owes. */
export function useStartGroup() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (input: { groupId: string; startDate: string }) => {
      const { error } = await requireSupabase().rpc('start_group', { p_group_id: input.groupId, p_start_date: input.startDate })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

/** Organizer only, rotating groups before they start: who collects 1st, 2nd... (every member once). */
export function useSetPayoutOrder() {
  const invalidate = useInvalidate()
  return useMutation({
    mutationFn: async (input: { groupId: string; memberIds: string[] }) => {
      const { error } = await requireSupabase().rpc('set_payout_positions', { p_group_id: input.groupId, p_member_ids: input.memberIds })
      if (error) throw error
    },
    onSuccess: invalidate,
  })
}

const MESSAGES: Record<string, string> = {
  not_the_organizer: 'Only the organizer can do this.',
  group_not_draft: 'This group has already started.',
  group_already_started: 'This group has already started.',
  start_date_in_past: 'The start date can’t be in the past.',
  need_at_least_two_members: 'An ajo needs at least 2 members. Share the join link first.',
  members_missing_bank_account: 'Everyone in a rotation needs a bank account for their payout. Still missing:',
  payout_positions_not_set: 'Set the payout order first.',
  positions_must_list_every_member_once: 'The payout order must list every member once. Refresh and try again.',
  total_cycles_required: 'This group needs an end date or a number of rounds before it can start.',
  not_a_rotating_group: 'Only rotating groups have a payout order.',
}

/** start_group sends the missing names in the error's details. */
export function startErrorMessage(error: unknown): string {
  const e = error as { message?: string; details?: string }
  const key = Object.keys(MESSAGES).find((k) => (e?.message ?? '').includes(k))
  if (!key) return 'Something went wrong. Please try again.'
  return key === 'members_missing_bank_account' && e.details ? `${MESSAGES[key]} ${e.details}.` : MESSAGES[key]
}
