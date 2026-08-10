import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import { useAuth } from '../context/AuthContext'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import Loader from '../components/Loader'

function formatDate(iso) {
  if (!iso) return '-'
  const d = new Date(iso)
  return d.toLocaleDateString('fr-FR')
}

function PlanningListPage() {
  const { canWrite } = useAuth()
  const query = usePageSearch('Rechercher une planification...')
  const [planifs, setPlanifs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  function charger() {
    setLoading(true)
    api
      .getPlanifs()
      .then(setPlanifs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }

  useEffect(charger, [])

  async function basculerValidation(planif) {
    try {
      if (planif.statut === 'validé') {
        await api.annulerValidationPlanif(planif)
      } else {
        await api.validerPlanif(planif)
      }
      charger()
    } catch (err) {
      alert(err.message)
    }
  }

  const filtreLower = query.trim().toLowerCase()
  const planifsFiltres = filtreLower
    ? planifs.filter((p) => (p.lib_planif || '').toLowerCase().includes(filtreLower) || formatDate(p.date_courses).includes(filtreLower))
    : planifs

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(planifsFiltres)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Planifications</div>
          <div className="page-subtitle">{planifs.length} planification(s)</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : planifsFiltres.length === 0 ? (
            <div className="alert alert-info">Aucune planification pour le moment.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Id</th>
                      <th>Date courses</th>
                      <th>Libellé</th>
                      <th>Nb courses</th>
                      <th>Courses planifiées</th>
                      <th>Nb chauffeurs</th>
                      <th>CA HT</th>
                      <th>Statut</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((p) => (
                      <tr key={p.id_planif}>
                        <td>{p.id_planif}</td>
                        <td>{formatDate(p.date_courses)}</td>
                        <td>{p.lib_planif}</td>
                        <td>{p.nb_courses}</td>
                        <td>{p.nb_courses_planifiees}</td>
                        <td>{p.nb_chauff}</td>
                        <td>{Number(p.ca_ht_planif ?? 0).toFixed(2)} €</td>
                        <td>
                          {p.statut === 'validé' ? (
                            <span className="badge badge-success">Validé</span>
                          ) : (
                            <span className="badge badge-secondary">En attente</span>
                          )}
                        </td>
                        <td>
                          <Link to={`/planning/${p.id_planif}`} className="btn btn-primary">
                            {canWrite ? 'Gérer' : 'Voir'}
                          </Link>
                          {canWrite && (
                            <button
                              type="button"
                              className={p.statut === 'validé' ? 'btn btn-warning' : 'btn btn-success'}
                              onClick={() => basculerValidation(p)}
                            >
                              {p.statut === 'validé' ? 'Annuler la validation' : 'Valider'}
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

export default PlanningListPage
