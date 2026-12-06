import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api'
import { PASSWORD_MESSAGE, PASSWORD_PATTERN, estMotDePasseValide } from '../../utils/passwordPolicy'
import PasswordInput from '../../components/PasswordInput'
import './AuthLayout.css'

function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const token = searchParams.get('token') ?? ''

  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [succes, setSucces] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!estMotDePasseValide(nouveauMotDePasse)) {
      setError(PASSWORD_MESSAGE)
      return
    }

    setLoading(true)
    try {
      await api.reinitialiserMotDePasse(token, nouveauMotDePasse)
      setSucces(true)
      setTimeout(() => navigate('/login', { replace: true }), 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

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

        <div className="auth-title">Nouveau mot de passe</div>
        <div className="auth-subtitle">Choisis un nouveau mot de passe pour ton compte</div>

        {!token && <div className="alert alert-danger">Lien de réinitialisation invalide ou incomplet.</div>}
        {error && <div className="alert alert-danger">{error}</div>}

        {succes ? (
          <div className="alert alert-success">Mot de passe réinitialisé. Redirection vers la connexion...</div>
        ) : (
          <form onSubmit={onSubmit}>
            <div className="auth-field">
              <label htmlFor="nouveauMotDePasse">Nouveau mot de passe</label>
              <PasswordInput
                id="nouveauMotDePasse"
                required
                minLength={7}
                pattern={PASSWORD_PATTERN}
                title={PASSWORD_MESSAGE}
                value={nouveauMotDePasse}
                onChange={(e) => setNouveauMotDePasse(e.target.value)}
                autoComplete="new-password"
              />
              <div className="auth-hint">{PASSWORD_MESSAGE}</div>
            </div>
            <button type="submit" className="btn btn-primary auth-submit" disabled={loading || !token}>
              {loading ? 'Enregistrement...' : 'Réinitialiser le mot de passe'}
            </button>
          </form>
        )}

        <div className="auth-switch">
          <Link to="/login">Retour à la connexion</Link>
        </div>
      </div>
    </div>
  )
}

export default ResetPasswordPage
