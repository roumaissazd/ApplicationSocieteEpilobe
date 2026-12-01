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
import AjouterChauffeurPopup from '../components/AjouterChauffeurPopup'
import { IconPlus } from '../components/Icons'
import { FILTRES_VIDES, filtrerChauffeurs, nombreFiltresActifs } from '../utils/chauffeurFiltres'
import { optionsDistinctes } from '../utils/filtres'

function cell(value) {
  return value ? value : <span className="text-muted">—</span>
}

const estActif = (d) => (d.collaboration_en_cours ?? '').trim() === 'Activé'

// `nw` : la valeur reste sur une seule ligne (téléphones, dates, codes). `defaut: false` : colonne
// masquée tant qu'on ne la coche pas dans « Colonnes ».
const COLONNES = [
  {
    key: 'chauffeur',
    label: 'Chauffeur',
    rendu: (d) => (
      <>
        <span
          className={`statut-point${estActif(d) ? ' actif' : ''}`}
          title={estActif(d) ? 'Collaboration en cours' : 'Collaboration désactivée'}
        />
        {d.civilite} {d.prenom} {d.nom}
      </>
    ),
  },
  { key: 'partenaire', label: 'Partenaire', rendu: (d) => cell(d.partenaire) },
  { key: 'matricule', label: 'Matricule', nw: true, rendu: (d) => cell(d.matricule) },
  { key: 'adresse', label: 'Adresse', rendu: (d) => cell(d.adresse) },
  { key: 'code_postal', label: 'Code postal', nw: true, rendu: (d) => cell(d.code_postal) },
  { key: 'ville', label: 'Ville', rendu: (d) => cell(d.ville) },
  { key: 'tel_fixe', label: 'Tél. fixe', nw: true, rendu: (d) => cell(d.telephone_fixe) },
  { key: 'mobile', label: 'Mobile', nw: true, rendu: (d) => cell(d.telephone_mobile) },
  { key: 'mobile2', label: 'Mobile 2', nw: true, rendu: (d) => cell(d.telephone_mobile2) },
  { key: 'email', label: 'Email', rendu: (d) => cell(d.email) },
  { key: 'voiture', label: 'Voiture', rendu: (d) => cell(d.voiture) },
  { key: 'visualimo', label: 'Présent Visualimo', rendu: (d) => cell(d.present_visualimo) },
  { key: 'contrat', label: 'Type de contrat', rendu: (d) => cell(d.type_contrat) },
  { key: 'embauche', label: 'Date embauche', nw: true, rendu: (d) => cell(d.date_embauche) },
  { key: 'permis', label: 'N° permis', nw: true, rendu: (d) => cell(d.num_permis) },
  { key: 'validite', label: 'Validité permis', nw: true, rendu: (d) => cell(d.validite_permis) },
  {
    key: 'statut',
    label: 'Statut',
    defaut: false,
    nw: true,
    rendu: (d) => (
      <span className={`badge ${estActif(d) ? 'badge-success' : 'badge-secondary'}`}>
        {estActif(d) ? 'Activé' : 'Désactivé'}
      </span>
    ),
  },
]

const FILTRES = [
  { cle: 'statut', label: 'Statut', champ: 'collaboration_en_cours' },
  { cle: 'partenaire', label: 'Partenaire', champ: 'partenaire' },
  { cle: 'contrat', label: 'Type de contrat', champ: 'type_contrat', avecVide: true },
  { cle: 'visualimo', label: 'Présent Visualimo', champ: 'present_visualimo' },
]

function ChauffeursPage() {
  const query = usePageSearch('Rechercher un chauffeur, une ville, un matricule...')
  const [dossiers, setDossiers] = useState([])
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [valeurs, setValeurs] = useState(FILTRES_VIDES)
  const { visibles, setVisibles, reinitialiser } = useColonnesVisibles('epilobeai_colonnes_chauffeurs', COLONNES)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)

  useEffect(() => {
    setLoading(true)
    api
      .getChauffeurDossiers(query)
      .then(setDossiers)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [query])

  const filtres = useMemo(
    () => FILTRES.map((f) => ({ ...f, options: optionsDistinctes(dossiers, f.champ, { avecVide: f.avecVide }) })),
    [dossiers],
  )
  const affiches = useMemo(() => filtrerChauffeurs(dossiers, valeurs), [dossiers, valeurs])
  const nbActifs = nombreFiltresActifs(valeurs)
  const colonnesAffichees = COLONNES.filter((c) => visibles.includes(c.key))

  const { pageData, page, setPage, pageSize, setPageSize, totalPages, total } = usePagination(affiches)

  function onChauffeurCree(cree) {
    setDossiers((courants) => [cree, ...courants])
    setAjoutOuvert(false)
  }

  const maj = (cle) => (e) => setValeurs((v) => ({ ...v, [cle]: e.target.value }))
  const classeActif = (valeur) => (valeur ? 'actif' : undefined)

  const periodeEmbauche = (
    <div className="filtre">
      <span className="filtre-label">Embauché entre</span>
      <div className="filtre-periode-champs">
        <input
          type="date"
          aria-label="Embauché à partir du"
          className={classeActif(valeurs.embaucheDu)}
          value={valeurs.embaucheDu}
          max={valeurs.embaucheAu || undefined}
          onChange={maj('embaucheDu')}
        />
        <span>et</span>
        <input
          type="date"
          aria-label="Embauché jusqu'au"
          className={classeActif(valeurs.embaucheAu)}
          value={valeurs.embaucheAu}
          min={valeurs.embaucheDu || undefined}
          onChange={maj('embaucheAu')}
        />
      </div>
    </div>
  )

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Chauffeurs</div>
          <div className="page-subtitle">
            {nbActifs > 0 ? `${affiches.length} sur ${dossiers.length}` : dossiers.length} chauffeur(s)
          </div>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setAjoutOuvert(true)}>
          <IconPlus width={16} height={16} aria-hidden="true" />
          Ajouter un chauffeur
        </button>
      </div>
      <div className="card">
        <FilterBar
          filtres={filtres}
          valeurs={valeurs}
          onChange={(cle, valeur) => setValeurs((v) => ({ ...v, [cle]: valeur }))}
          nbActifs={nbActifs}
          nbResultats={affiches.length}
          onReset={() => setValeurs(FILTRES_VIDES)}
          extra={periodeEmbauche}
          actions={<ColumnPicker colonnes={COLONNES} visibles={visibles} onChange={setVisibles} onReset={reinitialiser} />}
        />

        <div className="card-body">
          {error && <div className="alert alert-danger">{error}</div>}
          {loading ? (
            <Loader />
          ) : dossiers.length === 0 ? (
            <div className="alert alert-info">Aucun chauffeur trouvé.</div>
          ) : affiches.length === 0 ? (
            <div className="alert alert-info">Aucun chauffeur ne correspond à ces filtres.</div>
          ) : (
            <>
              <ScrollableTable>
                {/* table-fit : toutes les colonnes tiennent dans la largeur. Les colonnes de texte
                    passent à la ligne, celles marquées "nw" (téléphones, dates, codes) restent sur une ligne. */}
                <table className="table table-fit table-striped table-hover">
                  <thead>
                    <tr>
                      {colonnesAffichees.map((c) => (
                        <th key={c.key}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pageData.map((d) => (
                      <tr key={d.id_dossier}>
                        {colonnesAffichees.map((c) => (
                          <td key={c.key} className={c.nw ? 'nw' : undefined}>
                            {c.rendu(d)}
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

      {ajoutOuvert && <AjouterChauffeurPopup onFermer={() => setAjoutOuvert(false)} onCree={onChauffeurCree} />}
    </>
  )
}

export default ChauffeursPage
