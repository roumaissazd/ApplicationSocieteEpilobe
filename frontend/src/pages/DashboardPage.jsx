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
} from '../components/Icons'
import Loader from '../components/Loader'
import { infosGroupe, regrouperParCategorie, statutsDuGroupe } from '../utils/missionStatut'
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

function DashboardPage() {
  const [chauffeurs, setChauffeurs] = useState([])
  const [clients, setClients] = useState([])
  const [nbPlanifications, setNbPlanifications] = useState(0)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  // Panneau de statistiques ouvert : null (fermé), 'general', 'ca' ou la clé d'une catégorie de statuts.
  const [statsCible, setStatsCible] = useState(null)
  const panneauStatsRef = useRef(null)

  useEffect(() => {
    Promise.all([api.getChauffeurDossiers(), api.getClients(), api.getMissions({ pageSize: 1 }), api.getMissionsStats()])
      .then(([chauffeursData, clientsData, missionsData, statsData]) => {
        setChauffeurs(chauffeursData)
        setClients(clientsData)
        setNbPlanifications(missionsData.total)
        setStats(statsData)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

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
          <div className="page-subtitle">Vue d'ensemble de l'activité EPILOBE</div>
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
    </>
  )
}

export default DashboardPage
