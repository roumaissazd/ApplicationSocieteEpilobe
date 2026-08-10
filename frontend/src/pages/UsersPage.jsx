import { useEffect, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import Loader from '../components/Loader'
import { PASSWORD_MESSAGE, estMotDePasseValide } from '../utils/passwordPolicy'

const ROLES = ['EnAttente', 'Visiteur', 'Planificateur', 'Admin']

const ROLE_LABELS = {
  Admin: 'Admin',
  Planificateur: 'Planificateur',
  Visiteur: 'Visiteur',
  EnAttente: 'En attente',
}

function formatDate(iso) {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('fr-FR')
}

function UsersPage() {
  usePageSearch('Rechercher un utilisateur...')
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busyId, setBusyId] = useState(null)

  function charger() {
    setLoading(true)
    api
      .getUsers()
      .then(setUsers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(charger, [])

  async function onRoleChange(user, role) {
    setBusyId(user.idUtilisateur)
    setError(null)
    try {
      await api.updateUserRole(user.idUtilisateur, role)
      charger()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function onDelete(user) {
    if (!confirm(`Supprimer le compte de ${user.nom} ?`)) return
    setBusyId(user.idUtilisateur)
    setError(null)
    try {
      await api.deleteUser(user.idUtilisateur)
      charger()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  async function onResetPassword(user) {
    let nouveauMotDePasse = prompt(`Nouveau mot de passe pour ${user.nom} :\n${PASSWORD_MESSAGE}`)
    if (!nouveauMotDePasse) return

    while (!estMotDePasseValide(nouveauMotDePasse)) {
      nouveauMotDePasse = prompt(`Mot de passe invalide.\n${PASSWORD_MESSAGE}`)
      if (!nouveauMotDePasse) return
    }

    setBusyId(user.idUtilisateur)
    setError(null)
    try {
      await api.resetUserPassword(user.idUtilisateur, nouveauMotDePasse)
      alert(`Mot de passe réinitialisé pour ${user.nom}. Communique-lui le nouveau mot de passe.`)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyId(null)
    }
  }

  const enAttente = users.filter((u) => u.role === 'EnAttente')
  const autres = users.filter((u) => u.role !== 'EnAttente')

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Gestion des utilisateurs</div>
          <div className="page-subtitle">{users.length} compte(s) — attribution des rôles</div>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <Loader />
      ) : (
        <>
          {enAttente.length > 0 && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">En attente d'approbation</h3>
              </div>
              <div className="card-body">
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Email</th>
                      <th>Créé le</th>
                      <th>Attribuer un rôle</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enAttente.map((u) => (
                      <tr key={u.idUtilisateur}>
                        <td>{u.nom}</td>
                        <td>{u.email}</td>
                        <td>{formatDate(u.dateCreation)}</td>
                        <td>
                          <select
                            className="form-select"
                            value=""
                            disabled={busyId === u.idUtilisateur}
                            onChange={(e) => e.target.value && onRoleChange(u, e.target.value)}
                          >
                            <option value="">-- choisir --</option>
                            <option value="Planificateur">Planificateur</option>
                            <option value="Visiteur">Visiteur</option>
                            <option value="Admin">Admin</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Tous les comptes</h3>
            </div>
            <div className="card-body">
              {autres.length === 0 ? (
                <div className="alert alert-info">Aucun compte actif pour le moment.</div>
              ) : (
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Email</th>
                      <th>Rôle</th>
                      <th>Créé le</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {autres.map((u) => (
                      <tr key={u.idUtilisateur}>
                        <td>{u.nom}</td>
                        <td>{u.email}</td>
                        <td>
                          <select
                            className="form-select"
                            value={u.role}
                            disabled={busyId === u.idUtilisateur}
                            onChange={(e) => onRoleChange(u, e.target.value)}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>{formatDate(u.dateCreation)}</td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={busyId === u.idUtilisateur}
                            onClick={() => onResetPassword(u)}
                            style={{ marginRight: '8px' }}
                          >
                            Réinitialiser le mot de passe
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            disabled={busyId === u.idUtilisateur}
                            onClick={() => onDelete(u)}
                          >
                            Supprimer
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </>
  )
}

export default UsersPage
