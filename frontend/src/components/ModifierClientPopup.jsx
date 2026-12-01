import { useState } from 'react'
import { createPortal } from 'react-dom'
import { api } from '../api'
import { IconX } from './Icons'
import './ModifierClientPopup.css'

const TYPES_COMPTE = ['Prospect', 'En compte', 'Bloqué']

function ModifierClientPopup({ client, onFermer, onModifie }) {
  const [valeurs, setValeurs] = useState({
    nom_client: client.nom_client || '',
    fonction: client.fonction || '',
    email: client.email || '',
    tel_fixe: client.tel_fixe || '',
    type_compte: client.type_compte || '',
    categorie: client.categorie || '',
    groupe: client.groupe || '',
    partenaire: client.partenaire || '',
    exporte_comptabilite: client.exporte_comptabilite || '',
  })
  const [enCours, setEnCours] = useState(false)
  const [erreur, setErreur] = useState(null)

  function champ(cle, valeur) {
    setValeurs((v) => ({ ...v, [cle]: valeur }))
  }

  async function onValider(e) {
    e.preventDefault()
    const nom = valeurs.nom_client.trim()
    if (!nom || enCours) return
    setEnCours(true)
    setErreur(null)
    const modifie = { id_client: client.id_client, ...valeurs, nom_client: nom }
    try {
      // PUT /api/Clients/{id} renvoie 204 (pas de corps) : on a déjà tout ce qu'il faut localement,
      // pas besoin d'attendre quoi que ce soit en retour.
      await api.updateClient(client.id_client, modifie)
      onModifie(modifie)
    } catch (err) {
      setErreur(err.message)
    } finally {
      setEnCours(false)
    }
  }

  return createPortal(
    <div className="modif-client-overlay" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <form className="modif-client-popup" onSubmit={onValider}>
        <div className="modif-client-entete">
          <h3>Modifier le client</h3>
          <button type="button" className="modif-client-fermer" onClick={onFermer} aria-label="Fermer">
            <IconX width={16} height={16} />
          </button>
        </div>

        <div className="modif-client-grille">
          <label className="modif-client-champ modif-client-champ-large">
            <span>Nom *</span>
            <input
              type="text"
              value={valeurs.nom_client}
              onChange={(e) => champ('nom_client', e.target.value)}
              autoFocus
              required
            />
          </label>

          <label className="modif-client-champ">
            <span>Téléphone</span>
            <input type="tel" value={valeurs.tel_fixe} onChange={(e) => champ('tel_fixe', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Email</span>
            <input type="email" value={valeurs.email} onChange={(e) => champ('email', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Fonction</span>
            <input type="text" value={valeurs.fonction} onChange={(e) => champ('fonction', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Type de compte</span>
            <select value={valeurs.type_compte} onChange={(e) => champ('type_compte', e.target.value)}>
              <option value="">Non précisé</option>
              {TYPES_COMPTE.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="modif-client-champ">
            <span>Catégorie</span>
            <input type="text" value={valeurs.categorie} onChange={(e) => champ('categorie', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Groupe</span>
            <input type="text" value={valeurs.groupe} onChange={(e) => champ('groupe', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Partenaire</span>
            <input type="text" value={valeurs.partenaire} onChange={(e) => champ('partenaire', e.target.value)} />
          </label>

          <label className="modif-client-champ">
            <span>Exporté en comptabilité</span>
            <input
              type="text"
              value={valeurs.exporte_comptabilite}
              onChange={(e) => champ('exporte_comptabilite', e.target.value)}
            />
          </label>
        </div>

        {erreur && <div className="alert alert-danger">{erreur}</div>}

        <div className="modif-client-actions">
          <button type="button" className="btn btn-secondary" onClick={onFermer}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={!valeurs.nom_client.trim() || enCours}>
            {enCours ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </form>
    </div>,
    document.body,
  )
}

export default ModifierClientPopup
