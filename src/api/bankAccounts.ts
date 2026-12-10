import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { FunctionsHttpError } from '@supabase/supabase-js'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'
import { BANKS } from '../lib/banks'

/**
 * Bank accounts, verified with Paystack through the `bank-accounts` edge function
 * (backend session: supabase/functions/bank-accounts). The Paystack secret key lives only there.
 *
 * Contract (POST, signed-in user's JWT, JSON body):
 *   { action: 'banks' }                                  -> { banks: [{ code, name }] }
 *   { action: 'resolve', bank_code, account_number }     -> { account_name }
 *   { action: 'save',    bank_code, account_number }     -> { id, bank_name, account_number, account_name }
 *       `save` looks the account up again on the server and stores Paystack's name with verified_at set:
 *       the client never sends the account name, so it cannot be faked.
 * Errors: HTTP 4xx/5xx with { error: <snake_case> }: invalid_input, account_not_found,
 *   too_many_requests, too_many_bank_accounts, provider_unavailable.
 */
const FUNCTION = 'bank-accounts'

export interface Bank {
  code: string
  name: string
}

export interface BankAccount {
  id: string
  bank_code: string
  bank_name: string
  account_number: string
  account_name: string
  verified_at: string | null
}

/** Pulls `{ error }` out of an edge-function failure so callers get a snake_case code. */
async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await requireSupabase().functions.invoke(FUNCTION, { body })
  if (error) {
    let code = 'provider_unavailable'
    if (error instanceof FunctionsHttpError) {
      try {
        code = ((await error.context.json()) as { error?: string }).error ?? code
      } catch {
        // not JSON: keep the generic code
      }
    }
    throw new Error(code)
  }
  return data as T
}

/** Banks from Paystack (correct codes for every bank). Falls back to the built-in list if unreachable. */
export function useBanks() {
  return useQuery({
    queryKey: ['banks'],
    staleTime: 24 * 60 * 60 * 1000,
    retry: false,
    queryFn: async (): Promise<{ banks: Bank[]; fromProvider: boolean }> => {
      try {
        const { banks } = await invoke<{ banks: Bank[] }>({ action: 'banks' })
        return { banks: [...banks].sort((a, b) => a.name.localeCompare(b.name)), fromProvider: true }
      } catch {
        return { banks: BANKS, fromProvider: false }
      }
    },
  })
}

/** Looks up the name on an account. Runs once the bank is picked and 10 digits are typed. */
export function useResolveAccount(bankCode: string, accountNumber: string) {
  const ready = Boolean(bankCode) && /^\d{10}$/.test(accountNumber)
  return useQuery({
    queryKey: ['resolve-account', bankCode, accountNumber],
    enabled: ready,
    retry: false,
    staleTime: 10 * 60 * 1000,
    queryFn: () => invoke<{ account_name: string }>({ action: 'resolve', bank_code: bankCode, account_number: accountNumber }),
  })
}

/** Saves a verified account. The server checks it again; the name comes from Paystack, not from us. */
export function useSaveBankAccount() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: { bank_code: string; account_number: string }) =>
      invoke<Omit<BankAccount, 'bank_code' | 'verified_at'>>({ action: 'save', ...input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['bank-accounts'] }),
  })
}

/** My active bank accounts. Read through RLS (own rows only); writes go through the edge function. */
export function useMyBankAccounts() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['bank-accounts', user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<BankAccount[]> => {
      const { data, error } = await requireSupabase()
        .from('bank_accounts')
        .select('id, bank_code, bank_name, account_number, account_name, verified_at')
        .eq('user_id', user!.id)
        .is('deactivated_at', null)
        .order('created_at')
      if (error) throw error
      return data
    },
  })
}

const MESSAGES: Record<string, string> = {
  invalid_input: 'Pick a bank and enter a 10-digit account number.',
  account_not_found: 'We couldn’t find that account. Check the number and the bank.',
  too_many_requests: 'Too many checks in a short time. Wait a few minutes and try again.',
  too_many_bank_accounts: 'You already have 5 bank accounts. Remove one first.',
  provider_unavailable: 'We can’t check accounts right now. Please try again shortly.',
}

export function bankErrorMessage(error: unknown): string {
  const code = (error as Error)?.message ?? ''
  return MESSAGES[code] ?? MESSAGES.provider_unavailable
}
