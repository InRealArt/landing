'use client'

import { createContext, useContext, useEffect, useSyncExternalStore, ReactNode } from 'react'

type Theme = 'dark' | 'light'

interface ThemeContextType {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined)

export function useTheme() {
  const context = useContext(ThemeContext)
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}

interface ThemeProviderProps {
  children: ReactNode
}

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function readTheme(): Theme {
  return localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
}

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute('data-theme', theme)
  localStorage.setItem('theme', theme)
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  // 'light' au rendu serveur et pendant l'hydratation, puis le choix enregistré
  const theme = useSyncExternalStore(subscribe, readTheme, (): Theme => 'light')

  // Applique le thème enregistré (clair par défaut) au montage
  useEffect(() => {
    applyTheme(readTheme())
  }, [])

  const handleSetTheme = (newTheme: Theme) => {
    applyTheme(newTheme)
    listeners.forEach(listener => listener())
  }

  const toggleTheme = () => {
    const newTheme = theme === 'dark' ? 'light' : 'dark'
    handleSetTheme(newTheme)
  }

  return (
    <ThemeContext.Provider value={{ theme, setTheme: handleSetTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  )
}
