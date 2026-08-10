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

function ChauffeursPage() {
  const query = usePageSearch('Rechercher un chauffeur, une ville, un matricule...')
  const [dossiers, setDossiers] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api
      .getChauffeurDossiers(query)
      .then(setDossiers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(dossiers)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Chauffeurs</div>
          <div className="page-subtitle">{dossiers.length} chauffeur(s) — import EPILOBE</div>
        </div>
      </div>
      <div className="card">
        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : dossiers.length === 0 ? (
            <div className="alert alert-info">Aucun chauffeur trouvé.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-bordered table-striped table-hover">
                  <thead>
                    <tr>
                      <th>Chauffeur</th>
                      <th>Partenaire</th>
                      <th>Matricule</th>
                      <th>Adresse</th>
                      <th>Code postal</th>
                      <th>Ville</th>
                      <th>Tél. fixe</th>
                      <th>Mobile</th>
                      <th>Mobile 2</th>
                      <th>Email</th>
                      <th>Voiture</th>
                      <th>Présent Visualimo</th>
                      <th>Type de contrat</th>
                      <th>Date embauche</th>
                      <th>N° permis</th>
                      <th>Validité permis</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((d) => (
                      <tr key={d.id_dossier}>
                        <td>{d.civilite} {d.prenom} {d.nom}</td>
                        <td>{cell(d.partenaire)}</td>
                        <td>{cell(d.matricule)}</td>
                        <td>{cell(d.adresse)}</td>
                        <td>{cell(d.code_postal)}</td>
                        <td>{cell(d.ville)}</td>
                        <td>{cell(d.telephone_fixe)}</td>
                        <td>{cell(d.telephone_mobile)}</td>
                        <td>{cell(d.telephone_mobile2)}</td>
                        <td>{cell(d.email)}</td>
                        <td>{cell(d.voiture)}</td>
                        <td>{cell(d.present_visualimo)}</td>
                        <td>{cell(d.type_contrat)}</td>
                        <td>{cell(d.date_embauche)}</td>
                        <td>{cell(d.num_permis)}</td>
                        <td>{cell(d.validite_permis)}</td>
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

export default ChauffeursPage
