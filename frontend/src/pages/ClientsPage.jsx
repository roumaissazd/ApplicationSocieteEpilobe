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
import ModifierClientPopup from '../components/ModifierClientPopup'
import AjouterClientPopup from '../components/AjouterClientPopup'
import { IconEdit, IconPlus } from '../components/Icons'
import { appliquerFiltres, optionsDistinctes, valeursVides } from '../utils/filtres'

function typeBadgeClass(type) {
  if (type === 'En compte') return 'badge-success'
  return 'badge-secondary'
}

function cell(value) {
  return value ? value : <span className="text-muted">—</span>
}

// `nw` : valeur sur une seule ligne. `defaut: false` : colonne masquée tant qu'on ne la coche pas.
const COLONNES = [
  { key: 'client', label: 'Client', rendu: (c) => c.nom_client },
  { key: 'fonction', label: 'Fonction', rendu: (c) => cell(c.fonction) },
  { key: 'email', label: 'Email', rendu: (c) => cell(c.email) },
  {
    key: 'type',
    label: 'Type de compte',
    nw: true,
    rendu: (c) => <span className={`badge ${typeBadgeClass(c.type_compte)}`}>{c.type_compte}</span>,
  },
  { key: 'categorie', label: 'Catégorie', rendu: (c) => cell(c.categorie) },
  { key: 'groupe', label: 'Groupe', rendu: (c) => cell(c.groupe) },
  { key: 'tel', label: 'Téléphone', nw: true, rendu: (c) => cell(c.tel_fixe) },
  { key: 'partenaire', label: 'Partenaire', rendu: (c) => cell(c.partenaire) },
  { key: 'compta', label: 'Exporté en comptabilité', defaut: false, rendu: (c) => cell(c.exporte_comptabilite) },
]

const FILTRES = [
  { cle: 'type', label: 'Type de compte', champ: 'type_compte' },
  { cle: 'categorie', label: 'Catégorie', champ: 'categorie', avecVide: true },
  { cle: 'groupe', label: 'Groupe', champ: 'groupe', avecVide: true },
  { cle: 'partenaire', label: 'Partenaire', champ: 'partenaire', avecVide: true },
]

function ClientsPage() {
  const query = usePageSearch('Rechercher un client, une catégorie...')
  const [clients, setClients] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [valeurs, setValeurs] = useState(() => valeursVides(FILTRES))
  const { visibles, setVisibles, reinitialiser } = useColonnesVisibles('epilobeai_colonnes_clients', COLONNES)
  const [clientEnEdition, setClientEnEdition] = useState(null)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)

  useEffect(() => {
    setLoading(true)
    api
      .getClients(query)
      .then(setClients)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const filtres = useMemo(
    () => FILTRES.map((f) => ({ ...f, options: optionsDistinctes(clients, f.champ, { avecVide: f.avecVide }) })),
    [clients],
  )
  const affiches = useMemo(() => appliquerFiltres(clients, FILTRES, valeurs), [clients, valeurs])
  const nbActifs = Object.values(valeurs).filter(Boolean).length
  const colonnesAffichees = COLONNES.filter((c) => visibles.includes(c.key))

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(affiches)

  function onClientModifie(modifie) {
    setClients((courants) => courants.map((c) => (c.id_client === modifie.id_client ? modifie : c)))
    setClientEnEdition(null)
  }

  function onClientCree(cree) {
    setClients((courants) => [cree, ...courants])
    setAjoutOuvert(false)
  }

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Clients</div>
          <div className="page-subtitle">
            {nbActifs > 0 ? `${affiches.length} sur ${clients.length}` : clients.length} client(s)
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAjoutOuvert(true)}>
          <IconPlus width={16} height={16} aria-hidden="true" />
          Ajouter un client
        </button>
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
          ) : clients.length === 0 ? (
            <div className="alert alert-info">Aucun client trouvé.</div>
          ) : affiches.length === 0 ? (
            <div className="alert alert-info">Aucun client ne correspond à ces filtres.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="table table-fit table-striped table-hover">
                  <thead>
                    <tr>
                      {colonnesAffichees.map((c) => (
                        <th key={c.key}>{c.label}</th>
                      ))}
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((c) => (
                      <tr key={c.id_client}>
                        {colonnesAffichees.map((col) => (
                          <td key={col.key} className={col.nw ? 'nw' : undefined}>
                            {col.rendu(c)}
                          </td>
                        ))}
                        <td className="nw">
                          <button type="button" className="btn btn-secondary" onClick={() => setClientEnEdition(c)}>
                            <IconEdit width={14} height={14} aria-hidden="true" />
                            Modifier
                          </button>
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

      {clientEnEdition && (
        <ModifierClientPopup
          client={clientEnEdition}
          onFermer={() => setClientEnEdition(null)}
          onModifie={onClientModifie}
        />
      )}

      {ajoutOuvert && <AjouterClientPopup onFermer={() => setAjoutOuvert(false)} onCree={onClientCree} />}
    </>
  )
}

export default ClientsPage
