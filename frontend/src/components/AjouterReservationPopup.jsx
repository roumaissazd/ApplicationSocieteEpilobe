import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { IconX } from './Icons'
import './AjouterReservationPopup.css'

const TYPES_SERVICE = [
  { valeur: '', texte: 'Non précisé' },
  { valeur: 'S', texte: 'Service' },
  { valeur: 'T', texte: 'Transfert' },
  { valeur: 'M', texte: 'Mise à disposition' },
  { valeur: 'V', texte: 'Transport' },
]

function AjouterReservationPopup({ jourParDefaut, onFermer, onCreee }) {
  const [nomClient, setNomClient] = useState('')
  const [telephone, setTelephone] = useState('')
  const [email, setEmail] = useState('')
  const [dateCourse, setDateCourse] = useState(jourParDefaut || '')
  const [heureDebut, setHeureDebut] = useState('')
  const [passagers, setPassagers] = useState('')
  const [priseEnCharge, setPriseEnCharge] = useState('')
  const [destination, setDestination] = useState('')
  const [typeService, setTypeService] = useState('')
  const [typeVehicule, setTypeVehicule] = useState('')
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(null)

  const valide = nomClient.trim() !== '' && dateCourse !== ''

  async function onValider(e) {
    e.preventDefault()
    if (!valide || enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const creee = await api.creerReservation({
        nomClient: nomClient.trim(),
        telephone: telephone.trim() || null,
        email: email.trim() || null,
        dateCourse,
        heureDebut: heureDebut || null,
        passagers: passagers.trim() || null,
        priseEnCharge: priseEnCharge.trim() || null,
        destination: destination.trim() || null,
        typeService: typeService || null,
        typeVehicule: typeVehicule.trim() || null,
      })
      onCreee(creee)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnCours(false)
    }
  }

  return createPortal(
    <div className="ajout-overlay" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <form className="ajout-popup" onSubmit={onValider}>
        <div className="ajout-entete">
          <h3>Ajouter une réservation</h3>
          <button type="button" className="ajout-fermer" onClick={onFermer} aria-label="Fermer">
            <IconX width={16} height={16} />
          </button>
        </div>

        <p className="ajout-note">
          Rejoint directement la file du jour choisi, comme une ligne importée — l'IA pourra lui proposer
          un chauffeur au prochain clic sur « Affecter chauffeur avec IA ».
        </p>

        <div className="ajout-grille">
          <label className="ajout-champ ajout-champ-large">
            <span>Client *</span>
            <input
              type="text"
              value={nomClient}
              onChange={(e) => setNomClient(e.target.value)}
              placeholder="Nom du client"
              autoFocus
              required
            />
          </label>

          <label className="ajout-champ">
            <span>Téléphone</span>
            <input
              type="tel"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
              placeholder="06 12 34 56 78"
            />
          </label>

          <label className="ajout-champ">
            <span>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="client@exemple.com"
            />
          </label>

          <label className="ajout-champ">
            <span>Date *</span>
            <input type="date" value={dateCourse} onChange={(e) => setDateCourse(e.target.value)} required />
          </label>

          <label className="ajout-champ">
            <span>Heure</span>
            <input type="time" value={heureDebut} onChange={(e) => setHeureDebut(e.target.value)} />
          </label>

          <label className="ajout-champ ajout-champ-large">
            <span>Passager(s)</span>
            <input
              type="text"
              value={passagers}
              onChange={(e) => setPassagers(e.target.value)}
              placeholder="Par défaut : le nom du client"
            />
          </label>

          <label className="ajout-champ ajout-champ-large">
            <span>Prise en charge</span>
            <input
              type="text"
              value={priseEnCharge}
              onChange={(e) => setPriseEnCharge(e.target.value)}
              placeholder="Adresse de départ"
            />
          </label>

          <label className="ajout-champ ajout-champ-large">
            <span>Destination</span>
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Adresse d'arrivée"
            />
          </label>

          <label className="ajout-champ">
            <span>Type de service</span>
            <select value={typeService} onChange={(e) => setTypeService(e.target.value)}>
              {TYPES_SERVICE.map((t) => (
                <option key={t.valeur} value={t.valeur}>
                  {t.texte}
                </option>
              ))}
            </select>
          </label>

          <label className="ajout-champ">
            <span>Véhicule demandé</span>
            <input
              type="text"
              value={typeVehicule}
              onChange={(e) => setTypeVehicule(e.target.value)}
              placeholder="ex : RAMPE"
            />
          </label>
        </div>

        {erreur && <div className="alert alert-danger">{erreur}</div>}

        <div className="ajout-actions">
          <button type="button" className="btn btn-secondary" onClick={onFermer}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valide || enCours}>
            {enCours ? 'Ajout…' : 'Ajouter'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

export default AjouterReservationPopup
