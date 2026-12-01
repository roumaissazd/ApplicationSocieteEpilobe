import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, urlPhoto } from '../api'
import { useAuth } from '../context/AuthContext'
import { IconUser, IconMail, IconMapPin, IconPhone } from './Icons'

const ROLE_LABELS = {
  Admin: 'Admin',
  Planificateur: 'Planificateur',
  Visiteur: 'Visiteur',
  EnAttente: 'En attente',
}

function ProfileMenu() {
  const { auth } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [profil, setProfil] = useState(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!open) return

    api.getMonProfil().then(setProfil).catch(() => {})

    function onClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) setOpen(false)
    }
    function onEscape(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  const photo = urlPhoto(profil?.photoUrl)

  return (
    <div className="profile-menu" ref={menuRef}>
      <button type="button" className="navbar-user" onClick={() => setOpen((v) => !v)}>
        {photo ? <img src={photo} alt="" className="navbar-user-avatar" /> : <IconUser />}
        <span>{auth?.nom}</span>
      </button>

      {open && (
        <div className="profile-menu-panel">
          <div className="profile-menu-header">
            {photo ? (
              <img src={photo} alt="" className="profile-menu-avatar" />
            ) : (
              <div className="profile-menu-avatar profile-menu-avatar-placeholder">
                <IconUser width={24} height={24} />
              </div>
            )}
            <div>
              <div className="profile-menu-nom">{profil?.nom ?? auth?.nom}</div>
              <div className="profile-menu-email">{profil?.email ?? auth?.email}</div>
            </div>
          </div>

          <span className="badge badge-success">{ROLE_LABELS[auth?.role] ?? auth?.role}</span>

          <div className="profile-menu-info">
            <div className="profile-menu-info-row">
              <IconMail width={14} height={14} />
              <span>{profil?.email ?? auth?.email}</span>
            </div>
            <div className="profile-menu-info-row">
              <IconPhone width={14} height={14} />
              <span>{profil?.telephone || 'Non renseigné'}</span>
            </div>
            <div className="profile-menu-info-row">
              <IconMapPin width={14} height={14} />
              <span>{profil?.adresse || 'Non renseignée'}</span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary profile-menu-edit"
            onClick={() => {
              setOpen(false)
              void navigate('/profil/modifier')
            }}
          >
            Modifier mon profil
          </button>
        </div>
      )}
    </div>
  )
}

export default ProfileMenu
