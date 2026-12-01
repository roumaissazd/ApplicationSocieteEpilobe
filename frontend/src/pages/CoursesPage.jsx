import { useEffect, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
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

function CoursesPage() {
  const query = usePageSearch('Rechercher un client, un passager, un chauffeur...')
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    api
      .getCourses(query)
      .then(setCourses)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(courses)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Courses</div>
          <div className="page-subtitle">{courses.length} course(s) — table active (`db_courses`), pas encore rattachées à une planification</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : courses.length === 0 ? (
            <div className="alert alert-info">Aucune course trouvée.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Passager</th>
                      <th>Client</th>
                      <th>Début</th>
                      <th>Fin</th>
                      <th>Départ</th>
                      <th>Arrivée</th>
                      <th>Chauffeur</th>
                      <th>Statut</th>
                      <th className="num">Prix HT</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((c) => (
                      <tr key={c.id_course}>
                        <td>{formatDate(c.date_course)}</td>
                        <td>{c.nom_passagers}</td>
                        <td>{c.nom_client}</td>
                        <td>{formatHeure(c.heur_deb_course)}</td>
                        <td>{formatHeure(c.heur_fin_course)}</td>
                        <td>{c.adr_depart}</td>
                        <td>{c.adr_arrivee}</td>
                        <td>
                          {c.id_chauff > 0 ? `${c.prenom_chauff} ${c.nom_chauff}` : <span className="text-muted">Non affecté</span>}
                        </td>
                        <td>{c.statut_mission}</td>
                        <td className="num">{Number(c.prix_vente_ht ?? 0).toFixed(2)} €</td>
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

export default CoursesPage
