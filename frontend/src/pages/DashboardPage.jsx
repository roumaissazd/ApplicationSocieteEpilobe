import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../api'
import {
  IconBuilding,
  IconCalendar,
  IconUsers,
  IconBarChart,
  IconCoins,
  IconHistory,
  IconRoute,
  IconCheck,
  IconX,
  IconSparkles,
  IconMail,
  IconMapPin,
  IconPhone,
} from '../components/Icons'
import Loader from '../components/Loader'
import { infosGroupe, regrouperParCategorie, statutsDuGroupe } from '../utils/missionStatut'
import { PARTENAIRES } from '../data/partenaires'
import './DashboardPage.css'

// Recharts est lourd : le panneau n'est téléchargé qu'à la première ouverture.
const StatistiquesMissions = lazy(() => import('../components/StatistiquesMissions'))
const PrevisionDemande = lazy(() => import('../components/PrevisionDemande'))
const HORIZON_PREVISION_JOURS = 14

function formatMontant(valeur) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(
    valeur ?? 0,
  )
}

function formatNombre(valeur) {
  return new Intl.NumberFormat('fr-FR').format(valeur ?? 0)
}

const NOMS_MOIS_COURTS = [
  'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.',
]

function libelleMoisCourt(periode) {
  return NOMS_MOIS_COURTS[Number(periode.slice(5, 7)) - 1]
}

function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function debutSemaine(d) {
  const lundi = new Date(d)
  lundi.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return lundi
}

// Les 6 derniers mois (mois en cours inclus), au format "AAAA-MM" : un mois sans aucune mission
// (ex. pas d'export Wayplan ni de réservation validée) s'affiche quand même, à 0, au lieu de disparaître.
function sixDerniersMois(aujourdHui) {
  return Array.from({ length: 6 }, (_, i) => {
    const d = new Date(aujourdHui.getFullYear(), aujourdHui.getMonth() - 5 + i, 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

function DashboardPage() {
  const [chauffeurs, setChauffeurs] = useState([])
  const [clients, setClients] = useState([])
  const [nbPlanifications, setNbPlanifications] = useState(0)
  const [stats, setStats] = useState(null)
  const [compteAujourdHui, setCompteAujourdHui] = useState(0)
  const [compteSemaine, setCompteSemaine] = useState(0)
  const [compteMois, setCompteMois] = useState(0)
  const [evolutionMensuelle, setEvolutionMensuelle] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Panneau de statistiques ouvert : null (fermé), 'general', 'ca' ou la clé d'une catégorie de statuts.
  const [statsCible, setStatsCible] = useState(null)
  const panneauStatsRef = useRef(null)

  useEffect(() => {
    const aujourdHui = new Date()
    const isoAujourdHui = isoDate(aujourdHui)
    const lundi = debutSemaine(aujourdHui)
    const isoDebutSemaine = isoDate(lundi)
    const isoFinSemaine = isoDate(new Date(lundi.getFullYear(), lundi.getMonth(), lundi.getDate() + 6))
    const isoDebutMois = isoDate(new Date(aujourdHui.getFullYear(), aujourdHui.getMonth(), 1))
    // Jusqu'à la fin de la semaine / du mois (et non à aujourd'hui) : les réservations validées dans
    // l'application pour les jours à venir rejoignent l'historique et doivent être comptées.
    const isoFinMois = isoDate(new Date(aujourdHui.getFullYear(), aujourdHui.getMonth() + 1, 0))
    const isoDebutHistorique = isoDate(new Date(aujourdHui.getFullYear(), aujourdHui.getMonth() - 5, 1))

    Promise.all([
      api.getChauffeurDossiers(),
      api.getClients(),
      api.getMissions({ pageSize: 1 }),
      api.getMissionsStats(),
      api.getMissions({ dateDebut: isoAujourdHui, dateFin: isoAujourdHui, pageSize: 1 }),
      api.getMissions({ dateDebut: isoDebutSemaine, dateFin: isoFinSemaine, pageSize: 1 }),
      api.getMissions({ dateDebut: isoDebutMois, dateFin: isoFinMois, pageSize: 1 }),
      api.getMissionsStatistiques({ dateDebut: isoDebutHistorique, dateFin: isoFinMois, granularite: 'mois' }),
    ])
      .then(
        ([
          chauffeursData,
          clientsData,
          missionsData,
          statsData,
          aujourdHuiData,
          semaineData,
          moisData,
          statistiquesData,
        ]) => {
          setChauffeurs(chauffeursData)
          setClients(clientsData)
          setNbPlanifications(missionsData.total)
          setStats(statsData)
          setCompteAujourdHui(aujourdHuiData.total)
          setCompteSemaine(semaineData.total)
          setCompteMois(moisData.total)
          const parMois = new Map(statistiquesData.evolution.map((pt) => [pt.periode.slice(0, 7), pt.missions]))
          setEvolutionMensuelle(
            sixDerniersMois(aujourdHui).map((mois) => ({ periode: mois, missions: parMois.get(mois) ?? 0 })),
          )
        },
      )
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  const maxEvolutionMensuelle = Math.max(1, ...evolutionMensuelle.map((p) => p.missions))

  const categories = stats ? regrouperParCategorie(stats.parStatut) : null

  // `cible` : panneau de statistiques ouvert par la carte ('general', 'ca', 'prevision' ou une catégorie de statuts).
  const kpis = categories
    ? [
        { cle: 'total', cible: 'general', label: 'Missions', valeur: formatNombre(stats.total), icone: IconBarChart, couleur: 'var(--primary)' },
        { cle: 'ca', cible: 'ca', label: "Chiffre d'affaires TTC", valeur: formatMontant(stats.caTtc), icone: IconCoins, couleur: 'var(--success)' },
        { cle: 'en_attente', cible: 'en_attente', label: 'En attente', valeur: formatNombre(categories.en_attente), icone: IconHistory, couleur: 'var(--warning)' },
        { cle: 'en_cours', cible: 'en_cours', label: 'En cours', valeur: formatNombre(categories.en_cours), icone: IconRoute, couleur: 'var(--info)' },
        { cle: 'terminee', cible: 'terminee', label: 'Terminées', valeur: formatNombre(categories.terminee), icone: IconCheck, couleur: 'var(--success)' },
        { cle: 'annulee', cible: 'annulee', label: 'Annulées', valeur: formatNombre(categories.annulee), icone: IconX, couleur: 'var(--danger)' },
        { cle: 'prevision', cible: 'prevision', label: 'Prévision demande', valeur: `${HORIZON_PREVISION_JOURS} jours`, icone: IconSparkles, couleur: 'var(--purple)' },
      ]
    : []

  const categorieStats = useMemo(() => {
    if (!statsCible || statsCible === 'general' || statsCible === 'ca' || statsCible === 'prevision') return null
    const infos = infosGroupe(statsCible)
    return { cle: statsCible, label: infos.label, couleur: infos.couleur, statuts: statutsDuGroupe(statsCible) }
  }, [statsCible])

  // Le panneau s'ouvre sous les cartes : on le ramène à l'écran à chaque changement de cible.
  useEffect(() => {
    if (statsCible) panneauStatsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [statsCible])

  if (loading) return <Loader label="Chargement du tableau de bord..." />
  if (error) return <div className="alert alert-danger">{error}</div>

  return (
    <>
      <div className="page-header">
        <div>
          <div className="page-title">Tableau de bord</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Nombre de missions</h3>
        </div>
        <div className="card-body">
          <div className="dash-missions-compteurs">
            <div className="dash-missions-compteur">
              <span className="dash-missions-compteur-label">Aujourd'hui</span>
              <span className="dash-missions-compteur-valeur">{formatNombre(compteAujourdHui)}</span>
            </div>
            <div className="dash-missions-compteur">
              <span className="dash-missions-compteur-label">Cette semaine</span>
              <span className="dash-missions-compteur-valeur">{formatNombre(compteSemaine)}</span>
            </div>
            <div className="dash-missions-compteur">
              <span className="dash-missions-compteur-label">Ce mois-ci</span>
              <span className="dash-missions-compteur-valeur">{formatNombre(compteMois)}</span>
            </div>
          </div>

          {evolutionMensuelle.length > 0 && (
            <div className="dash-missions-chart">
                {evolutionMensuelle.map((pt) => (
                  <div className="dash-missions-colonne" key={pt.periode}>
                    <span className="dash-missions-colonne-valeur">{formatNombre(pt.missions)}</span>
                    <div
                      className="dash-missions-colonne-barre"
                      style={{ height: `${Math.max(4, (pt.missions / maxEvolutionMensuelle) * 100)}%` }}
                    />
                    <span className="dash-missions-colonne-mois">{libelleMoisCourt(pt.periode)}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-card-icon"><IconUsers /></div>
          <div>
            <div className="stat-card-label">Chauffeurs</div>
            <div className="stat-card-value">{chauffeurs.length}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><IconBuilding /></div>
          <div>
            <div className="stat-card-label">Clients</div>
            <div className="stat-card-value">{clients.length}</div>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-card-icon"><IconCalendar /></div>
          <div>
            <div className="stat-card-label">Planifications</div>
            <div className="stat-card-value">{nbPlanifications}</div>
          </div>
        </div>
      </div>

      {stats && (
        <>
          <section className="hist-kpis">
            {kpis.map((k) => {
              const Icone = k.icone
              const actif = statsCible === k.cible
              return (
                <button
                  type="button"
                  className={`hist-kpi hist-kpi-bouton${actif ? ' actif' : ''}`}
                  key={k.cle}
                  style={{ '--kpi-couleur': k.couleur }}
                  aria-pressed={actif}
                  title={actif ? 'Masquer les statistiques' : `Voir les statistiques : ${k.label}`}
                  onClick={() => setStatsCible((cible) => (cible === k.cible ? null : k.cible))}
                >
                  <div className="hist-kpi-icone">
                    <Icone width={18} height={18} />
                  </div>
                  <div className="hist-kpi-label">{k.label}</div>
                  <div className="hist-kpi-valeur">{k.valeur}</div>
                  <span className="hist-kpi-lien">{actif ? 'Masquer' : 'Voir les courbes'} ›</span>
                </button>
              )
            })}
          </section>

          <div ref={panneauStatsRef} className="hist-stats-zone">
            {statsCible === 'prevision' && (
              <Suspense fallback={<Loader label="Chargement du modèle..." />}>
                <PrevisionDemande horizonJours={HORIZON_PREVISION_JOURS} onFermer={() => setStatsCible(null)} />
              </Suspense>
            )}
            {statsCible && statsCible !== 'prevision' && (
              <Suspense fallback={<Loader label="Chargement des graphiques..." />}>
                <StatistiquesMissions
                  key={statsCible}
                  dateMin={stats.dateMin}
                  dateMax={stats.dateMax}
                  categorie={categorieStats}
                  vue={statsCible === 'ca' ? 'ca' : 'general'}
                  onFermer={() => setStatsCible(null)}
                />
              </Suspense>
            )}
          </div>
        </>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Réseau partenaire</h3>
        </div>
        <div className="card-body">
          {PARTENAIRES.length === 0 ? (
            <div className="alert alert-info">
              Aucun partenaire pour l'instant — ajoute-les dans <code>src/data/partenaires.js</code>.
            </div>
          ) : (
            <div className="dash-partenaires-grille">
              {PARTENAIRES.map((p) => (
                <div className="dash-partenaire" key={p.nom}>
                  <div className="dash-partenaire-entete">
                    <span className="dash-partenaire-nom">{p.nom}</span>
                    <div className="dash-partenaire-logo">
                      {p.logoUrl ? <img src={p.logoUrl} alt="" /> : <IconBuilding width={20} height={20} />}
                    </div>
                  </div>
                  {p.contact && <div className="dash-partenaire-contact">{p.contact}</div>}
                  {p.telephone && (
                    <div className="dash-partenaire-ligne">
                      <IconPhone width={14} height={14} aria-hidden="true" />
                      {p.telephone}
                    </div>
                  )}
                  {p.ville && (
                    <div className="dash-partenaire-ligne">
                      <IconMapPin width={14} height={14} aria-hidden="true" />
                      {p.ville}
                    </div>
                  )}
                  {p.email && (
                    <a className="btn btn-secondary dash-partenaire-bouton" href={`mailto:${p.email}`}>
                      <IconMail width={14} height={14} aria-hidden="true" />
                      Contacter
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  )
}

export default DashboardPage
