import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'

/**
 * "Hide amounts": masks every naira amount drawn by <Money> (for when someone can see your screen).
 * Display only: nothing about the data changes. Remembered on this device.
 */
const STORAGE_KEY = 'ajopay-hide-amounts'

interface HideAmountsState {
  hidden: boolean
  toggle: () => void
}

const HideAmountsContext = createContext<HideAmountsState>({ hidden: false, toggle: () => {} })

function readStored(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function HideAmountsProvider({ children }: { children: ReactNode }) {
  const [hidden, setHidden] = useState(readStored)

  const toggle = useCallback(() => {
    setHidden((h) => {
      const next = !h
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
      } catch {
        // storage blocked: still works for this visit
      }
      return next
    })
  }, [])

  const value = useMemo(() => ({ hidden, toggle }), [hidden, toggle])
  return <HideAmountsContext.Provider value={value}>{children}</HideAmountsContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHideAmounts(): HideAmountsState {
  return useContext(HideAmountsContext)
}
