import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '../auth/AuthProvider'
import { requireSupabase } from '../lib/supabase'

/**
 * One row of public.notifications (RLS: only my own). `type` is what happened, `payload` the ids and
 * figures the server put in. Payloads never carry people's names: other members' names are only shown
 * where the server already shares them (payers can choose to be anonymous).
 */
export interface Notification {
  id: string
  type: string
  payload: {
    group_id?: string
    transaction_id?: string
    dispute_id?: string
    member_id?: string
    amount_kobo?: number
    shortfall_kobo?: number
    reason?: string | null
    description?: string
    outcome?: string
    start_date?: string
    is_holder?: boolean
    bank?: string
    to?: string
    guest?: boolean
  }
  read_at: string | null
  created_at: string
  /** Filled in from groups (RLS: groups I take part in). Null if I can no longer see the group. */
  group_name: string | null
}

const PAGE = 50

export function useNotifications() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['notifications', user?.id],
    enabled: Boolean(user),
    queryFn: async (): Promise<Notification[]> => {
      const sb = requireSupabase()
      const { data, error } = await sb
        .from('notifications')
        .select('id, type, payload, read_at, created_at')
        .order('created_at', { ascending: false })
        .limit(PAGE)
      if (error) throw error
      const rows = (data ?? []) as Omit<Notification, 'group_name'>[]

      const ids = [...new Set(rows.map((r) => r.payload.group_id).filter(Boolean))] as string[]
      const names = new Map<string, string>()
      if (ids.length) {
        const { data: groups } = await sb.from('groups').select('id, name').in('id', ids)
        for (const g of groups ?? []) names.set(g.id as string, g.name as string)
      }
      return rows.map((r) => ({ ...r, group_name: r.payload.group_id ? (names.get(r.payload.group_id) ?? null) : null }))
    },
  })
}

/** mark_notifications_read: pass ids, or nothing for all of mine. */
export function useMarkRead() {
  const { user } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (ids?: string[]) => {
      const { error } = await requireSupabase().rpc('mark_notifications_read', { p_ids: ids ?? null })
      if (error) throw error
    },
    // show it read straight away; the bell's count comes from the dashboard
    onMutate: (ids) => {
      const now = new Date().toISOString()
      qc.setQueryData<Notification[]>(['notifications', user?.id], (old) =>
        old?.map((n) => (!n.read_at && (!ids || ids.includes(n.id)) ? { ...n, read_at: now } : n)),
      )
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['notifications'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })
}
