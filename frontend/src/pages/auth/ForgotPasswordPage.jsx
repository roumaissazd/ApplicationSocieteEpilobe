import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import './AuthLayout.css'

function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [envoye, setEnvoye] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      await api.motDePasseOublie(email)
      setEnvoye(true)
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

        <div className="auth-title">Mot de passe oublié</div>
        <div className="auth-subtitle">Reçois un lien pour choisir un nouveau mot de passe</div>

        {error && <div className="alert alert-danger">{error}</div>}

        {envoye ? (
          <div className="alert alert-success">
            Si un compte existe avec cet email, un lien de réinitialisation vient d'être envoyé.
          </div>
        ) : (
          <form onSubmit={onSubmit}>
            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
              {loading ? 'Envoi...' : 'Envoyer le lien'}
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

export default ForgotPasswordPage
