import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Loader from './Loader'
import PendingApprovalPage from '../pages/auth/PendingApprovalPage'

export function ProtectedRoute() {
  const { isAuthenticated, isPending, verificationEnCours } = useAuth()
  const location = useLocation()

  // Le cookie httpOnly n'est pas lisible en JS : tant que /api/Auth/me n'a pas répondu, on ne sait
  // pas encore si la session est valide — ne jamais rediriger vers /login prématurément pendant ce
  // court instant (sinon un utilisateur déjà connecté serait éjecté à chaque rafraîchissement).
  if (verificationEnCours) {
    return <Loader />
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (isPending) {
    return <PendingApprovalPage />
  }

  return <Outlet />
}

export function AdminRoute() {
  const { isAdmin } = useAuth()

  if (!isAdmin) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export function CanWriteRoute() {
  const { canWrite } = useAuth()

  if (!canWrite) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}

export default ProtectedRoute
