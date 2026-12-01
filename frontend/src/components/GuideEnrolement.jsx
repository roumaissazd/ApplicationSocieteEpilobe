import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useCamera } from '../hooks/useCamera'
import { ETAPES, etapesFaites, peutPasser, prochaineEtape } from '../utils/enrolement'
import CameraVue from './CameraVue'
import { IconCamera, IconCheck } from './Icons'
import './GuideEnrolement.css'

const FLECHES = { gauche: '←', droite: '→', haut: '↑', bas: '↓' }
const attendre = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Enregistrement guidé du Face ID, comme sur un téléphone : de face, tête à gauche, à droite, menton levé, baissé.
// L'IA vérifie à chaque étape que la tête est vraiment dans la pose demandée (sinon elle dit quoi corriger).
function GuideEnrolement({ photos, minimum, consentement, onConsentement, onChange, onFermer }) {
  const camera = useCamera()
  const [phase, setPhase] = useState('intro') // intro | etapes | fin
  const [passees, setPassees] = useState([])
  const [echecs, setEchecs] = useState({})
  const [message, setMessage] = useState(null)
  const [compte, setCompte] = useState(null)
  const [occupe, setOccupe] = useState(false)
  const [reussie, setReussie] = useState(null)
  const actif = useRef(true)

  useEffect(() => {
    actif.current = true
    return () => {
      actif.current = false
    }
  }, [])

  const etape = prochaineEtape(photos, passees)
  const faites = etapesFaites(photos)
  const assezDePhotos = photos.length >= minimum

  // Plus d'étape à faire : on coupe la caméra et on affiche le bilan.
  useEffect(() => {
    if (phase === 'etapes' && !etape) {
      camera.arreter()
      setPhase('fin')
    }
  }, [phase, etape, camera])

  async function commencer() {
    if (!consentement) return
    setMessage(null)
    if (await camera.ouvrir()) setPhase('etapes')
  }

  const prendre = useCallback(
    async (cle) => {
      setOccupe(true)
      try {
        const fichier = await camera.capturer()
        if (!fichier) return
        await api.ajouterVisage(fichier, true, cle)
        await onChange()
        setEchecs((e) => ({ ...e, [cle]: 0 }))
        setReussie(cle)
        await attendre(900)
        if (actif.current) setReussie(null)
      } catch (err) {
        if (!actif.current) return
        setMessage(err.message)
        setEchecs((e) => ({ ...e, [cle]: (e[cle] ?? 0) + 1 }))
      } finally {
        if (actif.current) setOccupe(false)
      }
    },
    [camera, onChange],
  )

  // « Je suis prêt » : 3, 2, 1 pour avoir le temps de prendre la pose, puis capture automatique.
  async function pret() {
    if (!etape) return
    const cle = etape.cle
    setMessage(null)
    for (const n of [3, 2, 1]) {
      if (!actif.current) return
      setCompte(n)
      await attendre(1000)
    }
    if (!actif.current) return
    setCompte(null)
    await prendre(cle)
  }

  function passer() {
    if (!etape) return
    setMessage(null)
    setPassees((p) => [...p, etape.cle])
  }

  async function reprendre() {
    setPassees([])
    setEchecs({})
    setMessage(null)
    if (await camera.ouvrir()) setPhase('etapes')
  }

  function terminer() {
    camera.arreter()
    onFermer()
  }

  // ----------------------------------------------------------------------------------------------- intro
  if (phase === 'intro') {
    return (
      <section className="guide" aria-label="Configurer Face ID">
        <h3 className="guide-titre">Configurer Face ID</h3>
        <p className="guide-intro">
          On va prendre {ETAPES.length} photos de ton visage sous différents angles, comme sur un téléphone. Ça prend
          environ une minute.
        </p>

        <ol className="guide-liste-etapes">
          {ETAPES.map((e, i) => (
            <li key={e.cle}>
              <span className="guide-puce">{i + 1}</span>
              <span>
                <strong>{e.titre}</strong> — {e.consigne.toLowerCase()}
              </span>
            </li>
          ))}
        </ol>

        <div className="guide-conseils">
          <strong>Avant de commencer</strong>
          <ul>
            <li>Place-toi <b>face à la lumière</b> (pas de fenêtre dans ton dos).</li>
            <li>Retire lunettes de soleil, casquette et masque ; une seule personne dans l’image.</li>
            <li>Un clic sur « Je suis prêt » lance un compte à rebours de 3 secondes : prends la pose, la photo est automatique.</li>
          </ul>
        </div>

        <label className="visages-consentement">
          <input type="checkbox" checked={consentement} onChange={(e) => onConsentement(e.target.checked)} />
          <span>
            J’accepte que mon visage soit enregistré et analysé par une IA pour la reconnaissance faciale. Mes photos
            restent privées, protégées, et je peux les supprimer à tout moment.
          </span>
        </label>

        {camera.erreur && <div className="alert alert-danger">{camera.erreur}</div>}

        <div className="guide-actions">
          <button type="button" className="btn btn-primary" disabled={!consentement} onClick={commencer}>
            <IconCamera width={16} height={16} /> Commencer
          </button>
          <button type="button" className="visages-lien-danger" onClick={onFermer}>
            Annuler
          </button>
        </div>
        {!consentement && <p className="guide-aide">Coche la case de consentement pour commencer.</p>}
      </section>
    )
  }

  // ------------------------------------------------------------------------------------------------- bilan
  if (phase === 'fin') {
    return (
      <section className="guide" aria-label="Configurer Face ID">
        <div className={`guide-bilan${assezDePhotos ? ' ok' : ''}`}>
          {assezDePhotos ? (
            <>
              <span className="guide-bilan-icone">
                <IconCheck width={28} height={28} aria-hidden="true" />
              </span>
              <h3 className="guide-titre">Face ID activé</h3>
              <p>
                {photos.length} photos enregistrées. Tu peux maintenant te connecter avec ton email et ton visage depuis
                la page de connexion.
              </p>
            </>
          ) : (
            <>
              <h3 className="guide-titre">Il manque des photos</h3>
              <p>
                Il en faut au moins {minimum} pour activer Face ID ({photos.length} enregistrée
                {photos.length > 1 ? 's' : ''}). Reprends les étapes que tu as passées.
              </p>
            </>
          )}
        </div>
        <div className="guide-actions">
          {!assezDePhotos && (
            <button type="button" className="btn btn-primary" onClick={reprendre}>
              <IconCamera width={16} height={16} /> Reprendre
            </button>
          )}
          <button type="button" className={`btn ${assezDePhotos ? 'btn-primary' : 'btn-secondary'}`} onClick={terminer}>
            {assezDePhotos ? 'Terminer' : 'Fermer'}
          </button>
        </div>
      </section>
    )
  }

  // ----------------------------------------------------------------------------------------------- étapes
  const indice = etape ? ETAPES.findIndex((e) => e.cle === etape.cle) : 0
  const nbEchecs = etape ? (echecs[etape.cle] ?? 0) : 0

  return (
    <section className="guide" aria-label="Configurer Face ID">
      <ol className="guide-progression" aria-label="Progression">
        {ETAPES.map((e) => {
          const fait = faites.includes(e.cle)
          const courante = etape?.cle === e.cle
          const ignoree = passees.includes(e.cle)
          return (
            <li key={e.cle} className={`${fait ? 'fait' : ''}${courante ? ' courante' : ''}${ignoree ? ' ignoree' : ''}`}>
              <span className="guide-progression-rond">
                {fait ? <IconCheck width={14} height={14} aria-hidden="true" /> : ETAPES.indexOf(e) + 1}
              </span>
              <span className="guide-progression-label">{e.titre}</span>
            </li>
          )
        })}
      </ol>

      <div className="guide-camera">
        <CameraVue videoRef={camera.videoRef} />
        {etape?.fleche && !reussie && <div className={`guide-fleche ${etape.fleche}`} aria-hidden="true">{FLECHES[etape.fleche]}</div>}
        {compte !== null && <div className="guide-compte" aria-live="assertive">{compte}</div>}
        {reussie && (
          <div className="guide-succes" role="status">
            <IconCheck width={44} height={44} aria-hidden="true" />
          </div>
        )}
      </div>

      {etape && (
        <div className="guide-consigne" aria-live="polite">
          <div className="guide-etape-num">
            Étape {indice + 1} sur {ETAPES.length}
          </div>
          <div className="guide-consigne-titre">{etape.consigne}</div>
          <div className="guide-astuce">{etape.astuce}</div>
        </div>
      )}

      {message && <div className="alert alert-danger">{message}</div>}
      {camera.erreur && <div className="alert alert-danger">{camera.erreur}</div>}

      <div className="guide-actions">
        <button type="button" className="btn btn-primary" disabled={occupe || compte !== null} onClick={pret}>
          <IconCamera width={16} height={16} />{' '}
          {occupe ? 'Analyse par l’IA…' : compte !== null ? 'Prépare-toi…' : nbEchecs > 0 ? 'Réessayer' : 'Je suis prêt'}
        </button>
        {etape && peutPasser(etape.cle, nbEchecs) && (
          <button type="button" className="btn btn-secondary" disabled={occupe} onClick={passer}>
            Passer cette étape
          </button>
        )}
        {assezDePhotos && (
          <button type="button" className="btn btn-secondary" disabled={occupe} onClick={terminer}>
            Terminer
          </button>
        )}
        <button type="button" className="visages-lien-danger" disabled={occupe} onClick={terminer}>
          Annuler
        </button>
      </div>
    </section>
  )
}

export default GuideEnrolement
