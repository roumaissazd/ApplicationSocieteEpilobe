import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { IconMapPin, IconRoute } from './Icons'
import './TraceChauffeursPopup.css'

function formatHeure(heure) {
  return heure ? heure.slice(0, 5) : '-'
}

// Les adresses brutes du CSV sont longues (rue, code postal, ville, pays, téléphone...) : ne garder
// que le premier segment (la rue) suffit à repérer l'arrêt sans noyer l'affichage sous les mots.
function adresseCourte(adresse) {
  if (!adresse) return '?'
  return adresse.split(',')[0].trim()
}

// Un arrêt devient deux points du chemin (prise en charge puis destination), pas une seule ligne —
// c'est ce qui permet de distinguer visuellement "en course" (client à bord) de "à vide" (le
// chauffeur roule seul vers son prochain client), comme pour l'indicateur de gain de la page.
function construirePoints(arrets) {
  const points = []
  arrets.forEach((a) => {
    points.push({
      cle: `${a.idReservation}-prise`,
      type: 'prise',
      connecteurApres: 'course',
      heure: formatHeure(a.heureDebut),
      client: a.nomClient,
      adresse: adresseCourte(a.priseEnCharge),
    })
    points.push({
      cle: `${a.idReservation}-destination`,
      type: 'destination',
      connecteurApres: 'vide',
      adresse: adresseCourte(a.destination),
    })
  })
  if (points.length > 0) points[points.length - 1].connecteurApres = null
  return points
}

function TraceChauffeursPopup({ jour, onFermer }) {
  const [chargement, setChargement] = useState(true)
  const [erreur, setErreur] = useState(null)
  const [donnees, setDonnees] = useState([])
  const [chauffeurSelectionne, setChauffeurSelectionne] = useState(null)

  useEffect(() => {
    api
      .getReservationsTrace(jour)
      .then((data) => {
        setDonnees(data)
        setChauffeurSelectionne(data[0]?.chauffeur ?? null)
      })
      .catch((err) => setErreur(err.message))
      .finally(() => setChargement(false))
  }, [jour])

  const groupeSelectionne = donnees.find((d) => d.chauffeur === chauffeurSelectionne)
  const points = groupeSelectionne ? construirePoints(groupeSelectionne.arrets) : []

  return createPortal(
    <div className="trace-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="trace-popup">
        <div className="trace-entete">
          <h3>
            <IconRoute width={18} height={18} aria-hidden="true" /> Chemin de trajet —{' '}
            {new Date(`${jour}T00:00:00`).toLocaleDateString('fr-FR')}
          </h3>
          <button type="button" className="trace-fermer" onClick={onFermer} aria-label="Fermer">
            ✕
          </button>
        </div>

        {chargement ? (
          <div className="trace-vide">Chargement...</div>
        ) : erreur ? (
          <div className="alert alert-danger">{erreur}</div>
        ) : donnees.length === 0 ? (
          <div className="trace-vide">Aucune réservation avec chauffeur affecté ce jour-là.</div>
        ) : (
          <div className="trace-corps">
            <div className="trace-liste-chauffeurs">
              {donnees.map((d) => (
                <button
                  key={d.chauffeur}
                  type="button"
                  className={`trace-chauffeur-item ${d.chauffeur === chauffeurSelectionne ? 'actif' : ''}`}
                  onClick={() => setChauffeurSelectionne(d.chauffeur)}
                >
                  {d.chauffeur}
                  <span className="trace-chauffeur-compte">{d.arrets.length}</span>
                </button>
              ))}
            </div>

            <div className="trace-chemin">
              {points.length > 0 && (
                <div className="trace-legende">
                  <span>
                    <span className="trace-legende-trait course" /> en course
                  </span>
                  <span>
                    <span className="trace-legende-trait vide" /> à vide
                  </span>
                </div>
              )}
              {points.map((p) => (
                <div className={`trace-point trace-point-${p.type}`} key={p.cle}>
                  {p.connecteurApres && <span className={`trace-point-connecteur ${p.connecteurApres}`} aria-hidden="true" />}
                  <div className="trace-point-icone">
                    {p.type === 'prise' ? <span className="trace-point-rond" /> : <IconMapPin width={15} height={15} />}
                  </div>
                  <div className="trace-point-texte">
                    {p.type === 'prise' ? (
                      <>
                        <div className="trace-point-entete">
                          <span className="trace-point-heure">{p.heure}</span>
                          <strong>{p.client}</strong>
                        </div>
                        <span className="trace-point-adresse">Prise en charge : {p.adresse}</span>
                      </>
                    ) : (
                      <span className="trace-point-adresse trace-point-adresse-destination">Destination : {p.adresse}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

export default TraceChauffeursPopup
