import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { usePagination } from '../hooks/usePagination'
import { useColonnesVisibles } from '../hooks/useColonnesVisibles'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import ColumnPicker from '../components/ColumnPicker'
import FilterBar from '../components/FilterBar'
import Loader from '../components/Loader'
import { appliquerFiltres, optionsDistinctes, valeursVides } from '../utils/filtres'

function cell(value) {
  return value ? value : <span className="text-muted">—</span>
}

// `nw` : valeur sur une seule ligne. `defaut: false` : colonne masquée tant qu'on ne la coche pas.
const COLONNES = [
  { key: 'nom', label: 'Nom', rendu: (c) => `${c.civilite} ${c.prenom} ${c.nom}` },
  { key: 'client', label: 'Client', rendu: (c) => c.nom_client },
  { key: 'fonction', label: 'Fonction', rendu: (c) => cell(c.fonction) },
  { key: 'email', label: 'Email', rendu: (c) => cell(c.email) },
  { key: 'telephone', label: 'Téléphone', nw: true, rendu: (c) => cell(c.telephone) },
  { key: 'mobile', label: 'Mobile', nw: true, rendu: (c) => cell(c.mobile) },
  { key: 'fax', label: 'Fax', nw: true, defaut: false, rendu: (c) => cell(c.fax) },
  { key: 'langue', label: 'Langue', defaut: false, rendu: (c) => cell(c.langue) },
  { key: 'newsletter', label: 'Newsletter', defaut: false, rendu: (c) => cell(c.newsletter) },
  { key: 'droit_commandes', label: 'Droit de commande', defaut: false, rendu: (c) => cell(c.droit_commandes) },
  { key: 'droit_tarif', label: 'Droit tarif', defaut: false, rendu: (c) => cell(c.droit_tarif) },
  { key: 'droit_validation', label: 'Droit validation', defaut: false, rendu: (c) => cell(c.droit_validation) },
  { key: 'present_facture', label: 'Présent sur facture', defaut: false, rendu: (c) => cell(c.present_facture) },
  { key: 'commentaire', label: 'Commentaire', defaut: false, rendu: (c) => cell(c.commentaire) },
]

const FILTRES = [
  { cle: 'civilite', label: 'Civilité', champ: 'civilite', avecVide: true },
  { cle: 'langue', label: 'Langue', champ: 'langue' },
  { cle: 'newsletter', label: 'Newsletter', champ: 'newsletter' },
  { cle: 'commandes', label: 'Droit de commande', champ: 'droit_commandes' },
]

function ContactsPage() {
  const query = usePageSearch('Rechercher un contact, un client, une fonction...')
  const [contacts, setContacts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [valeurs, setValeurs] = useState(() => valeursVides(FILTRES))
  const { visibles, setVisibles, reinitialiser } = useColonnesVisibles('epilobeai_colonnes_contacts', COLONNES)

  useEffect(() => {
    setLoading(true)
    api
      .getContacts(query)
      .then(setContacts)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const filtres = useMemo(
    () => FILTRES.map((f) => ({ ...f, options: optionsDistinctes(contacts, f.champ, { avecVide: f.avecVide }) })),
    [contacts],
  )
  const affiches = useMemo(() => appliquerFiltres(contacts, FILTRES, valeurs), [contacts, valeurs])
  const nbActifs = Object.values(valeurs).filter(Boolean).length
  const colonnesAffichees = COLONNES.filter((c) => visibles.includes(c.key))

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(affiches)

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Contacts</div>
          <div className="page-subtitle">
            {nbActifs > 0 ? `${affiches.length} sur ${contacts.length}` : contacts.length} contact(s)
            (comptes anonymisés exclus)
          </div>
        </div>
      </div>
      <div className="card">
        <FilterBar
          filtres={filtres}
          valeurs={valeurs}
          onChange={(cle, valeur) => setValeurs((v) => ({ ...v, [cle]: valeur }))}
          nbActifs={nbActifs}
          nbResultats={affiches.length}
          onReset={() => setValeurs(valeursVides(FILTRES))}
          actions={<ColumnPicker colonnes={COLONNES} visibles={visibles} onChange={setVisibles} onReset={reinitialiser} />}
        />

        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : contacts.length === 0 ? (
            <div className="alert alert-info">Aucun contact trouvé.</div>
          ) : affiches.length === 0 ? (
            <div className="alert alert-info">Aucun contact ne correspond à ces filtres.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-fit table-striped table-hover">
                  <thead>
                    <tr>
                      {colonnesAffichees.map((c) => (
                        <th key={c.key}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((contact) => (
                      <tr key={contact.id_contact}>
                        {colonnesAffichees.map((col) => (
                          <td key={col.key} className={col.nw ? 'nw' : undefined}>
                            {col.rendu(contact)}
                          </td>
                        ))}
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
