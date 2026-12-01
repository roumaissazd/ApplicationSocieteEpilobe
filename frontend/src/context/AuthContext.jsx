import { createContext, useContext, useEffect, useState } from 'react'
import { api, setUnauthorizedHandler } from '../api'

const AuthContext = createContext(null)
// Cache non sensible (nom/email/role seulement, jamais le token — qui n'existe plus côté JS
// depuis le passage au cookie httpOnly) : sert uniquement à afficher l'UI tout de suite au
// chargement, sans "flash" de déconnexion, en attendant la confirmation du serveur.
const STORAGE_KEY = 'epilobeai_auth'

// Le contenu de localStorage peut être altéré (autre script, onglet, ou manuellement dans les
// devtools) : on ne fait jamais confiance à sa forme sans la valider, ni en lecture ni en écriture.
function estAuthValide(valeur) {
  return (
    typeof valeur === 'object' &&
    valeur !== null &&
    typeof valeur.nom === 'string' &&
    typeof valeur.email === 'string' &&
    typeof valeur.role === 'string'
  )
}

function lireCache() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const valeur = JSON.parse(raw)
    return estAuthValide(valeur) ? valeur : null
  } catch {
    return null
  }
}

function ecrireCache(auth) {
  try {
    if (auth && estAuthValide(auth)) {
      // String(...) reconstruit des chaines neuves (pas les references d'origine) : plus net pour
      // un analyseur de flux de donnees que de faire confiance aux proprietes telles quelles.
      const aEnregistrer = { nom: String(auth.nom), email: String(auth.email), role: String(auth.role) }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(aEnregistrer))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // localStorage indisponible (navigation privée...) : pas grave, juste un flash possible.
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuthState] = useState(lireCache)
  const [verificationEnCours, setVerificationEnCours] = useState(true)

  function setAuth(valeur) {
    setAuthState(valeur)
    ecrireCache(valeur)
  }

  // Le serveur reste la seule source de vérité (le cookie httpOnly n'est pas lisible en JS) :
  // on lui demande qui il reconnaît dès le montage, et on corrige/efface le cache si besoin.
  useEffect(() => {
    api
      .getMonSession()
      .then(setAuth)
      .catch(() => setAuth(null))
      .finally(() => setVerificationEnCours(false))
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => setAuth(null))
  }, [])

  function login(authResponse) {
    setAuth(authResponse)
  }

  async function logout() {
    try {
      await api.logout()
    } catch {
      // Le cookie expire de toute façon tout seul ; pas bloquant pour la déconnexion côté UI.
    }
    setAuth(null)
  }

  const role = auth?.role ?? null
  const isPending = role === 'EnAttente'
  const isAdmin = role === 'Admin'
  const canWrite = role === 'Admin' || role === 'Planificateur'

  return (
    <AuthContext.Provider
      value={{
        auth,
        login,
        logout,
        isAuthenticated: !!auth,
        verificationEnCours,
        role,
        isPending,
        isAdmin,
        canWrite,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth doit être utilisé dans un AuthProvider')
  return ctx
}
