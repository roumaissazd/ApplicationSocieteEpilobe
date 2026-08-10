import { useEffect, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import Loader from '../components/Loader'

function typeBadgeClass(type) {
  if (type === 'En compte') return 'badge-success'
  if (type === 'Bloqué') return 'badge-secondary'
  return 'badge-secondary'
}

function cell(value) {
  return value ? value : <span className="text-muted">—</span>
}

function ClientsPage() {
  const query = usePageSearch('Rechercher un client, une catégorie...')
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    api
      .getClients(query)
      .then(setClients)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(clients)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Clients</div>
          <div className="page-subtitle">{clients.length} client(s) — import EPILOBE</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : clients.length === 0 ? (
            <div className="alert alert-info">Aucun client trouvé.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Client</th>
                      <th>Fonction</th>
                      <th>Email</th>
                      <th>Type de compte</th>
                      <th>Catégorie</th>
                      <th>Groupe</th>
                      <th>Téléphone</th>
                      <th>Partenaire</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((c) => (
                      <tr key={c.id_client}>
                        <td>{c.nom_client}</td>
                        <td>{cell(c.fonction)}</td>
                        <td>{cell(c.email)}</td>
                        <td>
                          <span className={`badge ${typeBadgeClass(c.type_compte)}`}>{c.type_compte}</span>
                        </td>
                        <td>{c.categorie}</td>
                        <td>{c.groupe}</td>
                        <td>{c.tel_fixe}</td>
                        <td>{c.partenaire}</td>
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

export default ClientsPage
