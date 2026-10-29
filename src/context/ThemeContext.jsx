import { createContext, useContext, useState, useEffect, useLayoutEffect } from 'react'
import { readThemePreference, saveThemePreference } from '../utils/themePreference'

const ThemeContext = createContext(null)
const THEME_KEY = 'app-theme'

export const ThemeProvider = ({ children }) => {
  // Initialize theme from localStorage or system preference
  const [theme, setTheme] = useState(() => {
    if (typeof window === 'undefined') return 'light'

    // Check localStorage first
    const saved = readThemePreference(window.localStorage)
    if (saved === 'dark' || saved === 'light') return saved

    // Fall back to system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark'
    }

    return 'light'
  })

  // 2. Header Position: 'above' | 'fixed' | 'static'
  const [headerPosition, setHeaderPosition] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app-header-position') || 'fixed'
    }
    return 'fixed'
  })

  // 3. Navigation Position: 'side' | 'top'
  const [navPosition, setNavPosition] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app-nav-position') || 'side'
    }
    return 'side'
  })

  // 4. RTL Layout: boolean
  const [isRtl, setIsRtl] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app-rtl') === 'true'
    }
    return false
  })

  // 5. Color Theme: 'default' | 'blue' | 'purple' | 'teal' | 'red' | 'indigo'
  const [colorTheme, setColorTheme] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('app-color-theme') || 'default'
    }
    return 'default'
  })

  // 6. Active Module tracking
  const [activeModule, setActiveModule] = useState('dashboard')

  // Apply theme to document immediately to prevent FOUC
  useLayoutEffect(() => {
    const applyTheme = (newTheme) => {
      // Remove old classes
      document.documentElement.classList.remove('light', 'dark', 'light-theme', 'dark-theme')
      document.body.classList.remove('light', 'dark', 'light-theme', 'dark-theme')

      // Add new classes
      document.documentElement.classList.add(newTheme, `${newTheme}-theme`)
      document.body.classList.add(newTheme, `${newTheme}-theme`)

      // Set data attribute
      document.documentElement.setAttribute('data-theme', newTheme)
      document.body.setAttribute('data-theme', newTheme)

      // Set color scheme
      document.documentElement.style.colorScheme = newTheme

      // Persist only explicit choices; applying the system theme is not a manual choice.
    }

    applyTheme(theme)
  }, [theme])

  // Listen for system preference changes
  useEffect(() => {
    if (!window.matchMedia) return
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const handleChange = (e) => {
      // Only auto-switch if user hasn't set a manual preference
      const hasManualPreference = readThemePreference(window.localStorage)
      if (!hasManualPreference) {
        setTheme(e.matches ? 'dark' : 'light')
      }
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  // Listen for storage changes (sync across tabs)
  useEffect(() => {
    const handleStorage = (e) => {
      if (e.key === THEME_KEY || e.key === 'store_mapping_theme' || e.key === null) {
        const saved = readThemePreference(window.localStorage)
        setTheme(saved || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
      }
    }

    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [])

  // Effect: RTL direction
  useEffect(() => {
    localStorage.setItem('app-rtl', String(isRtl))
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr'
    if (isRtl) {
      document.documentElement.classList.add('rtl')
      document.body.classList.add('rtl')
    } else {
      document.documentElement.classList.remove('rtl')
      document.body.classList.remove('rtl')
    }
  }, [isRtl])

  // Effect: Header Position ('above', 'fixed', 'static')
  useEffect(() => {
    localStorage.setItem('app-header-position', headerPosition)
    document.documentElement.setAttribute('data-header-position', headerPosition)
  }, [headerPosition])

  // Effect: Navigation Position ('side', 'top')
  useEffect(() => {
    localStorage.setItem('app-nav-position', navPosition)
    document.documentElement.setAttribute('data-nav-position', navPosition)
  }, [navPosition])

  // Effect: Color Theme (layout effect so every page repaints in the new palette without a flash)
  useLayoutEffect(() => {
    localStorage.setItem('app-color-theme', colorTheme)
    document.documentElement.setAttribute('data-color-theme', colorTheme)
    document.body.setAttribute('data-color-theme', colorTheme)
  }, [colorTheme])

  // Keep the color theme in sync across open tabs/windows
  useEffect(() => {
    const handleColorThemeStorage = (e) => {
      if (e.key === 'app-color-theme' || e.key === null) {
        setColorTheme(localStorage.getItem('app-color-theme') || 'default')
      }
    }
    window.addEventListener('storage', handleColorThemeStorage)
    return () => window.removeEventListener('storage', handleColorThemeStorage)
  }, [])

  // Theme toggle function
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    saveThemePreference(window.localStorage, next)
    setTheme(next)
  }

  const setThemeMode = (mode) => {
    if (mode === 'dark' || mode === 'light') {
      saveThemePreference(window.localStorage, mode)
      setTheme(mode)
    }
  }

  const toggleRtl = () => setIsRtl((prev) => !prev)

  // Batch apply configuration (from Theme & Layout modal Apply button)
  const applyThemeSettings = ({
    theme: newTheme,
    headerPosition: newHeaderPos,
    navPosition: newNavPos,
    isRtl: newRtl,
    colorTheme: newColorTheme
  }) => {
    if (newTheme !== undefined) setThemeMode(newTheme)
    if (newHeaderPos !== undefined) setHeaderPosition(newHeaderPos)
    if (newNavPos !== undefined) setNavPosition(newNavPos)
    if (newRtl !== undefined) setIsRtl(newRtl)
    if (newColorTheme !== undefined) setColorTheme(newColorTheme)
  }

  // Reset all theme configurations to system defaults
  const resetThemeConfig = () => {
    // Detect system preference
    const systemPrefersDark = window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches

    saveThemePreference(window.localStorage, null)
    setTheme(systemPrefersDark ? 'dark' : 'light')
    setHeaderPosition('fixed')
    setNavPosition('side')
    setIsRtl(false)
    setColorTheme('default')
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        isDark: theme === 'dark',
        isLight: theme === 'light',
        toggleTheme,
        setThemeMode,
        setTheme: setThemeMode,
        headerPosition,
        setHeaderPosition,
        navPosition,
        setNavPosition,
        isRtl,
        setIsRtl,
        toggleRtl,
        colorTheme,
        setColorTheme,
        activeModule,
        setActiveModule,
        applyThemeSettings,
        resetThemeConfig,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export const useTheme = () => {
  const context = useContext(ThemeContext)
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider')
  }
  return context
}
