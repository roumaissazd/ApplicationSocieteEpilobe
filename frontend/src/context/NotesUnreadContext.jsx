import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api'
import { useAuth } from './AuthContext'

const NotesUnreadContext = createContext(null)
const INTERVALLE_RAFRAICHISSEMENT = 8000

export function NotesUnreadProvider({ children }) {
  const { canWrite } = useAuth()
  const [nonLus, setNonLus] = useState(0)

  useEffect(() => {
    if (!canWrite) {
      setNonLus(0)
      return
    }

    let annule = false
    function charger() {
      api
        .getNotesCompteur()
        .then((data) => {
          if (!annule) setNonLus(data.nonLus)
        })
        .catch(() => {})
    }

    charger()
    const timer = setInterval(charger, INTERVALLE_RAFRAICHISSEMENT)
    return () => {
      annule = true
      clearInterval(timer)
    }
  }, [canWrite])

  async function marquerVu() {
    setNonLus(0)
    try {
      await api.marquerNotesVues()
    } catch {
      // Pas grave si ça échoue — le prochain sondage remettra le vrai compteur.
    }
  }

  return <NotesUnreadContext.Provider value={{ nonLus, marquerVu }}>{children}</NotesUnreadContext.Provider>
}

export function useNotesUnread() {
  const ctx = useContext(NotesUnreadContext)
  if (!ctx) throw new Error('useNotesUnread doit être utilisé dans un NotesUnreadProvider')
  return ctx
}
