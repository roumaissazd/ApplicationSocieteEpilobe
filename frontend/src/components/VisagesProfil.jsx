import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from '../api'
import { useCamera } from '../hooks/useCamera'
import CameraVue from './CameraVue'
import GuideEnrolement from './GuideEnrolement'
import { ETAPES } from '../utils/enrolement'
import { IconCamera, IconCheck, IconTrash, IconUpload, IconUser } from './Icons'
import './VisagesProfil.css'

// Miniature d'une photo de visage : l'image est protégée (jeton obligatoire), on la charge donc en blob.
function Miniature({ id, pose, onSupprimer, desactive }) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    let annule = false
    let urlObjet = null
    api
      .getVisageImage(id)
      .then((blob) => {
        if (annule) return
        urlObjet = URL.createObjectURL(blob)
        setUrl(urlObjet)
      })
      .catch(() => {})
    return () => {
      annule = true
      if (urlObjet) URL.revokeObjectURL(urlObjet)
    }
  }, [id])

  return (
    <li className="visages-photo">
      {url ? <img src={url} alt="Photo de visage enregistrée" /> : <span className="spinner" aria-hidden="true" />}
      {pose && <span className="visages-photo-pose">{ETAPES.find((e) => e.cle === pose)?.titre ?? pose}</span>}
      <button
        type="button"
        className="visages-photo-suppr"
        aria-label="Supprimer cette photo"
        disabled={desactive}
        onClick={onSupprimer}
      >
        <IconTrash width={14} height={14} />
      </button>
    </li>
  )
}

// Enregistrement des photos de visage de l'utilisateur pour le Face ID. Chaque photo est analysée par l'IA
// (un seul visage, net) avant d'être acceptée ; le Face ID s'active dès qu'il y en a assez.
function VisagesProfil() {
  const [photos, setPhotos] = useState([])
  const [maximum, setMaximum] = useState(5)
  const [minimum, setMinimum] = useState(3)
  const [faceIdActif, setFaceIdActif] = useState(false)
  const [chargement, setChargement] = useState(true)
  const [consentement, setConsentement] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState(null)
  const [guideOuvert, setGuideOuvert] = useState(false)
  const champFichier = useRef(null)
  const camera = useCamera()

  const charger = useCallback(() => {
    return api
      .getVisages()
      .then((r) => {
        setPhotos(r.photos)
        setMaximum(r.maximum)
        setMinimum(r.minimum)
        setFaceIdActif(r.faceIdActif)
      })
      .catch((err) => setErreur(err.message))
      .finally(() => setChargement(false))
  }, [])

  useEffect(() => {
    // charger() gere deja sa propre erreur (.catch) ; un effet ne peut pas etre async, ignore
    // volontairement la promesse plutot que de la laisser flotter implicitement.
    void charger()
  }, [charger])

  async function envoyer(fichier) {
    if (!consentement) {
      setErreur('Coche la case de consentement avant d’enregistrer une photo.')
      return
    }
    setErreur(null)
    setEnvoi(true)
    try {
      await api.ajouterVisage(fichier, consentement)
      await charger()
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnvoi(false)
    }
  }

  async function capturer() {
    const fichier = await camera.capturer()
    if (fichier) await envoyer(fichier)
  }

  async function supprimer(id) {
    setErreur(null)
    try {
      await api.supprimerVisage(id)
      await charger()
    } catch (err) {
      setErreur(err.message)
    }
  }

  async function toutSupprimer() {
    if (!window.confirm('Supprimer toutes tes photos de visage ? Elles seront effacées définitivement.')) return
    setErreur(null)
    try {
      await api.supprimerTousVisages()
      await charger()
    } catch (err) {
      setErreur(err.message)
    }
  }

  const pleine = photos.length >= maximum
  const vides = Math.max(0, maximum - photos.length)
  const manquantes = Math.max(0, minimum - photos.length)

  return (
    <section className="visages" aria-label="Reconnaissance faciale">
      <p className="visages-intro">
        Enregistre quelques photos de ton visage : l’IA s’en sert pour te reconnaître et te connecter par Face ID. Elles
        sont stockées de façon privée, visibles par toi seul, et tu peux les supprimer à tout moment.
      </p>

      {!chargement && (
        <div className={`visages-statut${faceIdActif ? ' actif' : ''}`} role="status">
          {faceIdActif ? (
            <>
              <IconCheck width={16} height={16} aria-hidden="true" />
              <span>
                <strong>Face ID activé.</strong> Tu peux te connecter avec ton email et ton visage depuis la page de
                connexion.
              </span>
            </>
          ) : (
            <span>
              <strong>Face ID non activé.</strong>{' '}
              {manquantes > 0
                ? `Encore ${manquantes} photo${manquantes > 1 ? 's' : ''} à ajouter (minimum ${minimum}).`
                : 'Les photos enregistrées ne sont pas exploitables, ajoutes-en de nouvelles.'}
            </span>
          )}
        </div>
      )}

      {!chargement && !guideOuvert && (
        <div className="visages-guide-cta">
          <button type="button" className="btn btn-primary" onClick={() => setGuideOuvert(true)}>
            <IconCamera width={16} height={16} /> {photos.some((p) => p.pose) ? 'Refaire l’enregistrement guidé' : 'Configurer Face ID pas à pas'}
          </button>
          <span>Recommandé : l’IA te guide (de face, à gauche, à droite, en haut, en bas).</span>
        </div>
      )}

      {guideOuvert && (
        <GuideEnrolement
          photos={photos}
          minimum={minimum}
          consentement={consentement}
          onConsentement={setConsentement}
          onChange={charger}
          onFermer={() => setGuideOuvert(false)}
        />
      )}

      {!guideOuvert && (
        <>
      <label className="visages-consentement">
        <input type="checkbox" checked={consentement} onChange={(e) => setConsentement(e.target.checked)} />
        <span>
          J’accepte que mon visage soit enregistré et analysé par une IA pour la reconnaissance faciale. Je peux retirer
          ce consentement en supprimant mes photos.
        </span>
      </label>

      {chargement ? (
        <div className="visages-chargement">
          <span className="spinner" aria-hidden="true" /> Chargement…
        </div>
      ) : (
        <>
          <div className="visages-compteur">
            <strong>
              {photos.length} / {maximum}
            </strong>{' '}
            photos enregistrées
          </div>

          <ul className="visages-grille">
            {photos.map((p) => (
              <Miniature key={p.id} id={p.id} pose={p.pose} desactive={envoi} onSupprimer={() => supprimer(p.id)} />
            ))}
            {Array.from({ length: vides }, (_, i) => (
              <li key={`vide-${i}`} className="visages-photo vide" aria-hidden="true">
                <IconUser width={22} height={22} />
              </li>
            ))}
          </ul>
        </>
      )}

      {camera.ouverte && (
        <div className="visages-camera">
          <CameraVue videoRef={camera.videoRef} />
          <div className="visages-camera-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={envoi || pleine || !consentement}
              onClick={capturer}
            >
              <IconCamera width={16} height={16} /> {envoi ? 'Analyse par l’IA…' : 'Capturer'}
            </button>
            <button type="button" className="btn btn-secondary" onClick={camera.arreter}>
              Fermer la caméra
            </button>
          </div>
          {!consentement && (
            <p className="visages-camera-aide">Coche d’abord la case de consentement (en haut) pour pouvoir capturer.</p>
          )}
        </div>
      )}

      {/* Messages juste sous la caméra et les boutons, là où l'on regarde au moment de capturer. */}
      {erreur && <div className="alert alert-danger">{erreur}</div>}
      {camera.erreur && <div className="alert alert-danger">{camera.erreur}</div>}

      <div className="visages-actions">
        {!camera.ouverte && (
          <button type="button" className="btn btn-primary" disabled={pleine || envoi} onClick={camera.ouvrir}>
            <IconCamera width={16} height={16} /> Utiliser la caméra
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary"
          disabled={pleine || envoi}
          onClick={() => champFichier.current?.click()}
        >
          <IconUpload width={16} height={16} /> Importer une photo
        </button>
        <input
          ref={champFichier}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={async (e) => {
            const fichier = e.target.files?.[0]
            e.target.value = ''
            if (fichier) await envoyer(fichier)
          }}
        />
        {photos.length > 0 && (
          <button type="button" className="visages-lien-danger" onClick={toutSupprimer}>
            Supprimer toutes mes photos
          </button>
        )}
      </div>

      {pleine && <p className="visages-note">Tu as atteint {maximum} photos : supprime-en une pour en ajouter une autre.</p>}

      <ul className="visages-conseils">
        <li>Visage de face, bien éclairé, sans lunettes de soleil ni masque.</li>
        <li>Varie légèrement l’expression et l’angle d’une photo à l’autre.</li>
        <li>Une seule personne par photo : sinon l’IA la refuse.</li>
      </ul>
        </>
      )}
    </section>
  )
}

export default VisagesProfil
