import { useAuth } from '../../context/AuthContext'
import './AuthLayout.css'

function PendingApprovalPage() {
  const { auth, logout } = useAuth()

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-brand-mark">E</span>
          <div>
            <div className="auth-brand-text">EpilobeAI</div>
            <div className="auth-brand-sub">Transport adapté</div>
          </div>
        </div>

        <div className="auth-title">Compte en attente</div>
        <div className="auth-subtitle">
          Bonjour {auth?.nom}, ton compte a bien été créé mais n'a pas encore de rôle. Un administrateur doit
          t'attribuer un accès (Planificateur ou Visiteur) avant que tu puisses utiliser l'application.
        </div>

        <div className="alert alert-info">
          Une fois ton rôle attribué, déconnecte-toi puis reconnecte-toi pour qu'il s'applique.
        </div>

        <button type="button" className="btn btn-secondary auth-submit" onClick={logout}>
          Déconnexion
        </button>
      </div>
    </div>
  )
}

export default PendingApprovalPage
