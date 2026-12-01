import { createContext, useContext, useEffect, useState } from 'react'
import { api, setUnauthorizedHandler } from '../api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  // Pas de cache localStorage : le cookie httpOnly n'est de toute façon pas lisible en JS, le
  // serveur reste la seule source de vérité. On accepte le bref "verificationEnCours" (loader) à
  // chaque chargement de page plutôt que de garder une copie de la session côté navigateur
  // (SonarCloud jssecurity:S8475 — une donnée dérivée d'une réponse serveur, écrite dans un
  // stockage que n'importe quel script de la page peut ensuite relire et falsifier).
  const [auth, setAuth] = useState(null)
  const [verificationEnCours, setVerificationEnCours] = useState(true)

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
