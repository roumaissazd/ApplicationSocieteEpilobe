import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../context/AuthContext'
import { PASSWORD_MESSAGE, PASSWORD_PATTERN, estMotDePasseValide } from '../../utils/passwordPolicy'
import PasswordInput from '../../components/PasswordInput'
import './AuthLayout.css'

function RegisterPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [motDePasse, setMotDePasse] = useState('')
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)

    if (!estMotDePasseValide(motDePasse)) {
      setError(PASSWORD_MESSAGE)
      return
    }

    setLoading(true)
    try {
      const result = await api.register(nom, email, motDePasse)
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

        <div className="auth-title">Créer un compte</div>
        <div className="auth-subtitle">Accès administrateur au dashboard de planification</div>

        {error && <div className="alert alert-danger">{error}</div>}

        <form
          onSubmit={(e) => {
            // onSubmit gere deja ses erreurs (try/catch interne) : promesse volontairement
            // ignoree, un gestionnaire d'evenement ne peut pas etre awaite.
            void onSubmit(e)
          }}
        >
          <div className="auth-field">
            <label htmlFor="nom">Nom</label>
            <input id="nom" type="text" required value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" />
          </div>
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
              minLength={7}
              pattern={PASSWORD_PATTERN}
              title={PASSWORD_MESSAGE}
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              autoComplete="new-password"
            />
            <div className="auth-hint">{PASSWORD_MESSAGE}</div>
          </div>
          <button type="submit" className="btn btn-primary auth-submit" disabled={loading}>
            {loading ? 'Création...' : 'Créer le compte'}
          </button>
        </form>

        <div className="auth-switch">
          Déjà un compte ? <Link to="/login">Se connecter</Link>
        </div>
      </div>
    </div>
  )
}

export default RegisterPage
