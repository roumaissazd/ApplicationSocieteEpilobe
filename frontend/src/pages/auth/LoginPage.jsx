import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import PasswordInput from '../../components/PasswordInput'
import FaceLogin from '../../components/FaceLogin'
import { IconCamera } from '../../components/Icons'
import './AuthLayout.css'

function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)
  const [modeVisage, setModeVisage] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const result = await api.login(email, motDePasse)
      login(result)
      void navigate('/', { replace: true })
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

        <div className="auth-title">Connexion</div>
        <div className="auth-subtitle">Accède à ton espace de planification</div>

        {modeVisage ? (
          <FaceLogin emailInitial={email} onRetour={() => setModeVisage(false)} />
        ) : (
          <>
        {error && <div className="alert alert-danger">{error}</div>}

        <form
          onSubmit={(e) => {
            // onSubmit gere deja ses erreurs (try/catch interne) : promesse volontairement
            // ignoree, un gestionnaire d'evenement ne peut pas etre awaite.
            void onSubmit(e)
          }}
        >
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
          <div className="auth-field">
            <label htmlFor="password">Mot de passe</label>
            <PasswordInput
              id="password"
              required
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              autoComplete="current-password"
            />
            <Link to="/mot-de-passe-oublie" className="auth-forgot-link">
              Mot de passe oublié ?
            </Link>
          </div>
          <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>

        <div className="auth-alternative">ou</div>
        <button type="button" className="btn btn-secondary btn-face" onClick={() => setModeVisage(true)}>
          <IconCamera width={16} height={16} /> Se connecter avec le visage (Face ID)
        </button>
          </>
        )}

        <div className="auth-switch">
          Pas encore de compte ? <Link to="/register">Créer un compte</Link>
        </div>
      </div>
    </div>
  )
}

export default LoginPage
