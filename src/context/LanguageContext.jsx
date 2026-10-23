import { createContext, useContext, useState, useEffect } from 'react'

const LanguageContext = createContext(null)
const LANG_KEY = 'store-mapping-lang'

export const LanguageProvider = ({ children }) => {
  const [lang, setLang] = useState(() => {
    // Load from localStorage on initial render (supports both store-mapping-lang and app-lang)
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem(LANG_KEY) || localStorage.getItem('app-lang')
      return saved === 'km' || saved === 'kh' ? 'kh' : 'en'
    }
    return 'en'
  })

  // Observe language changes from documentElement or localStorage
  useEffect(() => {
    const handleStorage = (e) => {
      if ((e.key === LANG_KEY || e.key === 'app-lang') && e.newValue) {
        setLang(e.newValue === 'km' || e.newValue === 'kh' ? 'kh' : 'en')
      }
    }
    window.addEventListener('storage', handleStorage)

    const observer = new MutationObserver(() => {
      const docLang = document.documentElement.lang
      if (docLang) {
        const nextLang = docLang === 'km' || docLang === 'kh' ? 'kh' : 'en'
        if (nextLang !== lang) setLang(nextLang)
      }
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] })

    return () => {
      window.removeEventListener('storage', handleStorage)
      observer.disconnect()
    }
  }, [lang])

  // Persist to localStorage and sync document typography classes whenever language changes
  useEffect(() => {
    localStorage.setItem('app-lang', lang)
    localStorage.setItem(LANG_KEY, lang === 'kh' ? 'km' : lang)
    if (typeof document !== 'undefined') {
      const isKhmer = lang === 'kh' || lang === 'km'
      document.documentElement.lang = isKhmer ? 'km' : 'en'
      document.documentElement.setAttribute('data-lang', isKhmer ? 'km' : 'en')
      if (isKhmer) {
        document.documentElement.classList.add('lang-kh')
        document.documentElement.classList.remove('lang-en')
      } else {
        document.documentElement.classList.add('lang-en')
        document.documentElement.classList.remove('lang-kh')
      }
    }
  }, [lang])

  const toggleLang = () => setLang(l => l === 'en' ? 'kh' : 'en')
  const setLanguage = (newLang) => setLang(newLang)

  return (
    <LanguageContext.Provider value={{ lang, toggleLang, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  )
}

export const useLanguage = () => {
  const context = useContext(LanguageContext)
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider')
  }
  return context
}