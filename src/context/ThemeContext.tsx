import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type ThemeMode = 'dark' | 'light'

export interface ThemePalette {
  mode: ThemeMode
  bg: string
  surface: string
  surfaceAlt: string
  border: string
  borderStrong: string
  text: string
  textMuted: string
  textSubtle: string
  accent: string
  accentText: string
  positive: string
  positiveBg: string
  warning: string
  warningBg: string
  danger: string
  overlay: string
  shadow: string
}

const DARK_PALETTE: ThemePalette = {
  mode: 'dark',
  bg: '#000000',
  surface: '#0a0a0a',
  surfaceAlt: '#141414',
  border: 'rgba(255, 255, 255, 0.1)',
  borderStrong: 'rgba(255, 255, 255, 0.2)',
  text: '#ffffff',
  textMuted: '#a1a1aa',
  textSubtle: '#52525b',
  accent: '#FF6B00',
  accentText: '#000000',
  positive: '#34d399',
  positiveBg: 'rgba(52, 211, 153, 0.12)',
  warning: '#fbbf24',
  warningBg: 'rgba(251, 191, 36, 0.14)',
  danger: '#f87171',
  overlay: 'rgba(0, 0, 0, 0.82)',
  shadow: '0 14px 36px rgba(0, 0, 0, 0.8)',
}

const LIGHT_PALETTE: ThemePalette = {
  mode: 'light',
  bg: '#ffffff',
  surface: '#f8fafc',
  surfaceAlt: '#f1f5f9',
  border: 'rgba(15, 23, 42, 0.1)',
  borderStrong: 'rgba(15, 23, 42, 0.22)',
  text: '#09090b',
  textMuted: '#52525b',
  textSubtle: '#71717a',
  accent: '#FF6B00',
  accentText: '#ffffff',
  positive: '#059669',
  positiveBg: 'rgba(5, 150, 105, 0.12)',
  warning: '#d97706',
  warningBg: 'rgba(217, 119, 6, 0.12)',
  danger: '#dc2626',
  overlay: 'rgba(15, 23, 42, 0.55)',
  shadow: '0 14px 36px rgba(15, 23, 42, 0.14)',
}

interface ThemeContextValue {
  mode: ThemeMode
  palette: ThemePalette
  toggleTheme: () => void
  setTheme: (mode: ThemeMode) => void
}

const STORAGE_KEY = 'ajopay_theme_mode'

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'dark'
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, mode)
    document.body.style.backgroundColor = mode === 'dark' ? '#000000' : '#ffffff'
    document.body.style.color = mode === 'dark' ? '#ffffff' : '#09090b'
  }, [mode])

  const toggleTheme = () => setMode((prev) => (prev === 'dark' ? 'light' : 'dark'))
  const palette = mode === 'dark' ? DARK_PALETTE : LIGHT_PALETTE

  return (
    <ThemeContext.Provider value={{ mode, palette, toggleTheme, setTheme: setMode }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}