import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { IconX } from './Icons'
import './AjouterChauffeurPopup.css'

const CIVILITES = ['', 'M.', 'Mme', 'Mlle']
const CONTRATS = ['', 'CDD', 'CDI']

const VIDE = {
  civilite: '',
  prenom: '',
  nom: '',
  telephone_mobile: '',
  telephone_fixe: '',
  email: '',
  matricule: '',
  partenaire: '',
  adresse: '',
  code_postal: '',
  ville: '',
  type_contrat: '',
  date_embauche: '',
  collaboration_en_cours: 'Activé',
}

function AjouterChauffeurPopup({ onFermer, onCree }) {
  const [valeurs, setValeurs] = useState(VIDE)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(null)

  function champ(cle, valeur) {
    setValeurs((v) => ({ ...v, [cle]: valeur }))
  }

  const valide = valeurs.nom.trim() !== '' && valeurs.prenom.trim() !== ''

  async function onValider(e) {
    e.preventDefault()
    if (!valide || enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const cree = await api.creerChauffeurDossier({ ...valeurs, nom: valeurs.nom.trim(), prenom: valeurs.prenom.trim() })
      onCree(cree)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnCours(false)
    }
  }

  return createPortal(
    <div className="ajout-chauffeur-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <form className="ajout-chauffeur-popup" onSubmit={onValider}>
        <div className="ajout-chauffeur-entete">
          <h3>Ajouter un chauffeur</h3>
          <button type="button" className="ajout-chauffeur-fermer" onClick={onFermer} aria-label="Fermer">
            <IconX width={16} height={16} />
          </button>
        </div>

        <div className="ajout-chauffeur-grille">
          <label className="ajout-chauffeur-champ">
            <span>Civilité</span>
            <select value={valeurs.civilite} onChange={(e) => champ('civilite', e.target.value)}>
              {CIVILITES.map((c) => (
                <option key={c} value={c}>
                  {c || 'Non précisé'}
                </option>
              ))}
            </select>
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Prénom *</span>
            <input type="text" value={valeurs.prenom} onChange={(e) => champ('prenom', e.target.value)} required />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Nom *</span>
            <input type="text" value={valeurs.nom} onChange={(e) => champ('nom', e.target.value)} required />
          </label>

          <label className="ajout-chauffeur-champ">
            <span>Téléphone mobile</span>
            <input type="tel" value={valeurs.telephone_mobile} onChange={(e) => champ('telephone_mobile', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Téléphone fixe</span>
            <input type="tel" value={valeurs.telephone_fixe} onChange={(e) => champ('telephone_fixe', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Email</span>
            <input type="email" value={valeurs.email} onChange={(e) => champ('email', e.target.value)} />
          </label>

          <label className="ajout-chauffeur-champ">
            <span>Adresse</span>
            <input type="text" value={valeurs.adresse} onChange={(e) => champ('adresse', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Code postal</span>
            <input type="text" value={valeurs.code_postal} onChange={(e) => champ('code_postal', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Ville</span>
            <input type="text" value={valeurs.ville} onChange={(e) => champ('ville', e.target.value)} />
          </label>

          <label className="ajout-chauffeur-champ">
            <span>Matricule</span>
            <input type="text" value={valeurs.matricule} onChange={(e) => champ('matricule', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Partenaire</span>
            <input type="text" value={valeurs.partenaire} onChange={(e) => champ('partenaire', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Type de contrat</span>
            <select value={valeurs.type_contrat} onChange={(e) => champ('type_contrat', e.target.value)}>
              {CONTRATS.map((c) => (
                <option key={c} value={c}>
                  {c || 'Non précisé'}
                </option>
              ))}
            </select>
          </label>

          <label className="ajout-chauffeur-champ">
            <span>Date d'embauche</span>
            <input type="date" value={valeurs.date_embauche} onChange={(e) => champ('date_embauche', e.target.value)} />
          </label>
          <label className="ajout-chauffeur-champ">
            <span>Collaboration</span>
            <select
              value={valeurs.collaboration_en_cours}
              onChange={(e) => champ('collaboration_en_cours', e.target.value)}
            >
              <option value="Activé">Activé</option>
              <option value="Désactivé">Désactivé</option>
            </select>
          </label>
        </div>

        {erreur && <div className="alert alert-danger">{erreur}</div>}

        <div className="ajout-chauffeur-actions">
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

export default AjouterChauffeurPopup
