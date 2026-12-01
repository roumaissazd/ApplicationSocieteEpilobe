import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'
import { useCamera } from '../hooks/useCamera'
import CameraVue from './CameraVue'
import { IconCamera } from './Icons'
import './FaceLogin.css'

// Connexion par Face ID : on saisit son email (qui désigne UNE personne), la caméra s'ouvre, l'IA vérifie que
// le visage présenté correspond bien à celui enregistré pour ce compte.
function FaceLogin({ emailInitial = '', onRetour }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const camera = useCamera()
  const [email, setEmail] = useState(emailInitial)
  const [analyse, setAnalyse] = useState(false)
  const [erreur, setErreur] = useState(null)

  async function scanner() {
    setErreur(null)
    if (!email.trim()) {
      setErreur('Saisis ton email avant de scanner ton visage.')
      return
    }

    const photo = await camera.capturer()
    if (!photo) return

    setAnalyse(true)
    try {
      const resultat = await api.loginVisage(email.trim(), photo)
      camera.arreter()
      login(resultat)
      void navigate('/', { replace: true })
    } catch (err) {
      setErreur(err.message)
    } finally {
      setAnalyse(false)
    }
  }

  return (
    <div className="face-login">
      <div className="auth-field">
        <label htmlFor="face-email">Email</label>
        <input
          id="face-email"
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          disabled={analyse}
        />
      </div>

      {erreur && <div className="alert alert-danger">{erreur}</div>}
      {camera.erreur && <div className="alert alert-danger">{camera.erreur}</div>}

      {camera.ouverte ? (
        <>
          <div className="face-login-camera">
            <CameraVue videoRef={camera.videoRef} />
          </div>
          <p className="face-login-aide">Place ton visage dans l’ovale, de face et bien éclairé.</p>
          <button
            type="button"
            className="btn btn-primary auth-submit"
            disabled={analyse}
            onClick={() => {
              // scanner() gere deja ses propres erreurs (try/catch/finally interne) : on ignore
              // volontairement la promesse, un gestionnaire d'evenement ne peut de toute facon pas etre awaite.
              void scanner()
            }}
          >
            <IconCamera width={16} height={16} /> {analyse ? 'Analyse par l’IA…' : 'Scanner mon visage'}
          </button>
        </>
      ) : (
        <button type="button" className="btn btn-primary auth-submit" onClick={camera.ouvrir}>
          <IconCamera width={16} height={16} /> Activer la caméra
        </button>
      )}

      <button type="button" className="face-login-retour" disabled={analyse} onClick={onRetour}>
        Utiliser mon mot de passe à la place
      </button>
    </div>
  )
}

export default FaceLogin
