import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../api'
import Loader from './Loader'
import { IconDownload, IconMaximize, IconMinimize, IconX } from './Icons'
import {
  formatMontant,
  formatMontantAxe,
  formatNombre,
  libellePeriode,
  libellePeriodeLong,
  tronquer,
} from '../utils/statistiques'
import { exporterElementEnPdf } from '../utils/exportPdf'
import './StatistiquesMissions.css'

const COULEURS = {
  missions: '#4f46e5',
  annulees: '#dc2626',
  ca: '#059669',
  charge: '#7c3aed',
}

const AXE = { fontSize: 11, fill: 'var(--text-muted)' }
const COULEUR_GRILLE = 'var(--border)'
const STYLE_TOOLTIP = { background: 'var(--surface-card)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }
const STYLE_TOOLTIP_LABEL = { color: 'var(--text)', fontWeight: 600 }
const STYLE_TOOLTIP_ITEM = { color: 'var(--text-muted)' }

function Graphique({ titre, sousTitre, large, children }) {
  return (
    <section className={`stats-graphique${large ? ' stats-large' : ''}`}>
      <header>
        <h3>{titre}</h3>
        {sousTitre && <span>{sousTitre}</span>}
      </header>
      <div className="stats-graphique-corps">{children}</div>
    </section>
  )
}

function Classement({ titre, donnees, couleur, sousTitre }) {
  return (
    <Graphique titre={titre} sousTitre={sousTitre}>
      <ResponsiveContainer width="100%" height={320}>
        <BarChart data={donnees} layout="vertical" margin={{ top: 4, right: 24, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} horizontal={false} />
          <XAxis type="number" tick={AXE} tickFormatter={formatNombre} />
          <YAxis type="category" dataKey="nom" width={170} tick={AXE} tickFormatter={(n) => tronquer(n, 26)} />
          <Tooltip
            contentStyle={STYLE_TOOLTIP}
            labelStyle={STYLE_TOOLTIP_LABEL}
            itemStyle={STYLE_TOOLTIP_ITEM}
            formatter={(valeur, nom, { payload }) =>
              nom === 'Missions' ? [`${formatNombre(valeur)} (${formatMontant(payload.caTtc)})`, nom] : [valeur, nom]
            }
          />
          <Bar dataKey="missions" name="Missions" fill={couleur} radius={[0, 4, 4, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </Graphique>
  )
}

// Statistiques des missions. Sans `categorie` : vue générale (toutes les missions, `vue` = 'general' ou 'ca'
// pour mettre le chiffre d'affaires en premier). Avec `categorie` ({ label, couleur, statuts }) : mêmes
// graphiques mais calculés sur les seuls statuts de cette catégorie.
function StatistiquesMissions({ dateMin, dateMax, categorie = null, vue = 'general', onFermer }) {
  const [dateDebut, setDateDebut] = useState('')
  const [dateFin, setDateFin] = useState('')
  const [granularite, setGranularite] = useState('mois')
  const [donnees, setDonnees] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [exportEnCours, setExportEnCours] = useState(false)
  const [agrandi, setAgrandi] = useState(false)
  const panneauRef = useRef(null)

  const statuts = categorie?.statuts

  const generer = useCallback(
    (parametres) => {
      setLoading(true)
      setError(null)
      api
        .getMissionsStatistiques({ ...parametres, statuts })
        .then(setDonnees)
        .catch((err) => setError(err.message))
        .finally(() => setLoading(false))
    },
    [statuts],
  )

  // Première génération à l'ouverture : toute la période, par mois.
  useEffect(() => {
    generer({ granularite: 'mois' })
  }, [generer])

  useEffect(() => {
    if (!onFermer) return
    const surEchap = (e) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', surEchap)
    return () => window.removeEventListener('keydown', surEchap)
  }, [onFermer])

  const periodeInvalide = dateDebut && dateFin && dateDebut > dateFin
  const g = donnees?.granularite ?? granularite
  const couleur = categorie?.couleur ?? COULEURS.missions
  const avecCa = !categorie || (donnees?.caTtc ?? 0) > 0
  const sousTitreCharge = categorie ? undefined : 'hors annulées'

  const titre = categorie
    ? `Statistiques — ${categorie.label}`
    : vue === 'ca'
      ? "Chiffre d'affaires TTC"
      : 'Statistiques et courbes'
  const description = categorie
    ? `Missions dont le statut est : ${categorie.statuts.join(', ')}.`
    : 'Calculées sur les missions importées de Wayplan ; les annulées sont comptées à part.'

  async function onExporterPdf() {
    if (!panneauRef.current) return
    setExportEnCours(true)
    try {
      await exporterElementEnPdf(panneauRef.current, `${titre.replace(/[^a-z0-9]+/gi, '-')}.pdf`)
    } catch (err) {
      setError(err.message)
    } finally {
      setExportEnCours(false)
    }
  }

  const grapheEvolution = donnees && (
    <Graphique
      key="evolution"
      large
      titre={categorie ? `Évolution — ${categorie.label}` : 'Évolution des missions'}
      sousTitre={g === 'jour' ? 'par jour' : 'par mois'}
    >
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={donnees.evolution} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} />
          <XAxis dataKey="periode" tickFormatter={(p) => libellePeriode(p, g)} tick={AXE} minTickGap={24} />
          <YAxis tick={AXE} tickFormatter={formatNombre} width={52} />
          <Tooltip
            contentStyle={STYLE_TOOLTIP}
            labelStyle={STYLE_TOOLTIP_LABEL}
            itemStyle={STYLE_TOOLTIP_ITEM}
            labelFormatter={(p) => libellePeriodeLong(p, g)}
            formatter={(valeur, nom) => [formatNombre(valeur), nom]}
          />
          {!categorie && <Legend />}
          <Line
            type="monotone"
            dataKey="missions"
            name={categorie ? categorie.label : 'Missions'}
            stroke={couleur}
            strokeWidth={2.5}
            dot={g === 'mois' ? { r: 2.5 } : false}
          />
          {!categorie && (
            <Line
              type="monotone"
              dataKey="annulees"
              name="Annulées"
              stroke={COULEURS.annulees}
              strokeWidth={2}
              dot={false}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </Graphique>
  )

  const grapheCa = donnees && avecCa && (
    <Graphique key="ca" large titre="Chiffre d'affaires TTC" sousTitre={g === 'jour' ? 'par jour' : 'par mois'}>
      <ResponsiveContainer width="100%" height={260}>
        <AreaChart data={donnees.evolution} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="degradeCa" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={COULEURS.ca} stopOpacity={0.35} />
              <stop offset="95%" stopColor={COULEURS.ca} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} />
          <XAxis dataKey="periode" tickFormatter={(p) => libellePeriode(p, g)} tick={AXE} minTickGap={24} />
          <YAxis tick={AXE} tickFormatter={formatMontantAxe} width={60} />
          <Tooltip
            contentStyle={STYLE_TOOLTIP}
            labelStyle={STYLE_TOOLTIP_LABEL}
            itemStyle={STYLE_TOOLTIP_ITEM}
            labelFormatter={(p) => libellePeriodeLong(p, g)}
            formatter={(valeur) => [formatMontant(valeur), "Chiffre d'affaires"]}
          />
          <Area
            type="monotone"
            dataKey="caTtc"
            name="Chiffre d'affaires"
            stroke={COULEURS.ca}
            strokeWidth={2.5}
            fill="url(#degradeCa)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </Graphique>
  )

  // Vue par jour : beaucoup plus de points sur les courbes, le popup s'agrandit en plein écran
  // pour que ça reste lisible au lieu d'être tassé dans la largeur habituelle (ou si demandé à la main).
  const pleinEcran = g === 'jour' || agrandi

  return createPortal(
    <div
      className={`stats-page-overlay${pleinEcran ? ' stats-page-overlay-pleine' : ''}`}
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onFermer?.()}
    >
    <section
      ref={panneauRef}
      className={`stats-panneau stats-modal-carte${pleinEcran ? ' stats-modal-carte-pleine' : ''}`}
      aria-label={titre}
    >
      <header className="stats-entete">
        <div>
          <h2 style={categorie ? { color: couleur } : undefined}>{titre}</h2>
          <p>{description}</p>
        </div>

        <div className="stats-controles">
          <div className="stats-champ">
            <label htmlFor="stats-du">Du</label>
            <input
              id="stats-du"
              type="date"
              value={dateDebut}
              min={dateMin || undefined}
              max={dateFin || dateMax || undefined}
              onChange={(e) => setDateDebut(e.target.value)}
            />
          </div>
          <div className="stats-champ">
            <label htmlFor="stats-au">Au</label>
            <input
              id="stats-au"
              type="date"
              value={dateFin}
              min={dateDebut || dateMin || undefined}
              max={dateMax || undefined}
              onChange={(e) => setDateFin(e.target.value)}
            />
          </div>
          <div className="stats-champ">
            <span className="stats-champ-label">Regrouper</span>
            <div className="stats-segment" role="group" aria-label="Regroupement">
              {['mois', 'jour'].map((valeur) => (
                <button
                  key={valeur}
                  type="button"
                  className={granularite === valeur ? 'actif' : undefined}
                  aria-pressed={granularite === valeur}
                  onClick={() => setGranularite(valeur)}
                >
                  Par {valeur}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            disabled={loading || periodeInvalide}
            onClick={() => generer({ dateDebut, dateFin, granularite })}
          >
            {loading ? 'Calcul…' : 'Générer'}
          </button>
          {donnees && (
            <button type="button" className="btn btn-secondary" disabled={exportEnCours} onClick={onExporterPdf}>
              <IconDownload width={16} height={16} />
              {exportEnCours ? 'Export…' : 'Exporter en PDF'}
            </button>
          )}
          <button
            type="button"
            className="stats-fermer"
            onClick={() => setAgrandi((v) => !v)}
            disabled={g === 'jour'}
            aria-label={agrandi ? 'Réduire' : 'Agrandir'}
            title={g === 'jour' ? 'Déjà en plein écran (vue par jour)' : agrandi ? 'Réduire' : 'Agrandir'}
          >
            {agrandi || g === 'jour' ? <IconMinimize width={16} height={16} /> : <IconMaximize width={16} height={16} />}
          </button>
          {onFermer && (
            <button type="button" className="stats-fermer" onClick={onFermer} aria-label="Fermer les statistiques">
              <IconX width={16} height={16} />
            </button>
          )}
        </div>
      </header>

      {periodeInvalide && <div className="alert alert-danger">La date de début doit précéder la date de fin.</div>}
      {error && <div className="alert alert-danger">{error}</div>}

      {loading && !donnees ? (
        <Loader label="Calcul des statistiques..." />
      ) : donnees ? (
        <div className={loading ? 'stats-contenu stats-recalcul' : 'stats-contenu'}>
          <div className="stats-kpis">
            <div className="stats-kpi">
              <span>{categorie ? categorie.label : 'Missions'}</span>
              <strong>{formatNombre(donnees.total)}</strong>
              {categorie && (
                <small>
                  {donnees.totalPeriode > 0
                    ? `${((donnees.total * 100) / donnees.totalPeriode).toFixed(1).replace('.', ',')} % des ${formatNombre(donnees.totalPeriode)} missions`
                    : 'aucune mission sur la période'}
                </small>
              )}
            </div>
            {!categorie && (
              <div className="stats-kpi">
                <span>Annulées</span>
                <strong>{formatNombre(donnees.annulees)}</strong>
                <small>{String(donnees.tauxAnnulation).replace('.', ',')} % du total</small>
              </div>
            )}
            {avecCa && (
              <>
                <div className="stats-kpi">
                  <span>Chiffre d'affaires TTC</span>
                  <strong>{formatMontant(donnees.caTtc)}</strong>
                </div>
                <div className="stats-kpi">
                  <span>Panier moyen</span>
                  <strong>{formatMontant(donnees.panierMoyen)}</strong>
                  <small>par mission facturée</small>
                </div>
              </>
            )}
          </div>

          {donnees.total === 0 ? (
            <div className="alert alert-info">Aucune mission sur cette période.</div>
          ) : (
            <div className="stats-grille">
              {vue === 'ca' && !categorie ? (
                <>
                  {grapheCa}
                  {grapheEvolution}
                </>
              ) : (
                <>
                  {grapheEvolution}
                  {grapheCa}
                </>
              )}

              {categorie && donnees.parStatut.length > 1 && (
                <Graphique large titre="Répartition par statut" sousTitre="statuts de la catégorie">
                  <ResponsiveContainer width="100%" height={Math.max(140, donnees.parStatut.length * 44)}>
                    <BarChart
                      data={donnees.parStatut}
                      layout="vertical"
                      margin={{ top: 4, right: 24, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} horizontal={false} />
                      <XAxis type="number" tick={AXE} tickFormatter={formatNombre} />
                      <YAxis type="category" dataKey="statut" width={170} tick={AXE} />
                      <Tooltip
                        contentStyle={STYLE_TOOLTIP}
                        labelStyle={STYLE_TOOLTIP_LABEL}
                        itemStyle={STYLE_TOOLTIP_ITEM}
                        formatter={(valeur) => [formatNombre(valeur), 'Missions']}
                      />
                      <Bar dataKey="nombre" name="Missions" fill={couleur} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Graphique>
              )}

              <Graphique titre="Missions par jour de la semaine" sousTitre={sousTitreCharge}>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={donnees.parJourSemaine} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} vertical={false} />
                    <XAxis dataKey="libelle" tick={AXE} tickFormatter={(l) => l.slice(0, 3)} />
                    <YAxis tick={AXE} tickFormatter={formatNombre} width={52} />
                    <Tooltip
                      contentStyle={STYLE_TOOLTIP}
                      labelStyle={STYLE_TOOLTIP_LABEL}
                      itemStyle={STYLE_TOOLTIP_ITEM}
                      formatter={(valeur) => [formatNombre(valeur), 'Missions']}
                    />
                    <Bar
                      dataKey="missions"
                      name="Missions"
                      fill={categorie ? couleur : COULEURS.charge}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </Graphique>

              <Graphique titre="Missions par heure de départ" sousTitre={sousTitreCharge}>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={donnees.parHeure} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={COULEUR_GRILLE} vertical={false} />
                    <XAxis dataKey="heure" tick={AXE} tickFormatter={(h) => `${h}h`} interval={1} />
                    <YAxis tick={AXE} tickFormatter={formatNombre} width={52} />
                    <Tooltip
                      contentStyle={STYLE_TOOLTIP}
                      labelStyle={STYLE_TOOLTIP_LABEL}
                      itemStyle={STYLE_TOOLTIP_ITEM}
                      labelFormatter={(h) => `${h}h – ${h + 1}h`}
                      formatter={(valeur) => [formatNombre(valeur), 'Missions']}
                    />
                    <Bar dataKey="missions" name="Missions" fill={couleur} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Graphique>

              <Classement
                titre="Top 10 clients"
                sousTitre="par nombre de missions"
                donnees={donnees.topClients}
                couleur={couleur}
              />
              <Classement
                titre="Top 10 chauffeurs"
                sousTitre="par nombre de missions"
                donnees={donnees.topChauffeurs}
                couleur={categorie ? couleur : COULEURS.ca}
              />
            </div>
          )}
        </div>
      ) : null}
    </section>
    </div>,
    document.body,
  )
}

export default StatistiquesMissions
