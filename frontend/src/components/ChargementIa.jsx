import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { IconSparkles } from './Icons'
import './ChargementIa.css'

// Ce que fait réellement l'affectation IA (voir PlanificationIaService) : affiché à tour de rôle
// pendant l'attente, sans prétendre suivre une progression précise.
const MESSAGES = [
  'Géolocalisation des adresses…',
  "Analyse de l'historique des chauffeurs…",
  'Recherche du chauffeur habituel de chaque client…',
  'Optimisation de l’ordre des courses (OR-Tools)…',
]

// Fenêtre de chargement plein écran pendant l'affectation des chauffeurs par l'IA.
function ChargementIa() {
  const [index, setIndex] = useState(0)

  useEffect(() => {
    const minuterie = setInterval(() => setIndex((i) => (i + 1) % MESSAGES.length), 2800)
    return () => clearInterval(minuterie)
  }, [])

  return createPortal(
    <div className="chargement-ia-fond">
      <div className="chargement-ia-fenetre" role="dialog" aria-modal="true" aria-busy="true" aria-labelledby="chargement-ia-titre">
        <div className="chargement-ia-anneau" aria-hidden="true">
          <span className="chargement-ia-icone">
            <IconSparkles width={30} height={30} />
          </span>
        </div>
        <h2 id="chargement-ia-titre">L'IA affecte les chauffeurs</h2>
        <p className="chargement-ia-message" aria-live="polite" key={index}>
          {MESSAGES[index]}
        </p>
        <div className="chargement-ia-barre" aria-hidden="true">
          <span />
        </div>
        <p className="chargement-ia-note">
          Cela peut prendre quelques minutes sur un gros import. Merci de ne pas recharger la page.
        </p>
      </div>
    </div>,
    document.body,
  )
}

export default ChargementIa
