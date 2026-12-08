import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

/** False until .env.local has VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example). */
export const isSupabaseConfigured = Boolean(url && anonKey)

/**
 * The browser client. It only ever holds the public anon key; every write goes through RPCs.
 * TODO: pass generated types once the local stack runs (`npm run gen:types` → src/types/database.ts).
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(url!, anonKey!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error('Supabase is not configured. Copy .env.example to .env.local.')
  return supabase
}
