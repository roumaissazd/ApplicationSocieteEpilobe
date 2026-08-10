import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import { useAuth } from '../context/AuthContext'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import Loader from '../components/Loader'

function formatHeure(minutes) {
  if (minutes === undefined || minutes === null) return '-'
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return `${h}h${String(m).padStart(2, '0')}`
}

function PlanningGererPage() {
  const { id } = useParams()
  const { canWrite } = useAuth()
  const query = usePageSearch('Rechercher un passager, une adresse...')
  const [planif, setPlanif] = useState(null)
  const [lignes, setLignes] = useState([])
  const [chauffeurs, setChauffeurs] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  function charger() {
    setLoading(true)
    Promise.all([api.getPlanif(id), api.getPlanifications(id), api.getChauffeurs()])
      .then(([planifData, lignesData, chauffeursData]) => {
        setPlanif(planifData)
        setLignes(lignesData)
        setChauffeurs(chauffeursData)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(charger, [id])

  async function onSelectChauffeur(idPlanification, idChauffeur) {
    try {
      if (!idChauffeur) return
      await api.affecterChauffeur(idPlanification, idChauffeur)
      charger()
    } catch (err) {
      alert(err.message)
    }
  }

  async function onDesaffecter(idPlanification) {
    try {
      await api.desaffecterChauffeur(idPlanification)
      charger()
    } catch (err) {
      alert(err.message)
    }
  }

  const filtreLower = query.trim().toLowerCase()
  const lignesFiltrees = filtreLower
    ? lignes.filter((l) =>
        `${l.nom_passagers} ${l.adr_depart} ${l.adr_arrivee}`.toLowerCase().includes(filtreLower)
      )
    : lignes

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(lignesFiltrees, 50)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Gérer la planification</div>
          {planif && (
            <div className="page-subtitle">
              N° {planif.id_planif} — {planif.nb_courses_planifiees}/{planif.nb_courses} courses planifiées
            </div>
          )}
        </div>
        <Link to="/planning" className="btn btn-secondary">
          Retour à la liste
        </Link>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : lignesFiltrees.length === 0 ? (
            <div className="alert alert-info">Aucune course dans cette planification.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Passager</th>
                      <th>Début</th>
                      <th>Fin</th>
                      <th>Départ</th>
                      <th>Arrivée</th>
                      <th>Prix HT</th>
                      <th>Chauffeur</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((l) => (
                        <tr key={l.id_planification}>
                          <td>{l.nom_passagers}</td>
                          <td>{formatHeure(l.heur_deb_course)}</td>
                          <td>{formatHeure(l.heur_fin_course)}</td>
                          <td>{l.adr_depart}</td>
                          <td>{l.adr_arrivee}</td>
                          <td>{Number(l.prix_vente_ht ?? 0).toFixed(2)} €</td>
                          <td>
                            {canWrite ? (
                              <select
                                className="form-select"
                                value={l.id_chauff || ''}
                                onChange={(e) => onSelectChauffeur(l.id_planification, e.target.value)}
                              >
                                <option value="">-- sélectionner --</option>
                                {chauffeurs.map((c) => (
                                  <option key={c.id_chauff} value={c.id_chauff}>
                                    {c.prenom_chauff} {c.nom_chauff}
                                  </option>
                                ))}
                              </select>
                            ) : l.id_chauff > 0 ? (
                              `${l.prenom_chauff} ${l.nom_chauff}`
                            ) : (
                              <span className="text-muted">Non affecté</span>
                            )}
                          </td>
                          <td>
                            {canWrite && l.id_chauff > 0 && (
                              <button type="button" className="btn btn-danger" onClick={() => onDesaffecter(l.id_planification)}>
                                Désaffecter
                              </button>
                            )}
                          </td>
                        </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollableTable>
              <Pagination
                page={page}
                totalPages={totalPages}
                onPageChange={setPage}
                pageSize={pageSize}
                onPageSizeChange={setPageSize}
                total={total}
              />
            </>
          )}
        </div>
      </div>
    </>
  )
}

export default PlanningGererPage
