import { createContext, useContext, useEffect, useState } from 'react'
import { setAuthToken, setUnauthorizedHandler } from '../api'

const AuthContext = createContext(null)
const STORAGE_KEY = 'epilobeai_auth'

function readStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStorage)

  useEffect(() => {
    if (auth) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(auth))
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
    setAuthToken(auth?.token ?? null)
  }, [auth])

  useEffect(() => {
    setUnauthorizedHandler(() => setAuth(null))
  }, [])

  function login(authResponse) {
    setAuth(authResponse)
  }

  function logout() {
    setAuth(null)
  }

  const role = auth?.role ?? null
  const isPending = role === 'EnAttente'
  const isAdmin = role === 'Admin'
  const canWrite = role === 'Admin' || role === 'Planificateur'

  return (
    <AuthContext.Provider
      value={{ auth, token: auth?.token ?? null, login, logout, isAuthenticated: !!auth, role, isPending, isAdmin, canWrite }}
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
