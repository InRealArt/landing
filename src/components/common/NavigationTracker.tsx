'use client'

import { createContext, useContext, useState } from 'react'
import { usePathname } from 'next/navigation'

interface NavigationContextType {
  previousPage: string | null
  currentPage: string | null
}

const NavigationContext = createContext<NavigationContextType>({
  previousPage: null,
  currentPage: null
})

export const useNavigation = () => useContext(NavigationContext)

const NavigationTracker = ({ children }: { children: React.ReactNode }) => {
  const pathname = usePathname()
  const [pages, setPages] = useState<{ current: string | null; previous: string | null }>({
    current: pathname,
    previous: null,
  })
  if (pages.current !== pathname) {
    setPages({ current: pathname, previous: pages.current })
  }
  const { current: currentPage, previous: previousPage } = pages

  const contextValue: NavigationContextType = {
    previousPage,
    currentPage
  }

  return (
    <NavigationContext.Provider value={contextValue}>
      {children}
    </NavigationContext.Provider>
  )
}

export default NavigationTracker
