import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { IconBuilding, IconCalendar, IconHistory, IconUsers } from '../components/Icons'
import Loader from '../components/Loader'

function formatDate(iso) {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('fr-FR')
}

function formatHeure(minutes) {
  if (minutes === undefined || minutes === null) return '-'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h${String(m).padStart(2, '0')}`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function DashboardPage() {
  const query = usePageSearch('Rechercher un chauffeur, un client...')
  const [chauffeurs, setChauffeurs] = useState([])
  const [clients, setClients] = useState([])
  const [planifs, setPlanifs] = useState([])
  const [historiqueCount, setHistoriqueCount] = useState(0)
  const [planifDuJour, setPlanifDuJour] = useState(null)
  const [lignesDuJour, setLignesDuJour] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([api.getChauffeurDossiers(), api.getClients(), api.getPlanifs(), api.getHistorique()])
      .then(async ([chauffeursData, clientsData, planifsData, historiqueData]) => {
        setChauffeurs(chauffeursData)
        setClients(clientsData)
        setPlanifs(planifsData)
        setHistoriqueCount(historiqueData.length)

        const today = todayIso()
        const cible = planifsData.find((p) => p.date_courses === today) || planifsData[0] || null
        setPlanifDuJour(cible)

        if (cible) {
          const lignes = await api.getPlanifications(cible.id_planif)
          setLignesDuJour(lignes)
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const filtreLower = query.trim().toLowerCase()
  const chauffeursFiltres = filtreLower
    ? chauffeurs.filter((c) => `${c.prenom} ${c.nom}`.toLowerCase().includes(filtreLower))
    : chauffeurs
  const clientsFiltres = filtreLower
    ? clients.filter((c) => c.nom_client?.toLowerCase().includes(filtreLower))
    : clients

  if (loading) return <Loader label="Chargement du tableau de bord..." />
  if (error) return <div className="alert alert-danger">{error}</div>

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Tableau de bord</div>
          <div className="page-subtitle">Vue d'ensemble de l'activité EPILOBE</div>
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-icon"><IconUsers /></div>
          <div>
            <div className="stat-card-label">Chauffeurs</div>
            <div className="stat-card-value">{chauffeurs.length}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><IconBuilding /></div>
          <div>
            <div className="stat-card-label">Clients</div>
            <div className="stat-card-value">{clients.length}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><IconCalendar /></div>
          <div>
            <div className="stat-card-label">Planifications</div>
            <div className="stat-card-value">{planifs.length}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><IconHistory /></div>
          <div>
            <div className="stat-card-label">Courses (historique)</div>
            <div className="stat-card-value">{historiqueCount}</div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            Planification du jour {planifDuJour ? `— ${formatDate(planifDuJour.date_courses)}` : ''}
          </h3>
          {planifDuJour && (
            <Link to={`/planning/${planifDuJour.id_planif}`} className="btn btn-primary">
              Gérer cette planification
            </Link>
          )}
        </div>
        <div className="card-body">
          {!planifDuJour ? (
            <div className="alert alert-info">Aucune planification disponible pour le moment.</div>
          ) : lignesDuJour.length === 0 ? (
            <div className="alert alert-info">Aucune course dans cette planification.</div>
          ) : (
            <table className="table table-bordered table-striped table-hover">
              <thead>
                <tr>
                  <th>Passager</th>
                  <th>Début</th>
                  <th>Fin</th>
                  <th>Chauffeur</th>
                </tr>
              </thead>
              <tbody>
                {lignesDuJour.map((l) => (
                  <tr key={l.id_planification}>
                    <td>{l.nom_passagers}</td>
                    <td>{formatHeure(l.heur_deb_course)}</td>
                    <td>{formatHeure(l.heur_fin_course)}</td>
                    <td>{l.id_chauff > 0 ? `${l.prenom_chauff} ${l.nom_chauff}` : <span className="text-muted">Non affecté</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <div className="dashboard-grid">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Chauffeurs</h3>
            <Link to="/chauffeurs" className="btn btn-secondary">Voir tout</Link>
          </div>
          <div className="card-body">
            {chauffeursFiltres.length === 0 ? (
              <div className="alert alert-info">Aucun chauffeur.</div>
            ) : (
              <table className="table table-bordered table-striped">
                <thead>
                  <tr><th>Nom</th><th>Ville</th><th>Matricule</th></tr>
                </thead>
                <tbody>
                  {chauffeursFiltres.slice(0, 5).map((c) => (
                    <tr key={c.id_dossier}>
                      <td>{c.prenom} {c.nom}</td>
                      <td>{c.ville}</td>
                      <td>{c.matricule}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Clients</h3>
            <Link to="/clients" className="btn btn-secondary">Voir tout</Link>
          </div>
          <div className="card-body">
            {clientsFiltres.length === 0 ? (
              <div className="alert alert-info">Aucun client.</div>
            ) : (
              <table className="table table-bordered table-striped">
                <thead>
                  <tr><th>Client</th><th>Type de compte</th></tr>
                </thead>
                <tbody>
                  {clientsFiltres.slice(0, 5).map((c) => (
                    <tr key={c.id_client}>
                      <td>{c.nom_client}</td>
                      <td>{c.type_compte}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </>
  )
}

export default DashboardPage
