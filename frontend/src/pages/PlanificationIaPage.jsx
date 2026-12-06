import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { usePageSearch } from '../context/SearchContext'
import Loader from '../components/Loader'
import Pagination from '../components/Pagination'
import TraceChauffeursPopup from '../components/TraceChauffeursPopup'
import ReservationDetailPopup from '../components/ReservationDetailPopup'
import AjouterReservationPopup from '../components/AjouterReservationPopup'
import {
  IconCheck,
  IconEdit,
  IconFile,
  IconMail,
  IconPlus,
  IconRoute,
  IconSparkles,
  IconTrash,
  IconUpload,
  IconWheelchair,
} from '../components/Icons'
import { estFichierCsv, formaterTaille, TAILLE_MAX_CSV } from '../utils/importCsv'
import { formatNombre } from '../utils/statistiques'
import { badgeDuStatut, groupeDeStatut, infosGroupe } from '../utils/missionStatut'
import ChargementIa from '../components/ChargementIa'
import './PlanificationIaPage.css'

// "Type de service" Wayplan — purement informatif, aucun impact sur l'affectation IA.
const TYPES_SERVICE = {
  S: { texte: 'Service', couleur: '#10b981' },
  T: { texte: 'Transfert', couleur: '#3b82f6' },
  M: { texte: 'Mise à disposition', couleur: '#a78bfa' },
  V: { texte: 'Transport', couleur: '#ec4899' },
}

const LIBELLES_STATUT = {
  Importee: { texte: 'À traiter', badge: 'badge-secondary', couleur: 'var(--secondary)' },
  Proposee: { texte: 'Proposée par l’IA', badge: 'badge-info', couleur: 'var(--info)' },
  NouveauClient: { texte: 'Nouveau client', badge: 'badge-warning', couleur: 'var(--warning)' },
  Validee: { texte: 'Validée', badge: 'badge-success', couleur: 'var(--success)' },
  // Annulée côté Wayplan : visible pour la traçabilité, mais jamais envoyée à l'IA (voir
  // ReservationImportService — ne part jamais avec le statut "Importee").
  'Annulé': { texte: 'Annulé', badge: 'badge-danger', couleur: 'var(--danger)' },
}

// Un statut Wayplan "déjà réglé" (ex: "Chauffeur OK", "Mission terminée"...) arrive tel quel
// depuis ReservationImportService — jamais "Importee" pour ces lignes-là, donc jamais proposé à
// l'IA. Retombe sur le même regroupement par catégorie que l'Historique (voir missionStatut.js)
// plutôt que d'afficher "À traiter", ce qui serait faux pour une ligne déjà close chez Wayplan.
function infosStatut(statut) {
  if (LIBELLES_STATUT[statut]) return LIBELLES_STATUT[statut]
  return { texte: statut, badge: badgeDuStatut(statut), couleur: infosGroupe(groupeDeStatut(statut)).couleur }
}

// Les 4 étapes du circuit de cette page, dans l'ordre où un planificateur les suit réellement —
// affichées dans le popup "Étapes" pour quelqu'un qui découvre la page.
const ETAPES = [
  {
    titre: 'Importer les réservations',
    description: 'Glisse le fichier CSV des réservations clients.',
    couleur: 'var(--info)',
    icone: IconUpload,
  },
  {
    titre: "Affecter avec l'IA",
    description: 'Un clic : l\'IA propose un chauffeur pour chaque réservation.',
    couleur: 'var(--primary)',
    icone: IconSparkles,
  },
  {
    titre: 'Modifier si besoin',
    description: 'Change le chauffeur proposé dans le menu déroulant.',
    couleur: 'var(--warning)',
    icone: IconEdit,
    facultatif: true,
  },
  {
    titre: 'Valider',
    description: 'Confirme pour planifier la course.',
    couleur: 'var(--success)',
    icone: IconCheck,
  },
]

// `r.statut` (valeur stockée en base) est en PascalCase ("Importee"), mais le JSON de
// /api/Reservations/stats sérialise ses propriétés en camelCase ("importee") : deux
// casses différentes pour le même concept, selon qu'on lit une valeur ou une clé d'objet.
const CLES_STATS = {
  Importee: 'importee',
  Proposee: 'proposee',
  NouveauClient: 'nouveauClient',
  Validee: 'validee',
  'Annulé': 'annulee',
}

function formatDate(iso) {
  if (!iso) return '-'
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')
}

function formatHeure(heure) {
  if (!heure) return '-'
  return heure.slice(0, 5)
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

function decalerJour(iso, nombreDeJours) {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + nombreDeJours)
  const annee = d.getFullYear()
  const mois = String(d.getMonth() + 1).padStart(2, '0')
  const jour = String(d.getDate()).padStart(2, '0')
  return `${annee}-${mois}-${jour}`
}

function nomDossier(d) {
  return `${d.prenom ?? ''} ${d.nom ?? ''}`.trim()
}

// Encode id + nom dans la valeur du <select> pour retrouver les deux au changement,
// sans dépendre d'une correspondance texte fragile.
function valeurOption(id, nom) {
  return `${id ?? ''}|${nom ?? ''}`
}

function decoderValeur(valeur) {
  const [id, ...reste] = valeur.split('|')
  return { idDossierFinal: id ? Number(id) : null, chauffeurFinal: reste.join('|') || null }
}

// Les ~240 chauffeurs ne sont montés en <option> que pour la ligne en cours d'édition :
// avec 50 lignes par page, un <select> toujours complet par ligne aurait mis ~12 000
// <option> dans le DOM rien que pour cette page, ce qui alourdit nettement le rendu.
function SelectChauffeur({ reservation, chauffeurs, onChange, disabled }) {
  const [enEdition, setEnEdition] = useState(false)

  if (!enEdition) {
    return (
      <button
        type="button"
        className="ia-chauffeur-affiche"
        disabled={disabled}
        onClick={() => setEnEdition(true)}
      >
        {reservation.chauffeurFinal || '— Choisir un chauffeur —'}
      </button>
    )
  }

  const valeurActuelle = valeurOption(reservation.idDossierFinal, reservation.chauffeurFinal)
  const optionIntrouvable =
    reservation.chauffeurFinal &&
    !chauffeurs.some((d) => d.id_dossier === reservation.idDossierFinal && nomDossier(d) === reservation.chauffeurFinal)

  return (
    <select
      className="ia-select"
      value={valeurActuelle}
      disabled={disabled}
      onBlur={() => setEnEdition(false)}
      onChange={(e) => {
        onChange(decoderValeur(e.target.value))
        setEnEdition(false)
      }}
    >
      <option value={valeurOption(null, null)}>— Choisir un chauffeur —</option>
      {optionIntrouvable && (
        <option value={valeurActuelle} disabled>
          {reservation.chauffeurFinal} (proposé, pas dans la liste)
        </option>
      )}
      {chauffeurs.map((d) => (
        <option key={d.id_dossier} value={valeurOption(d.id_dossier, nomDossier(d))}>
          {nomDossier(d)}
        </option>
      ))}
    </select>
  )
}

function PlanificationIaPage() {
  const recherche = usePageSearch('Rechercher un dossier, un client...')
  const [reservations, setReservations] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [jour, setJour] = useState('')
  const [stats, setStats] = useState({
    importee: 0,
    proposee: 0,
    nouveauClient: 0,
    validee: 0,
    annulee: 0,
    dateMin: null,
    dateMax: null,
  })
  const [chauffeurs, setChauffeurs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [enImport, setEnImport] = useState(false)
  const [fichierChoisi, setFichierChoisi] = useState(null)
  const [resultatImport, setResultatImport] = useState(null)
  const [enTraitementIa, setEnTraitementIa] = useState(false)
  const [idsEnCours, setIdsEnCours] = useState(() => new Set())
  const [notifieId, setNotifieId] = useState(null)
  const [gainInfo, setGainInfo] = useState(null)
  const [gainOuvert, setGainOuvert] = useState(false)
  const [etapesOuvertes, setEtapesOuvertes] = useState(false)
  const [traceOuverte, setTraceOuverte] = useState(false)
  const [enValidationJour, setEnValidationJour] = useState(false)
  const [resultatValidationJour, setResultatValidationJour] = useState(null)
  const [detailReservation, setDetailReservation] = useState(null)
  const [ajoutOuvert, setAjoutOuvert] = useState(false)
  const champFichier = useRef(null)

  useEffect(() => {
    if (!gainOuvert && !etapesOuvertes) return
    const surEchap = (e) => {
      if (e.key !== 'Escape') return
      setGainOuvert(false)
      setEtapesOuvertes(false)
    }
    window.addEventListener('keydown', surEchap)
    return () => window.removeEventListener('keydown', surEchap)
  }, [gainOuvert, etapesOuvertes])

  const modeRecherche = recherche.trim() !== ''
  const dateMin = stats.dateMin ?? ''
  const dateMax = stats.dateMax ?? ''

  async function chargerStatsEtChauffeurs() {
    try {
      const [statsData, chauffeursData] = await Promise.all([api.getReservationsStats(), api.getChauffeurDossiers()])
      setStats(statsData)
      setJour((jourCourant) => jourCourant || statsData.dateMax || '')
      setChauffeurs(chauffeursData)
    } catch (err) {
      setError(err.message)
    }
  }

  async function chargerPage() {
    if (!modeRecherche && !jour) {
      setLoading(false)
      return
    }
    setLoading(true)
    try {
      const resultat = modeRecherche
        ? await api.getReservations({ search: recherche, page, pageSize })
        : await api.getReservations({ dateDebut: jour, dateFin: jour, page, pageSize })
      setReservations(resultat.items)
      setTotal(resultat.total)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function chargerTout() {
    await Promise.all([chargerPage(), chargerStatsEtChauffeurs()])
  }

  useEffect(() => {
    // chargerStatsEtChauffeurs() gere deja sa propre erreur (try/catch interne) ; un effet ne
    // peut pas etre async, ignore volontairement la promesse plutot que de la laisser flotter.
    void chargerStatsEtChauffeurs()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    setPage(1)
  }, [recherche, jour, pageSize])

  useEffect(() => {
    void chargerPage()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, jour, recherche])

  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const jourPrecedentDesactive = modeRecherche || !jour || !dateMin || jour <= dateMin
  const jourSuivantDesactive = modeRecherche || !jour || !dateMax || jour >= dateMax

  async function onFichierChoisi(fichier) {
    if (!fichier) return
    setFichierChoisi(fichier)
    if (!estFichierCsv(fichier.name)) {
      setResultatImport({ erreur: 'Seuls les fichiers .csv sont acceptés.' })
      return
    }
    if (fichier.size > TAILLE_MAX_CSV) {
      setResultatImport({ erreur: 'Fichier trop volumineux (150 Mo max).' })
      return
    }

    setEnImport(true)
    setResultatImport(null)
    try {
      const resultat = await api.importerReservationsCsv(fichier)
      setResultatImport(resultat)
      setPage(1)
      setJour('') // un nouvel import peut couvrir d'autres dates : on reprend le dernier jour du nouveau lot
      await chargerTout()
    } catch (err) {
      setResultatImport({ erreur: err.message })
    } finally {
      setEnImport(false)
    }
  }

  async function onAffecterIa() {
    setEnTraitementIa(true)
    try {
      const resultat = await api.affecterReservationsAvecIa()
      setGainInfo(resultat)
      setPage(1)
      await chargerTout()
    } catch (err) {
      setError(err.message)
    } finally {
      setEnTraitementIa(false)
    }
  }

  async function onValiderJour() {
    if (!jour) return
    setEnValidationJour(true)
    setResultatValidationJour(null)
    try {
      const resultat = await api.validerReservationsDuJour(jour)
      setResultatValidationJour(resultat)
      setPage(1)
      await chargerTout()
    } catch (err) {
      setError(err.message)
    } finally {
      setEnValidationJour(false)
    }
  }

  async function sauvegarder(reservation, { chauffeurFinal, idDossierFinal, valider }) {
    setIdsEnCours((courants) => new Set(courants).add(reservation.idReservation))
    try {
      const miseAJour = await api.updateReservation(reservation.idReservation, {
        chauffeurFinal,
        idDossierFinal,
        valider,
      })
      setReservations((courants) =>
        courants.map((r) => (r.idReservation === reservation.idReservation ? miseAJour : r)),
      )
      if (valider) {
        api.getReservationsStats().then(setStats).catch(() => {})
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setIdsEnCours((courants) => {
        const suite = new Set(courants)
        suite.delete(reservation.idReservation)
        return suite
      })
    }
  }

  async function onSupprimer(reservation) {
    if (!confirm('Supprimer cette réservation ?')) return
    setIdsEnCours((courants) => new Set(courants).add(reservation.idReservation))
    try {
      await api.supprimerReservation(reservation.idReservation)
      setReservations((courants) => courants.filter((r) => r.idReservation !== reservation.idReservation))
      setTotal((t) => t - 1)
      api.getReservationsStats().then(setStats).catch(() => {})
    } catch (err) {
      setError(err.message)
      setIdsEnCours((courants) => {
        const suite = new Set(courants)
        suite.delete(reservation.idReservation)
        return suite
      })
    }
  }

  // Bref retour visuel (coche) après un envoi réussi — l'action n'a sinon aucun effet visible
  // dans le tableau (contrairement à Valider/Supprimer), l'utilisateur doit savoir que ça a marché.
  async function envoyerNotification(reservation, cle, appelApi) {
    setIdsEnCours((courants) => new Set(courants).add(reservation.idReservation))
    try {
      await appelApi(reservation.idReservation)
      setNotifieId(`${reservation.idReservation}-${cle}`)
      setTimeout(() => setNotifieId(null), 2000)
    } catch (err) {
      setError(err.message)
    } finally {
      setIdsEnCours((courants) => {
        const suite = new Set(courants)
        suite.delete(reservation.idReservation)
        return suite
      })
    }
  }

  const onNotifierChauffeur = (reservation) => envoyerNotification(reservation, 'chauffeur', api.notifierChauffeur)
  const onNotifierClient = (reservation) => envoyerNotification(reservation, 'client', api.notifierClient)

  async function onReservationCreee(creee) {
    setAjoutOuvert(false)
    setPage(1)
    if (!modeRecherche) setJour(creee.dateCourse)
    await chargerTout()
  }

  const aTraiter = stats.importee > 0

  return (
    <div className="ia-page">
      <header className="ia-header">
        <div>
          <h1 className="ia-title">Planification</h1>
          <p className="ia-subtitle">
            Importe les réservations clients, puis laisse l'IA proposer un chauffeur à partir de l'historique.
            Tout reste modifiable avant validation.
          </p>
        </div>
        <button type="button" className="ia-etapes-bouton" onClick={() => setEtapesOuvertes(true)}>
          <IconRoute width={16} height={16} aria-hidden="true" />
          Étapes
        </button>
      </header>

      <section className="ia-card">
        <div className="ia-card-header">
          <h2>1. Importer les réservations</h2>
        </div>
        <div className="ia-card-body">
          <div
            className="ia-dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={async (e) => {
              e.preventDefault()
              if (!enImport) await onFichierChoisi(e.dataTransfer.files?.[0])
            }}
          >
            <IconUpload width={26} height={26} aria-hidden="true" />
            <div className="ia-dropzone-texte">
              <strong>Glisse le CSV de réservations ici</strong>
              <span>ou</span>
            </div>
            <button type="button" className="btn btn-primary" disabled={enImport} onClick={() => champFichier.current?.click()}>
              {enImport ? 'Import en cours…' : 'Parcourir…'}
            </button>
            <input
              ref={champFichier}
              type="file"
              accept=".csv,text/csv"
              hidden
              onChange={async (e) => {
                await onFichierChoisi(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>

          {fichierChoisi && (
            <div className="ia-fichier-choisi">
              <IconFile width={15} height={15} aria-hidden="true" />
              <span className="ia-fichier-nom">{fichierChoisi.name}</span>
              <span className="ia-fichier-taille">{formaterTaille(fichierChoisi.size)}</span>
              {enImport && <span className="spinner" aria-hidden="true" />}
            </div>
          )}

          {resultatImport?.erreur && <div className="alert alert-danger">{resultatImport.erreur}</div>}
          {resultatImport && !resultatImport.erreur && (
            <div className="alert alert-success">
              <IconFile width={14} height={14} aria-hidden="true" /> {formatNombre(resultatImport.ajoutees)} réservation(s)
              ajoutée(s) à planifier
              {resultatImport.archiveesHistorique > 0 &&
                `, ${formatNombre(resultatImport.archiveesHistorique)} déjà passée(s) et classée(s) automatiquement dans l'historique`}
              {resultatImport.dejaDansHistorique > 0 &&
                `, ${formatNombre(resultatImport.dejaDansHistorique)} déjà dans l'historique (ignorée(s))`}
              {resultatImport.ignorees > 0 && `, ${formatNombre(resultatImport.ignorees)} ligne(s) ignorée(s)`}.
            </div>
          )}
        </div>
      </section>

      <section className="ia-card">
        <div className="ia-card-header">
          <h2>2. Affecter un chauffeur</h2>
          <div className="ia-card-header-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setAjoutOuvert(true)}>
              <IconPlus width={16} height={16} aria-hidden="true" />
              Ajouter une réservation
            </button>
            <button type="button" className="btn btn-primary ia-bouton-ia" disabled={!aTraiter || enTraitementIa} onClick={onAffecterIa}>
              <IconSparkles width={16} height={16} aria-hidden="true" />
              {enTraitementIa ? 'Analyse en cours…' : `Affecter chauffeur avec IA${aTraiter ? ` (${stats.importee})` : ''}`}
            </button>
            {jour && (
              <button
                type="button"
                className="btn btn-secondary ia-bouton-trace"
                onClick={() => setTraceOuverte(true)}
                title="Voir l'itinéraire de chaque chauffeur ce jour-là"
              >
                <IconRoute width={16} height={16} aria-hidden="true" />
                Voir le tracé
              </button>
            )}
            {gainInfo && (
              <button
                type="button"
                className="ia-info-bouton"
                onClick={() => setGainOuvert(true)}
                aria-label="Gain apporté par l'optimisation IA"
                title="Gain apporté par l'IA"
              >
                i
              </button>
            )}
          </div>
        </div>
        <div className="ia-card-body">
          {enTraitementIa && <ChargementIa />}
          <div className="ia-jour">
            <div className="ia-jour-navigation">
              <button
                type="button"
                className="ia-jour-bouton"
                onClick={() => setJour(decalerJour(jour, -1))}
                disabled={jourPrecedentDesactive}
                aria-label="Jour précédent"
              >
                ‹ Jour précédent
              </button>
              <input
                type="date"
                value={jour}
                min={dateMin || undefined}
                max={dateMax || undefined}
                disabled={modeRecherche}
                onChange={(e) => e.target.value && setJour(e.target.value)}
                aria-label="Choisir un jour"
              />
              <button
                type="button"
                className="ia-jour-bouton"
                onClick={() => setJour(decalerJour(jour, 1))}
                disabled={jourSuivantDesactive}
                aria-label="Jour suivant"
              >
                Jour suivant ›
              </button>
              {!modeRecherche && dateMax && jour !== dateMax && (
                <button type="button" className="ia-jour-lien" onClick={() => setJour(dateMax)}>
                  Dernier jour de données
                </button>
              )}
            </div>
            <div className="ia-jour-resume">
              {modeRecherche ? (
                <span>
                  Recherche « {recherche} »
                  <span className="ia-jour-note"> · efface la recherche pour revenir à la vue par jour</span>
                </span>
              ) : (
                <>
                  <span className="ia-jour-date">{formatJourLong(jour)}</span>
                  <span className="ia-jour-compte">{formatNombre(total)} réservation(s)</span>
                </>
              )}
            </div>
          </div>

          <div className="ia-kpis">
            {Object.entries(LIBELLES_STATUT).map(([cle, info]) => (
              <div key={cle} className="ia-kpi" style={{ '--kpi-couleur': info.couleur }}>
                <div className="ia-kpi-label">{info.texte}</div>
                <div className="ia-kpi-valeur">{formatNombre(stats[CLES_STATS[cle]])}</div>
              </div>
            ))}
          </div>

          {error && <div className="alert alert-danger">{error}</div>}

          {loading ? (
            <Loader />
          ) : reservations.length === 0 ? (
            <div className="alert alert-info">
              {modeRecherche
                ? 'Aucune réservation trouvée pour cette recherche.'
                : total === 0 && !jour
                  ? 'Aucune réservation importée pour le moment.'
                  : 'Aucune réservation ce jour-là.'}
            </div>
          ) : (
            <div className="ia-table-scroll">
              <table className="ia-table">
                <thead>
                  <tr>
                    <th>Dossier</th>
                    <th>Type</th>
                    <th>Statut</th>
                    <th>Date</th>
                    <th>Client et passager</th>
                    <th>Trajet</th>
                    <th>Proposition IA</th>
                    <th>Chauffeur affecté</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {reservations.map((r) => {
                    const info = infosStatut(r.statut)
                    const enCours = idsEnCours.has(r.idReservation)
                    return (
                      <tr key={r.idReservation} data-statut={r.statut}>
                        <td>
                          <span className="ia-dossier">{r.dossier}</span>
                        </td>
                        <td>
                          {r.typeService && TYPES_SERVICE[r.typeService] && (
                            <span
                              className="ia-type-service"
                              style={{ background: TYPES_SERVICE[r.typeService].couleur }}
                              title={TYPES_SERVICE[r.typeService].texte}
                            >
                              {r.typeService}
                            </span>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${info.badge}`}>{info.texte}</span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ia-cellule-cliquable"
                            onClick={() => setDetailReservation({ reservation: r, section: 'date' })}
                            title="Voir la date et l'heure en détail"
                          >
                            <div className="ia-cellule-principal">{formatDate(r.dateCourse)}</div>
                            <div className="ia-cellule-secondaire">{formatHeure(r.heureDebut)}</div>
                          </button>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="ia-cellule-cliquable"
                            onClick={() => setDetailReservation({ reservation: r, section: 'client' })}
                            title="Voir le client en détail"
                          >
                            <div className="ia-cellule-principal">
                              {r.nomClient}
                              {r.typeVehicule?.toLowerCase() === 'rampe' && (
                                <IconWheelchair
                                  width={14}
                                  height={14}
                                  className="ia-icone-handicape"
                                  aria-label="Passager à mobilité réduite (véhicule avec rampe)"
                                />
                              )}
                            </div>
                            <div className="ia-cellule-secondaire">{r.passagers}</div>
                          </button>
                        </td>
                        <td className="ia-trajet">
                          <button
                            type="button"
                            className="ia-cellule-cliquable"
                            onClick={() => setDetailReservation({ reservation: r, section: 'trajet' })}
                            title="Voir le trajet en détail"
                          >
                            {r.priseEnCharge ?? '-'} → {r.destination ?? '-'}
                            {r.typeVehicule && <div className="ia-type-vehicule">Véhicule : {r.typeVehicule}</div>}
                          </button>
                        </td>
                        <td>
                          {r.chauffeurPropose ? (
                            <button
                              type="button"
                              className="ia-cellule-cliquable"
                              onClick={() => setDetailReservation({ reservation: r, section: 'proposition' })}
                              title="Voir la proposition de l'IA en détail"
                            >
                              <div className="ia-cellule-principal">{r.chauffeurPropose}</div>
                              <div className="ia-cellule-secondaire">{r.raisonIa}</div>
                              {r.favorisHistorique && (
                                <div className="ia-favoris">Favoris : {r.favorisHistorique}</div>
                              )}
                              {r.distanceKmPrecedente != null && (
                                <div className="ia-favoris">
                                  ≈ {r.distanceKmPrecedente.toFixed(1)} km de la course précédente de ce chauffeur
                                </div>
                              )}
                            </button>
                          ) : r.statut === 'Importee' ? (
                            <button
                              type="button"
                              className="ia-cellule-cliquable"
                              onClick={() => setDetailReservation({ reservation: r, section: 'proposition' })}
                            >
                              <span className="ia-cellule-secondaire">Pas encore traité</span>
                            </button>
                          ) : r.statut === 'Annulé' ? (
                            <button
                              type="button"
                              className="ia-cellule-cliquable"
                              onClick={() => setDetailReservation({ reservation: r, section: 'proposition' })}
                            >
                              <span className="ia-cellule-secondaire">Annulée — pas de chauffeur nécessaire</span>
                            </button>
                          ) : !LIBELLES_STATUT[r.statut] ? (
                            <button
                              type="button"
                              className="ia-cellule-cliquable"
                              onClick={() => setDetailReservation({ reservation: r, section: 'proposition' })}
                            >
                              <span className="ia-cellule-secondaire">Déjà réglé côté Wayplan — pas de chauffeur nécessaire</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="ia-cellule-cliquable"
                              onClick={() => setDetailReservation({ reservation: r, section: 'proposition' })}
                            >
                              <span className="ia-pas-historique">{r.raisonIa || 'Aucun historique pour ce client'}</span>
                            </button>
                          )}
                        </td>
                        <td>
                          <SelectChauffeur
                            reservation={r}
                            chauffeurs={chauffeurs}
                            disabled={enCours}
                            onChange={({ chauffeurFinal, idDossierFinal }) =>
                              sauvegarder(r, { chauffeurFinal, idDossierFinal, valider: false })
                            }
                          />
                        </td>
                        <td>
                          <div className="ia-actions-groupe">
                            {r.statut === 'Validee' ? (
                              <>
                                <span className="ia-valide">
                                  <IconCheck width={14} height={14} aria-hidden="true" /> Validée
                                </span>
                                <button
                                  type="button"
                                  className="ia-action-btn"
                                  disabled={enCours}
                                  aria-label="Modifier cette affectation"
                                  onClick={() =>
                                    sauvegarder(r, {
                                      chauffeurFinal: r.chauffeurFinal,
                                      idDossierFinal: r.idDossierFinal,
                                      valider: false,
                                    })
                                  }
                                >
                                  <IconEdit width={14} height={14} />
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                className="btn btn-success ia-bouton-valider"
                                disabled={!r.chauffeurFinal || enCours}
                                onClick={() =>
                                  sauvegarder(r, {
                                    chauffeurFinal: r.chauffeurFinal,
                                    idDossierFinal: r.idDossierFinal,
                                    valider: true,
                                  })
                                }
                              >
                                Valider
                              </button>
                            )}
                            <button
                              type="button"
                              className="ia-action-btn ia-action-btn-chauffeur"
                              disabled={!r.chauffeurFinal || enCours}
                              title={
                                !r.chauffeurFinal
                                  ? 'Affecte un chauffeur avant de lui envoyer sa course par email'
                                  : 'Envoyer la course par email au chauffeur'
                              }
                              aria-label="Envoyer la course au chauffeur par email"
                              onClick={() => onNotifierChauffeur(r)}
                            >
                              {notifieId === `${r.idReservation}-chauffeur` ? (
                                <IconCheck width={14} height={14} />
                              ) : (
                                <IconMail width={14} height={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="ia-action-btn ia-action-btn-client"
                              disabled={!r.chauffeurFinal || !r.email || enCours}
                              title={
                                !r.chauffeurFinal
                                  ? 'Affecte un chauffeur avant de confirmer au client'
                                  : !r.email
                                    ? "Aucun email renseigné pour ce client"
                                    : 'Envoyer la confirmation par email au client'
                              }
                              aria-label="Envoyer la confirmation au client par email"
                              onClick={() => onNotifierClient(r)}
                            >
                              {notifieId === `${r.idReservation}-client` ? (
                                <IconCheck width={14} height={14} />
                              ) : (
                                <IconMail width={14} height={14} />
                              )}
                            </button>
                            <button
                              type="button"
                              className="ia-action-btn ia-action-btn-danger"
                              disabled={enCours}
                              aria-label="Supprimer cette réservation"
                              onClick={() => onSupprimer(r)}
                            >
                              <IconTrash width={14} height={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
            pageSize={pageSize}
            onPageSizeChange={setPageSize}
            total={total}
          />

          {!modeRecherche && jour && (
            <div className="ia-validation-jour">
              <button
                type="button"
                className="btn btn-success"
                disabled={enValidationJour}
                onClick={onValiderJour}
              >
                <IconCheck width={16} height={16} aria-hidden="true" />
                {enValidationJour ? 'Validation en cours…' : 'Valider toutes les réservations de ce jour'}
              </button>
              {resultatValidationJour && (
                <span className="ia-validation-jour-resultat">
                  {formatNombre(resultatValidationJour.validees)} validée(s)
                  {resultatValidationJour.sansChauffeur > 0 &&
                    `, ${formatNombre(resultatValidationJour.sansChauffeur)} sans chauffeur (non validée(s))`}
                  .
                </span>
              )}
            </div>
          )}
        </div>
      </section>

      {traceOuverte && jour && <TraceChauffeursPopup jour={jour} onFermer={() => setTraceOuverte(false)} />}

      {ajoutOuvert && (
        <AjouterReservationPopup
          jourParDefaut={jour}
          onFermer={() => setAjoutOuvert(false)}
          onCreee={onReservationCreee}
        />
      )}

      {detailReservation && (
        <ReservationDetailPopup
          reservation={detailReservation.reservation}
          section={detailReservation.section}
          onFermer={() => setDetailReservation(null)}
        />
      )}

      {gainOuvert &&
        gainInfo &&
        createPortal(
          <div
            className="ia-gain-overlay"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setGainOuvert(false)}
          >
            <div className="ia-gain-popup">
              <div className="ia-gain-entete">
                <h3>Gain apporté par l'IA</h3>
                <button type="button" className="ia-gain-fermer" onClick={() => setGainOuvert(false)} aria-label="Fermer">
                  ✕
                </button>
              </div>
              {gainInfo.kmTotalNaif === 0 ? (
                <>
                  <div className="ia-gain-hero ia-gain-hero-vide">
                    <div className="ia-gain-hero-valeur">—</div>
                    <div className="ia-gain-hero-label">pas assez de données pour mesurer un gain</div>
                  </div>
                  <p className="ia-gain-note">
                    Il n'y avait pas assez de courses à enchaîner pour un même chauffeur ce jour-là (trop peu de
                    réservations traitées, ou adresses pas encore localisées). Réessaie avec un lot plus fourni.
                  </p>
                </>
              ) : (
                <>
                  <div className="ia-gain-hero">
                    <div className="ia-gain-hero-valeur">
                      {gainInfo.gainPourcentage >= 0 ? `-${gainInfo.gainPourcentage}` : `+${-gainInfo.gainPourcentage}`} %
                    </div>
                    <div className="ia-gain-hero-label">
                      {gainInfo.gainPourcentage >= 0 ? 'de trajets à vide en moins' : 'de trajets à vide en plus'}
                    </div>
                  </div>
                  <p className="ia-gain-note">
                    Un chauffeur roule « à vide » (sans personne à bord) entre la fin d'une course et le début de
                    la suivante. Sans l'IA, un dispatcher affecte souvent chaque client à son chauffeur habituel
                    sans regarder l'ordre le plus logique de sa journée — ce qui veut dire plus de kilomètres
                    roulés pour rien. L'IA choisit aussi cet ordre, pour limiter ces trajets à vide.
                  </p>
                  <p className="ia-gain-note">
                    Résultat : {formatNombre(Math.round(gainInfo.kmTotalOptimise))} km à vide avec l'IA, contre{' '}
                    {formatNombre(Math.round(gainInfo.kmTotalNaif))} km sans elle.
                  </p>
                </>
              )}
            </div>
          </div>,
          document.body,
        )}

      {etapesOuvertes &&
        createPortal(
          <div
            className="ia-etapes-overlay"
            role="presentation"
            onMouseDown={(e) => e.target === e.currentTarget && setEtapesOuvertes(false)}
          >
            <div className="ia-etapes-popup">
              <div className="ia-etapes-entete">
                <h3>Les étapes de la planification</h3>
                <button
                  type="button"
                  className="ia-gain-fermer"
                  onClick={() => setEtapesOuvertes(false)}
                  aria-label="Fermer"
                >
                  ✕
                </button>
              </div>
              <div className="ia-etapes-liste">
                {ETAPES.map((etape, i) => {
                  const Icone = etape.icone
                  return (
                    <div className="ia-etape" key={etape.titre} style={{ '--etape-couleur': etape.couleur }}>
                      {i < ETAPES.length - 1 && <span className="ia-etape-ligne" aria-hidden="true" />}
                      <div className="ia-etape-puce">
                        <Icone width={18} height={18} aria-hidden="true" />
                      </div>
                      <div className="ia-etape-texte">
                        <h4>
                          {i + 1}. {etape.titre}
                          {etape.facultatif && <span className="ia-etape-facultatif">Facultatif</span>}
                        </h4>
                        <p>{etape.description}</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}

export default PlanificationIaPage
