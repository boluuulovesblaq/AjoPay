import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'

/**
 * "Hide amounts". Saved on the profile (profiles.hide_amounts, set with set_hide_amounts), so it follows
 * the person to every device; while it is on the server also leaves amounts out of get_my_dashboard and
 * get_group_overview (they come back null). localStorage is only a cache so the first paint is right.
 * Signed out (landing page), it is local only.
 */
const CACHE_KEY = 'ajopay-hide-amounts'

interface HideAmountsState {
  hidden: boolean
  toggle: () => void
}

const HideAmountsContext = createContext<HideAmountsState>({ hidden: false, toggle: () => {} })

function readCache(): boolean {
  try {
    return localStorage.getItem(CACHE_KEY) === '1'
  } catch {
    return false
  }
}

function writeCache(hidden: boolean) {
  try {
    localStorage.setItem(CACHE_KEY, hidden ? '1' : '0')
  } catch {
    // storage blocked: the server value still applies
  }
}

export function HideAmountsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const qc = useQueryClient()
  const key = ['hide-amounts', user?.id]
  const [cached] = useState(readCache)
  const [local, setLocal] = useState<boolean | null>(null) // signed out, or while a change is saving

  const server = useQuery({
    queryKey: key,
    enabled: Boolean(user),
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await requireSupabase().from('profiles').select('hide_amounts').eq('id', user!.id).single()
      if (error) throw error
      return data.hide_amounts as boolean
    },
  })

  const save = useMutation({
    mutationFn: async (next: boolean) => {
      const { data, error } = await requireSupabase().rpc('set_hide_amounts', { p_hidden: next })
      if (error) throw error
      return data as boolean
    },
    onSuccess: (saved) => {
      qc.setQueryData(key, saved)
      // the server now sends (or stops sending) amounts: fetch them again
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['group-overview'] })
    },
    onSettled: () => setLocal(null), // fall back to the server value (unchanged if saving failed)
  })

  const hidden = local ?? server.data ?? cached

  useEffect(() => writeCache(hidden), [hidden])

  const toggle = useCallback(() => {
    const next = !hidden
    setLocal(next) // show the change straight away
    if (user) save.mutate(next)
  }, [hidden, user, save])

  const value = useMemo(() => ({ hidden, toggle }), [hidden, toggle])
  return <HideAmountsContext.Provider value={value}>{children}</HideAmountsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHideAmounts(): HideAmountsState {
  return useContext(HideAmountsContext)
}
