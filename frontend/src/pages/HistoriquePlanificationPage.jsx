import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import { useColonnesVisibles } from '../hooks/useColonnesVisibles'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import ColumnPicker from '../components/ColumnPicker'
import FilterBar from '../components/FilterBar'
import Loader from '../components/Loader'
import ResumeJourneeIa from '../components/ResumeJourneeIa'
import { IconChevronLeft, IconMapPin, IconWheelchair, IconX } from '../components/Icons'
import { appliquerFiltres, optionsDistinctes, valeursVides, VALEUR_VIDE } from '../utils/filtres'
import { badgeDuStatut, groupeDeStatut } from '../utils/missionStatut'
import '../components/ReservationDetailPopup.css'
import './HistoriquePlanificationPage.css'

// Couleurs purement visuelles (regroupement au coup d'œil, comme les pastilles « Type » de
// Planification IA) : la valeur vient telle quelle de Wayplan, "rampe" est le seul code dont le
// sens est confirmé ailleurs dans l'app (icône PMR) — les autres codes gardent une couleur neutre.
const COULEUR_TYPE_VEHICULE = { rampe: '#ec4899' }
const COULEUR_TYPE_VEHICULE_DEFAUT = '#3b82f6'

function formatDate(iso) {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('fr-FR')
}

function formatHeure(heure) {
  if (!heure) return '-'
  return heure.slice(0, 5)
}

function formatNombre(valeur) {
  return new Intl.NumberFormat('fr-FR').format(valeur ?? 0)
}

function nomChauffeur(m) {
  const nom = `${m.prenom_chauffeur ?? ''} ${m.nom_chauffeur ?? ''}`.trim()
  return nom || null
}

// Filtres du tableau des courses (appliqués aux lignes affichées).
const FILTRES = [
  { cle: 'statut', label: 'Statut', champ: 'statut' },
  { cle: 'chauffeur', label: 'Chauffeur', champ: 'chauffeur_nom', avecVide: true },
  { cle: 'client', label: 'Client', champ: 'nom_client' },
  { cle: 'partenaire', label: 'Partenaire', champ: 'partenaire', avecVide: true },
  { cle: 'typeVehicule', label: 'Type de transport', champ: 'type_vehicule', avecVide: true },
]

function Cellule({ principal, secondaire, titre }) {
  return (
    <div className="hist-cellule" title={titre}>
      <div className="hist-cellule-principal">{principal || '-'}</div>
      {secondaire && <div className="hist-cellule-secondaire">{secondaire}</div>}
    </div>
  )
}

function HistoriquePlanificationPage() {
  const recherche = usePageSearch('Rechercher un client, un passager, un chauffeur...')
  const [stats, setStats] = useState(null)
  const [missions, setMissions] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [coursesOuvertes, setCoursesOuvertes] = useState(false)
  const [valeursFiltres, setValeursFiltres] = useState(() => valeursVides(FILTRES))
  const [trajetOuvert, setTrajetOuvert] = useState(null)

  const COLONNES = useMemo(
    () => [
      {
        key: 'statut',
        label: 'Statut',
        rendu: (m) => <span className={`badge ${badgeDuStatut(m.statut)}`}>{m.statut}</span>,
      },
      {
        key: 'date',
        label: 'Date et horaire',
        rendu: (m) => (
          <Cellule
            principal={formatDate(m.date_mission)}
            secondaire={m.heure_debut ? `${formatHeure(m.heure_debut)} → ${formatHeure(m.heure_fin)}` : null}
          />
        ),
      },
      {
        key: 'client',
        label: 'Client et passager',
        rendu: (m) => (
          <Cellule principal={m.nom_client} secondaire={m.passagers} titre={`${m.nom_client} — ${m.passagers}`} />
        ),
      },
      {
        key: 'trajet',
        label: 'Trajet',
        rendu: (m) => (
          <button
            type="button"
            className="hist-cellule-cliquable"
            onClick={() => setTrajetOuvert(m)}
            title="Voir le trajet en détail"
          >
            <div className="hist-trajet">
              <Cellule principal={m.prise_en_charge} titre={m.prise_en_charge} />
              <span className="hist-trajet-fleche" aria-hidden="true">→</span>
              <Cellule principal={m.destination} titre={m.destination} />
            </div>
          </button>
        ),
      },
      {
        key: 'typeTransport',
        label: 'Transport',
        rendu: (m) =>
          m.type_vehicule ? (
            <span
              className="hist-type-transport"
              style={{ background: COULEUR_TYPE_VEHICULE[m.type_vehicule.toLowerCase()] ?? COULEUR_TYPE_VEHICULE_DEFAUT }}
            >
              {m.type_vehicule}
              {m.type_vehicule.toLowerCase() === 'rampe' && (
                <IconWheelchair
                  width={13}
                  height={13}
                  className="hist-icone-handicape"
                  aria-label="Véhicule avec rampe (PMR)"
                />
              )}
            </span>
          ) : (
            <span className="hist-non-assigne">-</span>
          ),
      },
      {
        key: 'chauffeur',
        label: 'Chauffeur et véhicule',
        rendu: (m) => {
          const chauffeur = nomChauffeur(m)
          return chauffeur ? (
            <Cellule principal={chauffeur} secondaire={m.voiture} />
          ) : (
            <span className="hist-non-assigne">Non assigné</span>
          )
        },
      },
      { key: 'partenaire', label: 'Partenaire', rendu: (m) => <Cellule principal={m.partenaire} /> },
      {
        key: 'prix',
        label: 'Prix TTC',
        className: 'hist-num',
        rendu: (m) => (
          <span className="hist-prix">{m.prix_vente_ttc != null ? `${Number(m.prix_vente_ttc).toFixed(2)} €` : '-'}</span>
        ),
      },
      { key: 'dossier', label: 'Dossier', rendu: (m) => <span className="hist-dossier">{m.dossier}</span> },
    ],
    [],
  )
  const { visibles, setVisibles, reinitialiser } = useColonnesVisibles('epilobeai_colonnes_historique', COLONNES)
  const colonnesAffichees = COLONNES.filter((c) => visibles.includes(c.key))

  // Filtre par période (Du / Au) : bascule le tableau en mode « serveur » paginé sur toute la base.
  const [periodeDu, setPeriodeDu] = useState('')
  const [periodeAu, setPeriodeAu] = useState('')

  const modeRecherche = recherche.trim() !== ''
  const periodeActive = periodeDu !== '' || periodeAu !== ''
  const modeServeur = modeRecherche || periodeActive
  const dateMin = stats?.dateMin ?? ''
  const dateMax = stats?.dateMax ?? ''

  function rafraichirStats() {
    api
      .getMissionsStats()
      .then((statsData) => setStats(statsData))
      .catch((err) => setError(err.message))
  }

  useEffect(() => {
    rafraichirStats()
  }, [])

  useEffect(() => {
    setPage(1)
  }, [recherche, dateMax, pageSize, valeursFiltres, periodeDu, periodeAu])

  // Les options des filtres dépendent des courses affichées : on repart de zéro quand elles changent.
  useEffect(() => {
    setValeursFiltres(valeursVides(FILTRES))
  }, [recherche, dateMax, periodeDu, periodeAu])

  // Une recherche ou une période doit montrer ses résultats sans clic supplémentaire.
  useEffect(() => {
    if (modeServeur) setCoursesOuvertes(true)
  }, [modeServeur])

  useEffect(() => {
    if (modeServeur) {
      setLoading(true)
      api
        .getMissions({ search: recherche, dateDebut: periodeDu, dateFin: periodeAu, page, pageSize })
        .then((resultat) => {
          setMissions(resultat.items)
          setTotal(resultat.total)
        })
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false))
      return
    }

    if (!dateMax) {
      setLoading(false)
      return
    }
    setLoading(true)
    api
      .getMissionsDuJour(dateMax)
      .then((liste) => {
        setMissions(liste)
        setTotal(liste.length)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [recherche, modeServeur, periodeDu, periodeAu, dateMax, page, pageSize])

  const missionsEnrichies = useMemo(
    () => missions.map((m) => ({ ...m, chauffeur_nom: nomChauffeur(m) ?? '' })),
    [missions],
  )
  const filtres = useMemo(
    () =>
      FILTRES.map((f) => ({
        ...f,
        options: optionsDistinctes(missionsEnrichies, f.champ, { avecVide: f.avecVide }).map((o) =>
          o.value === VALEUR_VIDE ? { ...o, label: f.cle === 'chauffeur' ? 'Non assigné' : 'Aucun' } : o,
        ),
      })),
    [missionsEnrichies],
  )
  const affichees = useMemo(
    () => appliquerFiltres(missionsEnrichies, FILTRES, valeursFiltres),
    [missionsEnrichies, valeursFiltres],
  )
  const nbFiltresActifs = FILTRES.filter((f) => valeursFiltres[f.cle]).length + (periodeActive ? 1 : 0)
  // La recherche et la période sont paginées côté serveur (les autres filtres s'appliquent alors à la
  // page chargée) ; la vue "jour" reçoit toute la journée d'un coup, la filtre puis la découpe ici.
  const totalAffiche = modeServeur ? total : affichees.length
  const totalPages = Math.max(1, Math.ceil(totalAffiche / pageSize))
  const lignes = modeServeur ? affichees : affichees.slice((page - 1) * pageSize, page * pageSize)

  return (
    <div className="hist-page">
      <header className="hist-header">
        <div>
          <h1 className="hist-title">Historique de planification</h1>
        </div>
        <div className="hist-header-actions">
          {stats?.dateMin && stats?.dateMax && (
            <div className="hist-period">
              <span className="hist-period-label">Période couverte</span>
              <span className="hist-period-value">
                {formatDate(stats.dateMin)} → {formatDate(stats.dateMax)}
              </span>
            </div>
          )}
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      <ResumeJourneeIa dateMin={dateMin} dateMax={dateMax} />

      <section className="hist-card">
        <button
          type="button"
          className={`hist-card-header hist-card-toggle${coursesOuvertes ? ' ouvert' : ''}`}
          aria-expanded={coursesOuvertes}
          aria-controls="hist-courses-corps"
          onClick={() => setCoursesOuvertes((ouvert) => !ouvert)}
        >
          <span className="hist-card-titre">
            <IconChevronLeft className="hist-chevron" width={18} height={18} aria-hidden="true" />
            <h2>
              {modeRecherche ? 'Résultats de recherche' : periodeActive ? 'Courses de la période' : 'Courses du jour'}
            </h2>
          </span>
          <span className="hist-card-meta">
            {formatNombre(total)} résultat(s)
            {!coursesOuvertes && <span className="hist-card-aide">Afficher</span>}
          </span>
        </button>
        {coursesOuvertes && (
        <div className="hist-card-body" id="hist-courses-corps">
          <FilterBar
            filtres={filtres}
            valeurs={valeursFiltres}
            onChange={(cle, valeur) => setValeursFiltres((v) => ({ ...v, [cle]: valeur }))}
            nbActifs={nbFiltresActifs}
            nbResultats={formatNombre(modeServeur ? total : affichees.length)}
            onReset={() => {
              setValeursFiltres(valeursVides(FILTRES))
              setPeriodeDu('')
              setPeriodeAu('')
            }}
            extra={
              <>
                <div className="filtre">
                  <span className="filtre-label">Période</span>
                  <div className="filtre-periode-champs">
                    <input
                      type="date"
                      aria-label="Courses à partir du"
                      className={periodeDu ? 'actif' : undefined}
                      value={periodeDu}
                      min={dateMin || undefined}
                      max={periodeAu || dateMax || undefined}
                      onChange={(e) => setPeriodeDu(e.target.value)}
                    />
                    <span>→</span>
                    <input
                      type="date"
                      aria-label="Courses jusqu'au"
                      className={periodeAu ? 'actif' : undefined}
                      value={periodeAu}
                      min={periodeDu || dateMin || undefined}
                      max={dateMax || undefined}
                      onChange={(e) => setPeriodeAu(e.target.value)}
                    />
                  </div>
                </div>
                {modeServeur && (
                  <span className="hist-filtres-note">Statut, chauffeur, client et partenaire : page affichée</span>
                )}
              </>
            }
            actions={<ColumnPicker colonnes={COLONNES} visibles={visibles} onChange={setVisibles} onReset={reinitialiser} />}
          />
          {loading ? (
            <Loader />
          ) : missions.length === 0 ? (
            <div className="alert alert-info">
              {modeRecherche
                ? 'Aucune mission trouvée pour cette recherche.'
                : periodeActive
                  ? 'Aucune mission sur cette période.'
                  : 'Aucune course ce jour-là.'}
            </div>
          ) : affichees.length === 0 ? (
            <div className="alert alert-info">Aucune course ne correspond à ces filtres.</div>
          ) : (
            <>
              <ScrollableTable>
                <table className="hist-table">
                  <thead>
                    <tr>
                      {colonnesAffichees.map((c) => (
                        <th key={c.key} className={c.className}>
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((m) => (
                      <tr key={m.id_mission} data-groupe={groupeDeStatut(m.statut)}>
                        {colonnesAffichees.map((c) => (
                          <td key={c.key} className={c.className}>
                            {c.rendu(m)}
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
                total={totalAffiche}
              />
            </>
          )}
        </div>
        )}
      </section>

      {trajetOuvert &&
        createPortal(
          <div
            className="detail-overlay"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setTrajetOuvert(null)}
          >
            <div className="detail-popup detail-popup-compact">
              <div className="detail-entete">
                <div>
                  <span className="detail-dossier">Trajet</span>
                  <span className="detail-dossier-secondaire">Dossier {trajetOuvert.dossier}</span>
                </div>
                <button type="button" className="detail-fermer" onClick={() => setTrajetOuvert(null)} aria-label="Fermer">
                  <IconX width={16} height={16} />
                </button>
              </div>
              <div className="detail-corps">
                <div className="detail-trajet">
                  <div className="detail-point">
                    <span className="detail-point-rond" aria-hidden="true" />
                    <div>
                      <div className="detail-point-label">Départ</div>
                      <div className="detail-valeur">{trajetOuvert.prise_en_charge || 'Adresse non renseignée'}</div>
                    </div>
                  </div>
                  <span className="detail-point-ligne" aria-hidden="true" />
                  <div className="detail-point">
                    <IconMapPin width={15} height={15} className="detail-point-pin" aria-hidden="true" />
                    <div>
                      <div className="detail-point-label">Arrivée</div>
                      <div className="detail-valeur">{trajetOuvert.destination || 'Adresse non renseignée'}</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

export default HistoriquePlanificationPage
