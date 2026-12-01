import { createPortal } from 'react-dom'
import { IconCalendar, IconMapPin, IconUser, IconWheelchair, IconX } from './Icons'
import './ReservationDetailPopup.css'

function formatDateLongue(iso) {
  if (!iso) return '-'
  return new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function formatHeure(heure) {
  return heure ? heure.slice(0, 5) : '-'
}

const TITRES = {
  date: 'Date et heure',
  client: 'Client',
  trajet: 'Trajet',
  proposition: "Proposition de l'IA",
}

function ContenuSection({ section, r }) {
  const estPmr = r.typeVehicule?.toLowerCase() === 'rampe'

  if (section === 'date') {
    return (
      <div className="detail-ligne">
        <IconCalendar width={17} height={17} className="detail-icone" aria-hidden="true" />
        <div>
          <div className="detail-valeur">{formatDateLongue(r.dateCourse)}</div>
          <div className="detail-sous-valeur">{formatHeure(r.heureDebut)}</div>
        </div>
      </div>
    )
  }

  if (section === 'client') {
    return (
      <div className="detail-ligne">
        <IconUser width={17} height={17} className="detail-icone" aria-hidden="true" />
        <div>
          <div className="detail-valeur">
            {r.nomClient}
            {estPmr && (
              <IconWheelchair
                width={14}
                height={14}
                className="detail-icone-handicape"
                aria-label="Passager à mobilité réduite (véhicule avec rampe)"
              />
            )}
          </div>
          <div className="detail-sous-valeur">{r.passagers || 'Nombre de passagers non renseigné'}</div>
          {(r.telephone || r.email) && (
            <div className="detail-sous-valeur">{[r.telephone, r.email].filter(Boolean).join(' · ')}</div>
          )}
        </div>
      </div>
    )
  }

  if (section === 'trajet') {
    return (
      <div className="detail-trajet">
        <div className="detail-point">
          <span className="detail-point-rond" aria-hidden="true" />
          <div>
            <div className="detail-point-label">Départ</div>
            <div className="detail-valeur">{r.priseEnCharge || 'Adresse non renseignée'}</div>
          </div>
        </div>
        <span className="detail-point-ligne" aria-hidden="true" />
        <div className="detail-point">
          <IconMapPin width={15} height={15} className="detail-point-pin" aria-hidden="true" />
          <div>
            <div className="detail-point-label">Arrivée</div>
            <div className="detail-valeur">{r.destination || 'Adresse non renseignée'}</div>
          </div>
        </div>
        {r.typeVehicule && (
          <div className="detail-ligne-simple">
            Véhicule demandé : <strong>{r.typeVehicule}</strong>
          </div>
        )}
      </div>
    )
  }

  // section === 'proposition'
  const chauffeur = r.chauffeurFinal || r.chauffeurPropose
  if (chauffeur) {
    return (
      <div>
        <div className="detail-valeur">Chauffeur : {chauffeur}</div>
        {r.raisonIa && <div className="detail-sous-valeur">{r.raisonIa}</div>}
        {r.favorisHistorique && <div className="detail-sous-valeur">Favoris : {r.favorisHistorique}</div>}
        {r.distanceKmPrecedente != null && (
          <div className="detail-sous-valeur">
            ≈ {r.distanceKmPrecedente.toFixed(1)} km depuis la course précédente de ce chauffeur
          </div>
        )}
      </div>
    )
  }
  if (r.statut === 'Importee') return <div className="detail-sous-valeur">Pas encore traité par l'IA.</div>
  if (r.statut === 'Annulé') return <div className="detail-sous-valeur">Annulée — pas de chauffeur nécessaire.</div>
  return <div className="detail-sous-valeur">{r.raisonIa || 'Aucun historique pour ce client.'}</div>
}

function ReservationDetailPopup({ reservation: r, section, onFermer }) {
  return createPortal(
    <div className="detail-overlay" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onFermer()}>
      <div className="detail-popup detail-popup-compact">
        <div className="detail-entete">
          <div>
            <span className="detail-dossier">{TITRES[section]}</span>
            <span className="detail-dossier-secondaire">Dossier {r.dossier}</span>
          </div>
          <button type="button" className="detail-fermer" onClick={onFermer} aria-label="Fermer">
            <IconX width={16} height={16} />
          </button>
        </div>

        <div className="detail-corps">
          <ContenuSection section={section} r={r} />
        </div>
      </div>
    </div>,
    document.body,
  )
}

export default ReservationDetailPopup
