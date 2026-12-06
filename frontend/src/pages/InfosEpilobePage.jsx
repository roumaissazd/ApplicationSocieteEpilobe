import { IconMail, IconMapPin, IconPhone } from '../components/Icons'
import './InfosEpilobePage.css'

const SITE_EPILOBE = 'https://www.epilobe.fr'

function IconHorloge(props) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  )
}

function IconGlobe(props) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18" />
    </svg>
  )
}

// Page « Infos EPILOBE » (lien de la barre du haut) : coordonnées de l'entreprise.
function InfosEpilobePage() {
  return (
    <div className="infos-page">
      <section className="infos-entete">
        <img className="infos-logo" src="/logo-epilobe.png" alt="EPILOBE" />
        <div>
          <h1>EPILOBE</h1>
          <p>Transport accompagné de personnes à mobilité réduite</p>
          <a className="btn btn-primary infos-site" href={SITE_EPILOBE} target="_blank" rel="noreferrer">
            <IconGlobe width={18} height={18} />
            Visiter le site epilobe.fr
          </a>
        </div>
      </section>

      <h2 className="infos-titre">Par téléphone ou par e-mail</h2>

      <div className="infos-grille">
        <div className="infos-carte">
          <span className="infos-icone"><IconPhone width={20} height={20} /></span>
          <span className="infos-libelle">Téléphone</span>
          <a href="tel:+33175730639">01 75 73 06 39</a>
        </div>
        <div className="infos-carte">
          <span className="infos-icone"><IconMail width={20} height={20} /></span>
          <span className="infos-libelle">E-mail</span>
          <a href="mailto:clients@epilobetransport.fr">clients@epilobetransport.fr</a>
        </div>
        <div className="infos-carte">
          <span className="infos-icone"><IconMapPin width={20} height={20} /></span>
          <span className="infos-libelle">Adresse</span>
          <address>
            SARL EPILOBE
            <br />8 allée des Palombes
            <br />77185 Lognes
          </address>
        </div>
        <div className="infos-carte">
          <span className="infos-icone"><IconHorloge /></span>
          <span className="infos-libelle">Bureaux</span>
          <span>
            Du lundi au vendredi
            <br />9h00 – 12h30 et 13h30 – 18h00
          </span>
        </div>
      </div>

      <p className="infos-astreinte">
        Une astreinte téléphonique est assurée pour les transports de nuit, de week-end et de jour férié.
      </p>
    </div>
  )
}

export default InfosEpilobePage
