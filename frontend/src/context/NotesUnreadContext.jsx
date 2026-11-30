import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useAuth } from './AuthContext'

const NotesUnreadContext = createContext(null)
const INTERVALLE_RAFRAICHISSEMENT = 8000

// Petit "ding" généré directement (pas de fichier audio à charger) — un son discret pour signaler
// un nouveau message, y compris une réponse de l'assistant IA qui arrive après quelques secondes.
function jouerSonNotification() {
  try {
    const Contexte = window.AudioContext || window.webkitAudioContext
    const contexte = new Contexte()
    const oscillateur = contexte.createOscillator()
    const gain = contexte.createGain()
    oscillateur.type = 'sine'
    oscillateur.frequency.setValueAtTime(880, contexte.currentTime)
    gain.gain.setValueAtTime(0.15, contexte.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, contexte.currentTime + 0.3)
    oscillateur.connect(gain)
    gain.connect(contexte.destination)
    oscillateur.start()
    oscillateur.stop(contexte.currentTime + 0.3)
  } catch {
    // Lecture bloquée (politique du navigateur avant toute interaction, ou API absente) : pas grave.
  }
}

export function NotesUnreadProvider({ children }) {
  const { canWrite } = useAuth()
  const [nonLus, setNonLus] = useState(0)
  // Premier chargement = refléter l'état déjà existant, pas une "nouvelle" arrivée : pas de son.
  const premierChargement = useRef(true)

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
          if (annule) return
          setNonLus((precedent) => {
            if (!premierChargement.current && data.nonLus > precedent) {
              jouerSonNotification()
            }
            premierChargement.current = false
            return data.nonLus
          })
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
