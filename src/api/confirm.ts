import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { requireSupabase } from '../lib/supabase'
import { asKobo } from '../lib/money'
import type { Kobo } from '../types/money'

/** The payer's screenshot: a signed link that works for 5 minutes (receipts bucket is private). */
export interface Receipt {
  url: string
  isImage: boolean
}

export function useReceipt(transactionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['receipt', transactionId],
    enabled: Boolean(transactionId) && enabled,
    staleTime: 4 * 60_000, // the link lasts 5 minutes
    queryFn: async (): Promise<Receipt | null> => {
      const sb = requireSupabase()
      const { data, error } = await sb
        .from('attachments')
        .select('storage_key, mime_type')
        .eq('transaction_id', transactionId!)
        .order('uploaded_at', { ascending: true })
        .limit(1)
        .maybeSingle()
      if (error) throw error
      if (!data) return null
      const signed = await sb.storage.from('receipts').createSignedUrl(data.storage_key as string, 300)
      if (signed.error) throw signed.error
      return { url: signed.data.signedUrl, isImage: String(data.mime_type).startsWith('image/') }
    },
  })
}

/**
 * A transaction's current state, read through RLS. Used when a payment is no longer waiting for me
 * (already confirmed or rejected, maybe on another device) to say what happened to it.
 */
export interface TransactionStatus {
  id: string
  group_id: string
  status: 'claimed' | 'confirmed' | 'rejected' | 'disputed' | 'reversed'
  amount_kobo: Kobo
}

export function useTransactionStatus(transactionId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['transaction-status', transactionId],
    enabled: Boolean(transactionId) && enabled,
    queryFn: async (): Promise<TransactionStatus | null> => {
      const { data, error } = await requireSupabase()
        .from('transactions')
        .select('id, group_id, status, amount_kobo')
        .eq('id', transactionId!)
        .maybeSingle()
      if (error) throw error
      return data ? { ...(data as TransactionStatus), amount_kobo: asKobo(data.amount_kobo as number) } : null
    },
  })
}

/** "Yes, I received it" (confirm_transaction) or "No, I didn't" (reject_transaction, reason required). */
export function useDecide() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: { transactionId: string; received: true } | { transactionId: string; received: false; reason: string }) => {
      const sb = requireSupabase()
      const { data, error } = input.received
        ? await sb.rpc('confirm_transaction', { p_transaction_id: input.transactionId })
        : await sb.rpc('reject_transaction', { p_transaction_id: input.transactionId, p_reason: input.reason })
      if (error) throw error
      return data as { transaction_id: string; status: 'confirmed' | 'rejected' }
    },
    onSettled: (_d, _e, input) => {
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['group-overview'] })
      qc.invalidateQueries({ queryKey: ['transaction-status', input.transactionId] })
    },
  })
}

const MESSAGES: Record<string, string> = {
  not_the_receiver: 'Only the person who received the money can confirm it.',
  not_awaiting_confirmation: 'This payment was already handled, maybe on another device.',
  transaction_not_found: 'We couldn’t find this payment.',
  reason_required: 'Tell them why, so they can check on their side.',
}

export function confirmErrorMessage(error: unknown): string {
  const raw = (error as Error)?.message ?? ''
  const key = Object.keys(MESSAGES).find((k) => raw.includes(k))
  return key ? MESSAGES[key] : 'Something went wrong. Please try again.'
}
