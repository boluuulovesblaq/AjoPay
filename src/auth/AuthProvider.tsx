import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { queryClient } from '../lib/queryClient'

interface AuthState {
  session: Session | null
  user: User | null
  loading: boolean
  signInWithMagicLink: (email: string, redirectTo?: string) => Promise<void>
  /** Leaves the page for Google, then returns to `returnTo` (an in-app path). */
  signInWithGoogle: (returnTo: string) => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(Boolean(supabase))

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setLoading(false)
    })
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      if (!next) queryClient.clear() // never show one user's cached data to the next
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      async signInWithMagicLink(email, redirectTo = '/home') {
        if (!supabase) throw new Error('not_configured')
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: { emailRedirectTo: new URL(redirectTo, window.location.origin).toString() },
        })
        if (error) throw error
      },
      async signInWithGoogle(returnTo) {
        if (!supabase) throw new Error('not_configured')
        const { error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: new URL(returnTo, window.location.origin).toString() },
        })
        if (error) throw error
      },
      async signOut() {
        await supabase?.auth.signOut()
      },
    }),
    [session, loading],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
