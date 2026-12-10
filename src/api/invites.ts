import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireSupabase } from '../lib/supabase'
import { asKobo } from '../lib/money'
import type { Kobo } from '../types/money'
import type { GroupTemplate } from './dashboard'
import type { AmountMode, Frequency } from './groups'

/** Why a link can or can't be used (preview_invite). */
export type InviteReason = 'ok' | 'not_found' | 'closed' | 'expired' | 'used_up' | 'already_started' | 'not_started'

export interface InvitePreview {
  valid: boolean
  reason: InviteReason
  link_type?: 'join' | 'contribute'
  expires_at?: string | null
  group?: {
    id: string
    name: string
    description: string | null
    template: GroupTemplate
    receiver_mode: 'direct' | 'holder'
    payout_mode: 'rotating' | 'individual' | 'project'
    amount_mode: AmountMode
    amount_kobo: Kobo | null
    frequency: Frequency
    target_kobo: Kobo | null
    start_date: string | null
    status: 'draft' | 'active' | 'completed' | 'cancelled'
    require_join_approval: boolean
    organizer_name: string | null
    member_count: number
  }
}

/** What a join link shows before anyone signs in. Safe for signed-out visitors (preview_invite is anon). */
export function useInvitePreview(code: string | null) {
  return useQuery({
    queryKey: ['invite-preview', code],
    enabled: Boolean(code),
    retry: false,
    queryFn: async (): Promise<InvitePreview> => {
      const { data, error } = await requireSupabase().rpc('preview_invite', { p_code: code })
      if (error) throw error
      const p = data as InvitePreview
      if (p.group) {
        p.group.amount_kobo = p.group.amount_kobo === null ? null : asKobo(p.group.amount_kobo)
        p.group.target_kobo = p.group.target_kobo === null ? null : asKobo(p.group.target_kobo)
      }
      return p
    },
  })
}

export interface JoinResult {
  group_id: string
  member_id: string
  status: 'active' | 'pending'
  already_member: boolean
}

/**
 * join_with_code, or request_to_join for a link that has expired or been used up.
 * A wrong code comes back as { error: 'invalid_code' } (kept so it counts toward the rate limit): thrown here.
 */
export function useJoinGroup() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ code, request, bankAccountId }: { code: string; request: boolean; bankAccountId?: string | null }) => {
      const sb = requireSupabase()
      const { data, error } = request
        ? await sb.rpc('request_to_join', { p_code: code })
        : await sb.rpc('join_with_code', { p_code: code, p_bank_account_id: bankAccountId ?? null })
      if (error) throw error
      const r = data as JoinResult | { error: string }
      if ('error' in r) throw new Error(r.error)
      return r
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['dashboard'] }),
  })
}

const MESSAGES: Record<string, string> = {
  invalid_code: 'That code doesn’t match any group. Check it and try again.',
  too_many_attempts: 'Too many wrong codes. Wait 15 minutes and try again.',
  group_already_started: 'This ajo has already started, so new members can’t join.',
  group_closed: 'This group has closed.',
  removed_from_group: 'The organizer removed you from this group. Ask them if you want to rejoin.',
  code_expired: 'This link has expired. You can ask the organizer to let you in.',
  code_used_up: 'This link has been used the most times allowed. You can ask the organizer to let you in.',
  wrong_link_type: 'This is a payment link, not a join link.',
}

export function joinErrorMessage(error: unknown): string {
  const raw = (error as Error)?.message ?? ''
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k))
  return key ? MESSAGES[key] : 'Something went wrong. Please try again.'
}
