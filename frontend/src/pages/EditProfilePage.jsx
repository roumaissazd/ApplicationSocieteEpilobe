import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, urlPhoto } from '../api'
import { useAuth } from '../context/AuthContext'
import { PASSWORD_MESSAGE, estMotDePasseValide } from '../utils/passwordPolicy'
import PasswordInput from '../components/PasswordInput'
import Loader from '../components/Loader'
import VisagesProfil from '../components/VisagesProfil'
import { IconCamera, IconLock, IconChevronRight, IconMapPin, IconMail, IconPhone, IconUser } from '../components/Icons'
import './auth/AuthLayout.css'
import './EditProfilePage.css'

const ROLE_LABELS = {
  Admin: 'Admin',
  Planificateur: 'Planificateur',
  Visiteur: 'Visiteur',
  EnAttente: 'En attente',
}

function EditProfilePage() {
  const { auth, login } = useAuth()
  const navigate = useNavigate()
  const fileInputRef = useRef(null)

  const [loading, setLoading] = useState(true)
  const [chargementError, setChargementError] = useState(null)
  const [photoUrl, setPhotoUrl] = useState(null)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoError, setPhotoError] = useState(null)

  const [nom, setNom] = useState('')
  const [email, setEmail] = useState('')
  const [adresse, setAdresse] = useState('')
  const [telephone, setTelephone] = useState('')
  const [savingInfos, setSavingInfos] = useState(false)
  const [infosError, setInfosError] = useState(null)
  const [infosSuccess, setInfosSuccess] = useState(false)

  const [motDePasseOuvert, setMotDePasseOuvert] = useState(false)
  const [motDePasseActuel, setMotDePasseActuel] = useState('')
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('')
  const [savingMotDePasse, setSavingMotDePasse] = useState(false)
  const [motDePasseError, setMotDePasseError] = useState(null)
  const [motDePasseSuccess, setMotDePasseSuccess] = useState(false)

  useEffect(() => {
    api
      .getMonProfil()
      .then((profil) => {
        setNom(profil.nom)
        setEmail(profil.email)
        setAdresse(profil.adresse ?? '')
        setTelephone(profil.telephone ?? '')
        setPhotoUrl(profil.photoUrl)
      })
      .catch((err) => setChargementError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function onChangerPhoto(e) {
    const fichier = e.target.files?.[0]
    if (!fichier) return

    setPhotoError(null)
    setUploadingPhoto(true)
    try {
      const profil = await api.uploaderPhotoProfil(fichier)
      setPhotoUrl(profil.photoUrl)
    } catch (err) {
      setPhotoError(err.message)
    } finally {
      setUploadingPhoto(false)
      e.target.value = ''
    }
  }

  async function onSubmitInfos(e) {
    e.preventDefault()
    setInfosError(null)
    setInfosSuccess(false)
    setSavingInfos(true)
    try {
      const profil = await api.updateMonProfil(nom, email, adresse, telephone)
      login({ ...auth, nom: profil.nom, email: profil.email })
      setInfosSuccess(true)
      void navigate('/')
    } catch (err) {
      setInfosError(err.message)
    } finally {
      setSavingInfos(false)
    }
  }

  async function onSubmitMotDePasse(e) {
    e.preventDefault()
    setMotDePasseError(null)
    setMotDePasseSuccess(false)

    if (!estMotDePasseValide(nouveauMotDePasse)) {
      setMotDePasseError(PASSWORD_MESSAGE)
      return
    }

    setSavingMotDePasse(true)
    try {
      await api.changerMonMotDePasse(motDePasseActuel, nouveauMotDePasse)
      setMotDePasseSuccess(true)
      setMotDePasseActuel('')
      setNouveauMotDePasse('')
      void navigate('/')
    } catch (err) {
      setMotDePasseError(err.message)
    } finally {
      setSavingMotDePasse(false)
    }
  }

  const photo = urlPhoto(photoUrl)

  if (loading) return <Loader />
  if (chargementError) return <div className="alert alert-danger">{chargementError}</div>

  return (
    <div className="profile-edit-wrap">
      <div className="page-header profile-edit-back">
        <div>
          <div className="page-title">Modifier mon profil</div>
          <div className="page-subtitle">Photo, informations personnelles et mot de passe</div>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => navigate(-1)}>
          Retour
        </button>
      </div>

      <div className="profile-hero">
        <div className="profile-hero-banner" />
        <div className="profile-hero-body">
          <div className="profile-hero-avatar-wrap">
            {photo ? (
              <img src={photo} alt="" className="profile-hero-avatar" />
            ) : (
              <div className="profile-hero-avatar profile-hero-avatar-placeholder">
                <IconUser width={36} height={36} />
              </div>
            )}
            <button
              type="button"
              className="profile-hero-photo-btn"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              aria-label="Changer la photo"
            >
              <IconCamera width={15} height={15} />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={onChangerPhoto}
            />
          </div>
          <div className="profile-hero-nom">{nom || auth?.nom}</div>
          <div className="profile-hero-email">{email || auth?.email}</div>
          <div className="profile-hero-role">
            <span className="badge badge-success">{ROLE_LABELS[auth?.role] ?? auth?.role}</span>
          </div>
          {photoError && <div className="alert alert-danger" style={{ marginTop: '0.9rem', width: '100%' }}>{photoError}</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Informations</h3>
        </div>
        <div className="card-body">
          {infosError && <div className="alert alert-danger">{infosError}</div>}
          {infosSuccess && <div className="alert alert-success">Informations mises à jour.</div>}
          <form
            onSubmit={(e) => {
              void onSubmitInfos(e)
            }}
          >
            <div className="profile-fields-grid">
              <div>
                <label className="profile-field-label" htmlFor="nom">
                  <IconUser width={15} height={15} /> Nom
                </label>
                <input
                  id="nom"
                  type="text"
                  required
                  className="profile-input"
                  value={nom}
                  onChange={(e) => setNom(e.target.value)}
                />
              </div>
              <div>
                <label className="profile-field-label" htmlFor="email">
                  <IconMail width={15} height={15} /> Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  className="profile-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="profile-field-label" htmlFor="adresse">
                  <IconMapPin width={15} height={15} /> Adresse
                </label>
                <input
                  id="adresse"
                  type="text"
                  className="profile-input"
                  value={adresse}
                  onChange={(e) => setAdresse(e.target.value)}
                />
              </div>
              <div>
                <label className="profile-field-label" htmlFor="telephone">
                  <IconPhone width={15} height={15} /> Téléphone
                </label>
                <input
                  id="telephone"
                  type="tel"
                  className="profile-input"
                  value={telephone}
                  onChange={(e) => setTelephone(e.target.value)}
                />
              </div>
            </div>
            <div className="profile-form-actions">
              <button type="submit" className="btn btn-primary" disabled={savingInfos}>
                {savingInfos ? 'Enregistrement...' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Reconnaissance faciale (Face ID)</h3>
        </div>
        <div className="card-body">
          <VisagesProfil />
        </div>
      </div>

      <div className="card">
        <div className="card-body">
          <button type="button" className="profile-password-row" onClick={() => setMotDePasseOuvert((v) => !v)}>
            <span className="profile-password-row-icon">
              <IconLock width={18} height={18} />
            </span>
            <span className="profile-password-row-text">
              <div className="profile-password-row-title">Mot de passe</div>
              <div className="profile-password-row-sub">Vous voulez modifier votre mot de passe ?</div>
            </span>
            <IconChevronRight
              width={18}
              height={18}
              className="profile-password-row-chevron"
              style={{ transform: motDePasseOuvert ? 'rotate(90deg)' : undefined }}
            />
          </button>

          {motDePasseOuvert && (
            <div className="profile-password-form">
              {motDePasseError && <div className="alert alert-danger">{motDePasseError}</div>}
              {motDePasseSuccess && <div className="alert alert-success">Mot de passe mis à jour.</div>}
              <form
                onSubmit={(e) => {
                  void onSubmitMotDePasse(e)
                }}
              >
                <div className="profile-fields-grid">
                  <div>
                    <label className="profile-field-label" htmlFor="motDePasseActuel">
                      Mot de passe actuel
                    </label>
                    <PasswordInput
                      id="motDePasseActuel"
                      required
                      value={motDePasseActuel}
                      onChange={(e) => setMotDePasseActuel(e.target.value)}
                      autoComplete="current-password"
                    />
                  </div>
                  <div>
                    <label className="profile-field-label" htmlFor="nouveauMotDePasse">
                      Nouveau mot de passe
                    </label>
                    <PasswordInput
                      id="nouveauMotDePasse"
                      required
                      value={nouveauMotDePasse}
                      onChange={(e) => setNouveauMotDePasse(e.target.value)}
                      autoComplete="new-password"
                    />
                  </div>
                </div>
                <div className="auth-hint">{PASSWORD_MESSAGE}</div>
                <div className="profile-form-actions">
                  <button type="submit" className="btn btn-primary" disabled={savingMotDePasse}>
                    {savingMotDePasse ? 'Enregistrement...' : 'Changer le mot de passe'}
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="profile-forgot-row">
            <Link to="/mot-de-passe-oublie" className="auth-forgot-link">
              Vous avez oublié votre mot de passe ?
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}

export default EditProfilePage
