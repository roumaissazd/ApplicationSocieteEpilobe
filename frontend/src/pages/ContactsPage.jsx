import { useEffect, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import Loader from '../components/Loader'

function cell(value) {
  return value ? value : <span className="text-muted">—</span>
}

function ContactsPage() {
  const query = usePageSearch('Rechercher un contact, un client, une fonction...')
  const [contacts, setContacts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    setLoading(true)
    api
      .getContacts(query)
      .then(setContacts)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(contacts)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Contacts</div>
          <div className="page-subtitle">{contacts.length} contact(s) — import EPILOBE (comptes anonymisés exclus)</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : contacts.length === 0 ? (
            <div className="alert alert-info">Aucun contact trouvé.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Nom</th>
                      <th>Client</th>
                      <th>Fonction</th>
                      <th>Email</th>
                      <th>Téléphone</th>
                      <th>Mobile</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((c) => (
                      <tr key={c.id_contact}>
                        <td>{c.civilite} {c.prenom} {c.nom}</td>
                        <td>{c.nom_client}</td>
                        <td>{cell(c.fonction)}</td>
                        <td>{cell(c.email)}</td>
                        <td>{cell(c.telephone)}</td>
                        <td>{cell(c.mobile)}</td>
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

export default ContactsPage
