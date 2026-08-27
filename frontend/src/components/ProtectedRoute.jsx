import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import PendingApprovalPage from '../pages/auth/PendingApprovalPage'

export function ProtectedRoute() {
  const { isAuthenticated, isPending } = useAuth()
  const location = useLocation()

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
