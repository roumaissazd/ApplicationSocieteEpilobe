import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const CLE_THEME = 'epilobe-theme'

function lireThemeSauvegarde() {
  try {
    const valeur = localStorage.getItem(CLE_THEME)
    return valeur === 'light' || valeur === 'dark' ? valeur : null
  } catch {
    return null
  }
}

function themeSysteme() {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

// Thème clair/sombre de toute l'application (attribut data-theme sur <html>, voir ui.css).
// Suit la préférence du système tant que l'utilisateur n'a rien choisi explicitement ; dès qu'il
// bascule, son choix est mémorisé et prime sur l'OS. Un script dans index.html applique déjà le
// choix sauvegardé avant le premier rendu pour éviter un flash clair→sombre au chargement.
export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => lireThemeSauvegarde() ?? themeSysteme())

  useEffect(() => {
    const mql = window.matchMedia('(prefers-color-scheme: dark)')
    function onChange(e) {
      if (!lireThemeSauvegarde()) setTheme(e.matches ? 'dark' : 'light')
    }
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  function basculerTheme() {
    setTheme((actuel) => {
      const nouveau = actuel === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(CLE_THEME, nouveau)
      } catch {
        // localStorage indisponible (navigation privée...) : le choix ne persiste pas, sans bloquer l'UI.
      }
      document.documentElement.setAttribute('data-theme', nouveau)
      return nouveau
    })
  }

  return <ThemeContext.Provider value={{ theme, basculerTheme }}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme doit être utilisé dans un ThemeProvider')
  return ctx
}
