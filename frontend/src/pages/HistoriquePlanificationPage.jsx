import { useEffect, useMemo, useState } from 'react'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import ScrollableTable from '../components/ScrollableTable'
import Pagination from '../components/Pagination'
import FilterBar from '../components/FilterBar'
import Loader from '../components/Loader'
import { IconChevronLeft } from '../components/Icons'
import { appliquerFiltres, optionsDistinctes, valeursVides, VALEUR_VIDE } from '../utils/filtres'
import { badgeDuStatut, groupeDeStatut, infosGroupe, ORDRE_CATEGORIES, regrouperParCategorie } from '../utils/missionStatut'
import './HistoriquePlanificationPage.css'

function formatDate(iso) {
  if (!iso) return '-'
  return new Date(iso).toLocaleDateString('fr-FR')
}

function formatJourLong(iso) {
  if (!iso) return ''
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function formatHeure(heure) {
  if (!heure) return '-'
  return heure.slice(0, 5)
}

function formatNombre(valeur) {
  return new Intl.NumberFormat('fr-FR').format(valeur ?? 0)
}

function formatPourcentage(part, total) {
  if (!total) return '0 %'
  return `${((part / total) * 100).toFixed(1).replace('.', ',')} %`
}

function decalerJour(iso, nombreDeJours) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + nombreDeJours)
  const annee = d.getFullYear()
  const mois = String(d.getMonth() + 1).padStart(2, '0')
  const jour = String(d.getDate()).padStart(2, '0')
  return `${annee}-${mois}-${jour}`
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
  const [jour, setJour] = useState('')
  const [missions, setMissions] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [coursesOuvertes, setCoursesOuvertes] = useState(false)
  const [valeursFiltres, setValeursFiltres] = useState(() => valeursVides(FILTRES))

  // Filtre par période (Du / Au) : bascule le tableau en mode « serveur » paginé sur toute la base.
  const [periodeDu, setPeriodeDu] = useState('')
  const [periodeAu, setPeriodeAu] = useState('')

  const modeRecherche = recherche.trim() !== ''
  const periodeActive = periodeDu !== '' || periodeAu !== ''
  const modeServeur = modeRecherche || periodeActive
  const dateMin = stats?.dateMin ?? ''
  const dateMax = stats?.dateMax ?? ''

  useEffect(() => {
    api
      .getMissionsStats()
      .then((statsData) => {
        setStats(statsData)
        setJour((jourCourant) => jourCourant || statsData.dateMax || '')
      })
      .catch((err) => setError(err.message))
  }, [])

  useEffect(() => {
    setPage(1)
  }, [recherche, jour, pageSize, valeursFiltres, periodeDu, periodeAu])

  // Les options des filtres dépendent des courses affichées : on repart de zéro quand elles changent.
  useEffect(() => {
    setValeursFiltres(valeursVides(FILTRES))
  }, [recherche, jour, periodeDu, periodeAu])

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

    if (!jour) {
      setLoading(false)
      return
    }
    setLoading(true)
    api
      .getMissionsDuJour(jour)
      .then((liste) => {
        setMissions(liste)
        setTotal(liste.length)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [recherche, modeServeur, periodeDu, periodeAu, jour, page, pageSize])

  const categories = stats ? regrouperParCategorie(stats.parStatut) : null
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
  const jourPrecedentDesactive = !jour || !dateMin || jour <= dateMin
  const jourSuivantDesactive = !jour || !dateMax || jour >= dateMax

  const segments = categories
    ? ORDRE_CATEGORIES.filter((cle) => categories[cle] > 0).map((cle) => ({
        cle,
        nombre: categories[cle],
        ...infosGroupe(cle),
      }))
    : []

  return (
    <div className="hist-page">
      <header className="hist-header">
        <div>
          <h1 className="hist-title">Historique de planification</h1>
          <p className="hist-subtitle">
            Demandes de courses importées depuis Wayplan
          </p>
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

      <section className="hist-jour">
        <div className="hist-jour-navigation">
          <button
            type="button"
            className="hist-jour-bouton"
            onClick={() => setJour(decalerJour(jour, -1))}
            disabled={jourPrecedentDesactive || modeServeur}
            aria-label="Jour précédent"
          >
            ‹ Jour précédent
          </button>
          <input
            id="jour"
            type="date"
            value={jour}
            min={dateMin}
            max={dateMax}
            disabled={modeServeur}
            onChange={(e) => e.target.value && setJour(e.target.value)}
            aria-label="Choisir un jour"
          />
          <button
            type="button"
            className="hist-jour-bouton"
            onClick={() => setJour(decalerJour(jour, 1))}
            disabled={jourSuivantDesactive || modeServeur}
            aria-label="Jour suivant"
          >
            Jour suivant ›
          </button>
          {!modeServeur && dateMax && jour !== dateMax && (
            <button type="button" className="hist-jour-lien" onClick={() => setJour(dateMax)}>
              Dernier jour de données
            </button>
          )}
        </div>
        <div className="hist-jour-resume">
          {modeServeur ? (
            <span>
              {modeRecherche ? `Recherche « ${recherche} »` : 'Filtre par période'}
              {periodeActive &&
                ` · ${periodeDu ? formatDate(periodeDu) : 'début'} → ${periodeAu ? formatDate(periodeAu) : 'fin'}`}
              <span className="hist-jour-note">
                {' '}
                · {modeRecherche ? 'efface la recherche' : 'réinitialise la période'}
                {modeRecherche && periodeActive ? ' et la période' : ''} pour revenir à la vue par jour
              </span>
            </span>
          ) : (
            <>
              <span className="hist-jour-date">{formatJourLong(jour)}</span>
              <span className="hist-jour-compte">{formatNombre(total)} course(s)</span>
            </>
          )}
        </div>
      </section>

      {error && <div className="alert alert-danger">{error}</div>}

      {stats && (
        <>
          <section className="hist-card">
            <div className="hist-card-header">
              <h2>Répartition des statuts</h2>
              <span className="hist-card-meta">{formatNombre(stats.total)} missions · toute la base</span>
            </div>
            <div className="hist-barre" role="img" aria-label="Répartition des missions par catégorie">
              {segments.map((s) => (
                <div
                  key={s.cle}
                  className="hist-barre-segment"
                  style={{ width: `${(s.nombre / stats.total) * 100}%`, background: s.couleur }}
                  title={`${s.label} : ${formatNombre(s.nombre)}`}
                />
              ))}
            </div>
            <div className="hist-legende">
              {segments.map((s) => (
                <div className="hist-legende-item" key={s.cle}>
                  <span className="hist-legende-pastille" style={{ background: s.couleur }} />
                  <span className="hist-legende-label">{s.label}</span>
                  <span className="hist-legende-valeur">
                    {formatNombre(s.nombre)} <small>{formatPourcentage(s.nombre, stats.total)}</small>
                  </span>
                </div>
              ))}
            </div>
            <details className="hist-details">
              <summary>Détail par statut brut</summary>
              <div className="hist-details-liste">
                {stats.parStatut.map((s) => (
                  <div className="hist-details-ligne" key={s.statut}>
                    <span className={`badge ${badgeDuStatut(s.statut)}`}>{s.statut}</span>
                    <span className="hist-details-nombre">{formatNombre(s.nombre)}</span>
                  </div>
                ))}
              </div>
            </details>
          </section>
        </>
      )}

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
            {!coursesOuvertes && <span className="hist-card-aide"> · cliquer pour afficher</span>}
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
                      <th>Statut</th>
                      <th>Date et horaire</th>
                      <th>Client et passager</th>
                      <th>Trajet</th>
                      <th>Chauffeur et véhicule</th>
                      <th>Partenaire</th>
                      <th className="hist-num">Prix TTC</th>
                      <th>Dossier</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((m) => {
                      const chauffeur = nomChauffeur(m)
                      return (
                        <tr key={m.id_mission} data-groupe={groupeDeStatut(m.statut)}>
                          <td>
                            <span className={`badge ${badgeDuStatut(m.statut)}`}>{m.statut}</span>
                          </td>
                          <td>
                            <Cellule
                              principal={formatDate(m.date_mission)}
                              secondaire={
                                m.heure_debut ? `${formatHeure(m.heure_debut)} → ${formatHeure(m.heure_fin)}` : null
                              }
                            />
                          </td>
                          <td>
                            <Cellule principal={m.nom_client} secondaire={m.passagers} titre={`${m.nom_client} — ${m.passagers}`} />
                          </td>
                          <td>
                            <div className="hist-trajet">
                              <Cellule principal={m.prise_en_charge} titre={m.prise_en_charge} />
                              <span className="hist-trajet-fleche" aria-hidden="true">→</span>
                              <Cellule principal={m.destination} titre={m.destination} />
                            </div>
                          </td>
                          <td>
                            {chauffeur ? (
                              <Cellule principal={chauffeur} secondaire={m.voiture} />
                            ) : (
                              <span className="hist-non-assigne">Non assigné</span>
                            )}
                          </td>
                          <td>
                            <Cellule principal={m.partenaire} />
                          </td>
                          <td className="hist-num">
                            <span className="hist-prix">
                              {m.prix_vente_ttc != null ? `${Number(m.prix_vente_ttc).toFixed(2)} €` : '-'}
                            </span>
                          </td>
                          <td>
                            <span className="hist-dossier">{m.dossier}</span>
                          </td>
                        </tr>
                      )
                    })}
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
    </div>
  )
}

export default HistoriquePlanificationPage
