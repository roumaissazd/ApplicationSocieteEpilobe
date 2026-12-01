import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import Loader from './Loader'
import { IconDownload } from './Icons'
import { exporterElementEnPdf } from '../utils/exportPdf'
import './PrevisionDemande.css'

const NOMS_JOURS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const NOMS_MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

function cleMois(iso) {
  return iso.slice(0, 7)
}

function cleMoisVoisin(cle, delta) {
  const [annee, mois] = cle.split('-').map(Number)
  const d = new Date(annee, mois - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Grille d'un mois (lundi en première colonne) : null pour les cases vides avant le 1er,
// sinon la date ISO complète du jour — pratique pour chercher directement dans `points`.
function construireGrilleMois(cle) {
  const [annee, mois] = cle.split('-').map(Number)
  const premierJour = new Date(annee, mois - 1, 1)
  const nombreJours = new Date(annee, mois, 0).getDate()
  const decalage = (premierJour.getDay() + 6) % 7
  const cases = []
  for (let i = 0; i < decalage; i++) cases.push(null)
  for (let j = 1; j <= nombreJours; j++) cases.push(`${cle}-${String(j).padStart(2, '0')}`)
  return cases
}

function formatDateCourte(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR')
}

function formatDateLongue(iso) {
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function ajourdHuiIso() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Prévision du nombre de missions à venir — vrai Machine Learning (scikit-learn côté service IA Python),
// en complément de l'optimisation OR-Tools utilisée pour le séquencement (Planification IA). Un seul
// calendrier, navigable mois par mois : on choisit un jour pour voir sa prévision, et pour un jour déjà
// passé, la valeur réellement observée s'ajoute en dessous pour comparer.
function PrevisionDemande({ horizonJours = 14, onFermer }) {
  const [donnees, setDonnees] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [jourSelectionne, setJourSelectionne] = useState(null)
  const [moisAffiche, setMoisAffiche] = useState(null)
  const [infosOuvertes, setInfosOuvertes] = useState(false)
  const [exportEnCours, setExportEnCours] = useState(false)
  const panneauRef = useRef(null)

  // Échap ferme d'abord le petit popup d'infos s'il est ouvert, sinon ferme tout le panneau.
  useEffect(() => {
    const surEchap = (e) => {
      if (e.key !== 'Escape') return
      if (infosOuvertes) setInfosOuvertes(false)
      else onFermer?.()
    }
    window.addEventListener('keydown', surEchap)
    return () => window.removeEventListener('keydown', surEchap)
  }, [infosOuvertes, onFermer])

  useEffect(() => {
    setLoading(true)
    api
      .getPrevisionDemande({ horizonJours })
      .then((resultat) => {
        setDonnees(resultat)
        const defaut = resultat.previsions[0]?.date ?? resultat.validation.at(-1)?.date ?? null
        setJourSelectionne(defaut)
        setMoisAffiche(defaut ? cleMois(defaut) : null)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [horizonJours])

  // Une seule carte date → infos, que le jour soit déjà passé (validation, avec le réel) ou à venir
  // (prévision, sans réel) : le calendrier n'a pas besoin de savoir d'où vient chaque case.
  const points = useMemo(() => {
    const carte = new Map()
    if (!donnees) return carte
    for (const v of donnees.validation) {
      carte.set(v.date, { predit: v.predit, reel: v.reel, base: v.base, futur: false })
    }
    for (const p of donnees.previsions) {
      carte.set(p.date, { predit: p.predit, reel: null, base: null, futur: true })
    }
    return carte
  }, [donnees])

  const mois = useMemo(() => {
    const cles = new Set()
    for (const iso of points.keys()) cles.add(cleMois(iso))
    return [...cles].sort((a, b) => a.localeCompare(b))
  }, [points])

  const premierMois = mois[0] ?? null
  const dernierMois = mois.at(-1) ?? null

  const pointSelectionne = jourSelectionne ? points.get(jourSelectionne) : null

  // Longueur des barres IA/Réel relative à la plus grande des deux valeurs (pas à une échelle fixe),
  // avec un minimum visible même pour une petite valeur.
  const maxBarre = pointSelectionne
    ? Math.max(pointSelectionne.predit, pointSelectionne.futur ? 0 : pointSelectionne.reel, 1)
    : 1
  const largeurBarreIa = pointSelectionne ? Math.max(6, (pointSelectionne.predit / maxBarre) * 100) : 0
  const largeurBarreReel =
    pointSelectionne && !pointSelectionne.futur ? Math.max(6, (pointSelectionne.reel / maxBarre) * 100) : 0

  function allerAuMoisVoisin(delta) {
    setMoisAffiche((cle) => (cle ? cleMoisVoisin(cle, delta) : cle))
  }

  function allerAujourdHui() {
    const iso = ajourdHuiIso()
    setMoisAffiche(cleMois(iso))
    if (points.has(iso)) setJourSelectionne(iso)
  }

  async function onExporterPdf() {
    if (!panneauRef.current) return
    setExportEnCours(true)
    try {
      await exporterElementEnPdf(panneauRef.current, 'prediction-ia-courses.pdf')
    } catch (err) {
      setError(err.message)
    } finally {
      setExportEnCours(false)
    }
  }

  return createPortal(
    <div
      className="stats-page-overlay"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onFermer?.()}
    >
    <section ref={panneauRef} className="stats-panneau stats-modal-carte" aria-label="Prévision de la demande">
      <header className="stats-entete">
        <div className="prevision-entete-texte">
          <h2>Prédiction IA du nombre de courses</h2>
          <p>Prédiction du nombre de courses avec IA, en se basant sur l'historique des courses.</p>
        </div>
        <div className="stats-entete-actions">
          {onFermer && (
            <button type="button" className="stats-fermer" onClick={onFermer} aria-label="Fermer">
              ✕
            </button>
          )}
          {donnees && (
            <button
              type="button"
              className="prevision-info-bouton"
              disabled={exportEnCours}
              onClick={onExporterPdf}
              aria-label="Exporter en PDF"
              title="Exporter en PDF"
            >
              <IconDownload width={16} height={16} />
            </button>
          )}
          {donnees && (
            <button
              type="button"
              className="prevision-info-bouton"
              onClick={() => setInfosOuvertes(true)}
              aria-label="Plus d'infos sur la fiabilité du modèle"
              title="Plus d'infos"
            >
              i
            </button>
          )}
        </div>
      </header>

      {error && <div className="alert alert-danger">{error}</div>}

      {loading ? (
        <Loader />
      ) : !donnees || !moisAffiche ? null : (
        <>
          <div className="prevision-zone">
            <div className="prevision-calendrier">
              <div className="prevision-cal-entete">
                <button
                  type="button"
                  className="prevision-cal-nav"
                  onClick={() => allerAuMoisVoisin(-1)}
                  disabled={moisAffiche === premierMois}
                  aria-label="Mois précédent"
                >
                  ‹
                </button>
                <div className="prevision-cal-titre">
                  <span className="prevision-cal-mois">{NOMS_MOIS[Number(moisAffiche.slice(5, 7)) - 1]}</span>
                  <span className="prevision-cal-annee">{moisAffiche.slice(0, 4)}</span>
                </div>
                <button
                  type="button"
                  className="prevision-cal-nav"
                  onClick={() => allerAuMoisVoisin(1)}
                  disabled={moisAffiche === dernierMois}
                  aria-label="Mois suivant"
                >
                  ›
                </button>
              </div>

              <div className="prevision-grille-entetes">
                {NOMS_JOURS.map((n, i) => (
                  <span key={i}>{n}</span>
                ))}
              </div>
              <div className="prevision-grille">
                {construireGrilleMois(moisAffiche).map((iso, i) => {
                  if (!iso) return <span key={i} className="prevision-case prevision-case-vide" />
                  const point = points.get(iso)
                  const jourDuMois = Number(iso.slice(8))
                  if (!point) {
                    return (
                      <span key={i} className="prevision-case prevision-case-hors-plage">
                        {jourDuMois}
                      </span>
                    )
                  }
                  const selectionne = iso === jourSelectionne
                  return (
                    <button
                      type="button"
                      key={i}
                      className={`prevision-case prevision-case-active ${point.futur ? 'future' : 'historique'}${selectionne ? ' selectionne' : ''}`}
                      onClick={() => setJourSelectionne(iso)}
                      aria-pressed={selectionne}
                    >
                      {jourDuMois}
                    </button>
                  )
                })}
              </div>

              <button type="button" className="prevision-cal-aujourdhui" onClick={allerAujourdHui}>
                Aujourd'hui
              </button>

              <div className="prevision-legende">
                <span>
                  <span className="prevision-legende-pastille historique" /> Jour passé
                </span>
                <span>
                  <span className="prevision-legende-pastille future" /> Jour à venir
                </span>
              </div>
            </div>

            <div className="prevision-detail">
              {pointSelectionne ? (
                <>
                  <div className="prevision-detail-chip">
                    <span className="prevision-detail-chip-label">Date sélectionnée</span>
                    <span className="prevision-detail-chip-valeur">{formatDateCourte(jourSelectionne)}</span>
                  </div>
                  <div className="prevision-detail-date">{formatDateLongue(jourSelectionne)}</div>

                  <div className="prevision-detail-barres">
                    <div className="prevision-detail-barre-ligne">
                      <span className="prevision-detail-barre-label">IA</span>
                      <div className="prevision-detail-barre-piste">
                        <div
                          className="prevision-detail-barre-remplissage ia"
                          style={{ width: `${largeurBarreIa}%` }}
                        />
                      </div>
                      <span className="prevision-detail-barre-valeur">{Math.round(pointSelectionne.predit)}</span>
                    </div>
                    {!pointSelectionne.futur && (
                      <div className="prevision-detail-barre-ligne">
                        <span className="prevision-detail-barre-label">Réel</span>
                        <div className="prevision-detail-barre-piste">
                          <div
                            className="prevision-detail-barre-remplissage reel"
                            style={{ width: `${largeurBarreReel}%` }}
                          />
                        </div>
                        <span className="prevision-detail-barre-valeur">{pointSelectionne.reel}</span>
                      </div>
                    )}
                  </div>
                  <div className="prevision-detail-sous-texte">
                    {Math.round(pointSelectionne.predit)} missions prédites par l'IA
                    {!pointSelectionne.futur && ` · ${pointSelectionne.reel} réellement observées`}
                  </div>
                </>
              ) : (
                <div className="prevision-detail-vide">Choisis un jour dans le calendrier pour voir la prévision.</div>
              )}
            </div>
          </div>
        </>
      )}
    </section>

    {infosOuvertes && donnees && (
      <div
        className="prevision-info-overlay"
        role="presentation"
        onMouseDown={(e) => e.target === e.currentTarget && setInfosOuvertes(false)}
      >
        <div className="prevision-info-popup">
          <div className="prevision-info-popup-entete">
            <h3>Fiabilité du modèle</h3>
            <button type="button" className="stats-fermer" onClick={() => setInfosOuvertes(false)} aria-label="Fermer">
              ✕
            </button>
          </div>
          <div className="prevision-info-precision">
            <div className="prevision-info-precision-valeur">{Math.round(donnees.precisionPourcentage)} %</div>
            <div className="prevision-info-precision-label">de précision du modèle</div>
            <div className="prevision-info-precision-note">
              Sur la période testée, les prévisions de l'IA sont en moyenne précises à{' '}
              {Math.round(donnees.precisionPourcentage)} %.
            </div>
          </div>
        </div>
      </div>
    )}
    </div>,
    document.body,
  )
}

export default PrevisionDemande
