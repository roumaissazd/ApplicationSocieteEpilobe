import { useAuth } from '../../context/AuthContext'
import './AuthLayout.css'

function PendingApprovalPage() {
  const { auth, logout } = useAuth()

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <img className="auth-brand-mark" src="/logo-epilobe.png" alt="EPILOBE" />
          <div>
            <div className="auth-brand-text">EpilobeAI</div>
            <div className="auth-brand-sub">Transport adapté</div>
          </div>
        </div>

        <div className="auth-title">Compte en attente</div>
        <div className="auth-subtitle">
          Bonjour {auth?.nom}, ton compte a bien été créé mais n'a pas encore de rôle. Un administrateur doit
          t'attribuer un accès (Planificateur ou Administrateur) avant que tu puisses utiliser l'application.
        </div>

        <div className="alert alert-info">
          Une fois ton rôle attribué, reconnecte-toi pour accéder à l'application.
        </div>

        <button type="button" className="btn btn-primary auth-submit" onClick={logout}>
          OK
        </button>
      </div>
    </div>
  )
}

export default PendingApprovalPage
