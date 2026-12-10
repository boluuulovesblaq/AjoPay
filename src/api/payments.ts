import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'
import { asKobo } from '../lib/money'
import type { Kobo } from '../types/money'
import type { AmountMode } from './groups'

/** Where to send money for one payment (get_payment_details). Amounts are always real here. */
export interface PaymentDetails {
  group_id: string
  obligation_id: string | null
  amount_mode: AmountMode
  /** Exact amount (fixed), the minimum (minimum), or null (open: any amount). */
  amount_kobo: Kobo | null
  /** Code the payer puts in the transfer's description so the receiver can match it. */
  narration_ref: string
  /** The payer holds this group's money: their own payment is recorded as confirmed. */
  self_payment: boolean
  bank_name: string | null
  account_number: string | null
  account_name: string | null
  bank_changed_at: string | null
  bank_changed_recently: boolean
}

export function usePaymentDetails(groupId: string | undefined, obligationId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ['payment-details', groupId, obligationId],
    enabled: Boolean(groupId) && enabled,
    retry: false,
    queryFn: async (): Promise<PaymentDetails> => {
      const { data, error } = await requireSupabase().rpc('get_payment_details', {
        p_group_id: groupId,
        p_obligation_id: obligationId,
      })
      if (error) throw error
      const d = data as PaymentDetails
      return { ...d, amount_kobo: d.amount_kobo === null ? null : asKobo(d.amount_kobo) }
    },
  })
}

/** Receipts bucket rules (20261208000006_storage.sql): 5 MB, these types, path <group>/<me>/<file>. */
export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024
export const RECEIPT_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'application/pdf': 'pdf',
}

export interface ClaimResult {
  transaction_id: string
  reference_code: string
  status: 'claimed' | 'confirmed'
  self_recorded: boolean
}

/** Uploads the screenshot (if any) to the private receipts bucket, then records "I've sent it" (claim_payment). */
export function useClaimPayment() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: {
      groupId: string
      obligationId: string | null
      amountKobo: Kobo
      note: string | null
      receipt: File | null
    }): Promise<ClaimResult> => {
      const sb = requireSupabase()
      let path: string | null = null
      if (input.receipt) {
        const ext = RECEIPT_TYPES[input.receipt.type]
        if (!ext) throw new Error('receipt_type')
        if (input.receipt.size > RECEIPT_MAX_BYTES) throw new Error('receipt_too_large')
        path = `${input.groupId}/${user!.id}/${crypto.randomUUID()}.${ext}`
        const { error } = await sb.storage.from('receipts').upload(path, input.receipt, { contentType: input.receipt.type })
        if (error) throw new Error('receipt_upload_failed')
      }
      const { data, error } = await sb.rpc('claim_payment', {
        p_group_id: input.groupId,
        p_amount_kobo: input.amountKobo,
        p_obligation_id: input.obligationId,
        p_note: input.note,
        p_attachment_path: path,
      })
      if (error) throw error
      return data as ClaimResult
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['group-overview'] })
    },
  })
}

const MESSAGES: Record<string, string> = {
  receipt_type: 'The screenshot must be a photo (JPG, PNG, WebP, HEIC) or a PDF.',
  receipt_too_large: 'The screenshot is over 5 MB. Try a smaller one.',
  receipt_upload_failed: 'We couldn’t upload the screenshot. Try again, or send without it.',
  not_a_member: 'You’re not an active member of this group.',
  not_a_contributor: 'You don’t pay into this group.',
  group_not_active: 'This group hasn’t started yet, so there’s nothing to pay.',
  obligation_not_found: 'We couldn’t find that payment.',
  obligation_not_open: 'This payment is already settled.',
  already_claimed: 'You’ve already told the receiver about this payment. Wait for them to confirm it.',
  obligation_required: 'Pick which round you’re paying for.',
  amount_must_be_positive: 'Enter the amount you sent.',
  amount_too_large: 'That amount is too large.',
  amount_must_match: 'The amount has to match exactly what this round asks for.',
  amount_below_minimum: 'The amount is below this group’s minimum.',
  receipt_required: 'This payment needs a screenshot of the transfer.',
  attachment_not_found: 'The screenshot didn’t finish uploading. Add it again and retry.',
  attachment_path_invalid: 'The screenshot couldn’t be attached. Add it again and retry.',
}

export function paymentErrorMessage(error: unknown): string {
  const raw = (error as Error)?.message ?? ''
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k))
  return key ? MESSAGES[key] : 'Something went wrong. Please try again.'
}
