import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { IconX } from './Icons'
import './AjouterClientPopup.css'

const TYPES_COMPTE = ['', 'Prospect', 'En compte', 'Bloqué']

const VIDE = {
  nom_client: '',
  tel_fixe: '',
  email: '',
  fonction: '',
  type_compte: '',
  categorie: '',
  groupe: '',
  partenaire: '',
  exporte_comptabilite: '',
}

function AjouterClientPopup({ onFermer, onCree }) {
  const [valeurs, setValeurs] = useState(VIDE)
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(null)

  function champ(cle, valeur) {
    setValeurs((v) => ({ ...v, [cle]: valeur }))
  }

  const valide = valeurs.nom_client.trim() !== ''

  async function onValider(e) {
    e.preventDefault()
    if (!valide || enCours) return
    setEnCours(true)
    setErreur(null)
    try {
      const cree = await api.creerClient({ ...valeurs, nom_client: valeurs.nom_client.trim() })
      onCree(cree)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnCours(false)
    }
  }

  return createPortal(
    <div className="ajout-client-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <form className="ajout-client-popup" onSubmit={onValider}>
        <div className="ajout-client-entete">
          <h3>Ajouter un client</h3>
          <button type="button" className="ajout-client-fermer" onClick={onFermer} aria-label="Fermer">
            <IconX width={16} height={16} />
          </button>
        </div>

        <div className="ajout-client-grille">
          <label className="ajout-client-champ">
            <span>Nom *</span>
            <input type="text" value={valeurs.nom_client} onChange={(e) => champ('nom_client', e.target.value)} required />
          </label>
          <label className="ajout-client-champ">
            <span>Téléphone</span>
            <input type="tel" value={valeurs.tel_fixe} onChange={(e) => champ('tel_fixe', e.target.value)} />
          </label>
          <label className="ajout-client-champ">
            <span>Email</span>
            <input type="email" value={valeurs.email} onChange={(e) => champ('email', e.target.value)} />
          </label>

          <label className="ajout-client-champ">
            <span>Fonction</span>
            <input type="text" value={valeurs.fonction} onChange={(e) => champ('fonction', e.target.value)} />
          </label>
          <label className="ajout-client-champ">
            <span>Type de compte</span>
            <select value={valeurs.type_compte} onChange={(e) => champ('type_compte', e.target.value)}>
              {TYPES_COMPTE.map((t) => (
                <option key={t} value={t}>
                  {t || 'Non précisé'}
                </option>
              ))}
            </select>
          </label>
          <label className="ajout-client-champ">
            <span>Catégorie</span>
            <input type="text" value={valeurs.categorie} onChange={(e) => champ('categorie', e.target.value)} />
          </label>

          <label className="ajout-client-champ">
            <span>Groupe</span>
            <input type="text" value={valeurs.groupe} onChange={(e) => champ('groupe', e.target.value)} />
          </label>
          <label className="ajout-client-champ">
            <span>Partenaire</span>
            <input type="text" value={valeurs.partenaire} onChange={(e) => champ('partenaire', e.target.value)} />
          </label>
          <label className="ajout-client-champ">
            <span>Exporté en comptabilité</span>
            <input
              type="text"
              value={valeurs.exporte_comptabilite}
              onChange={(e) => champ('exporte_comptabilite', e.target.value)}
            />
          </label>
        </div>

        {erreur && <div className="alert alert-danger">{erreur}</div>}

        <div className="ajout-client-actions">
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

export default AjouterClientPopup
