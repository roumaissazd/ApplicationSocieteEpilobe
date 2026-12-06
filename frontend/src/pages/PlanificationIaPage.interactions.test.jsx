import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import PlanificationIaPage from './PlanificationIaPage'
import { api } from '../api'

vi.mock('../api', () => ({
  api: {
    getReservationsStats: vi.fn(),
    getChauffeurDossiers: vi.fn(),
    getReservations: vi.fn(),
    notifierChauffeur: vi.fn(),
    notifierClient: vi.fn(),
    affecterReservationsAvecIa: vi.fn(),
    importerReservationsCsv: vi.fn(),
    validerReservationsDuJour: vi.fn(),
    updateReservation: vi.fn(),
    supprimerReservation: vi.fn(),
  },
}))

// La recherche globale vient du contexte : une variable modifiable par test suffit.
let rechercheCourante = ''
vi.mock('../context/SearchContext', () => ({ usePageSearch: () => rechercheCourante }))

// Les popups ont leurs propres tests : ici on vérifie seulement que la page les ouvre, leur
// passe les bonnes données et réagit à leur fermeture.
vi.mock('../components/TraceChauffeursPopup', () => ({
  default: ({ jour, onFermer }) => (
    <div role="dialog" aria-label="Tracé">
      Tracé du {jour}
      <button onClick={onFermer}>Fermer le tracé</button>
    </div>
  ),
}))
vi.mock('../components/ReservationDetailPopup', () => ({
  default: ({ reservation, section, onFermer }) => (
    <div role="dialog" aria-label="Détail">
      Détail {reservation.dossier} / {section}
      <button onClick={onFermer}>Fermer le détail</button>
    </div>
  ),
}))
vi.mock('../components/AjouterReservationPopup', () => ({
  default: ({ jourParDefaut, onFermer, onCreee }) => (
    <div role="dialog" aria-label="Ajout">
      Ajout pour le {jourParDefaut}
      <button onClick={onFermer}>Annuler l'ajout</button>
      <button onClick={() => onCreee({ dateCourse: '2026-01-14' })}>Créer la réservation</button>
    </div>
  ),
}))

const STATS = {
  importee: 2,
  proposee: 1,
  nouveauClient: 0,
  validee: 0,
  annulee: 0,
  dateMin: '2026-01-14',
  dateMax: '2026-01-16',
}

const CHAUFFEURS = [
  { id_dossier: 3, prenom: 'Ali', nom: 'Ben' },
  { id_dossier: 7, prenom: 'Karim', nom: 'Zidane' },
]

function reservation(overrides = {}) {
  return {
    idReservation: 1,
    dossier: '12345',
    nomClient: 'Client Test',
    telephone: null,
    email: null,
    passagers: 'Passager Test',
    dateCourse: '2026-01-16',
    heureDebut: '08:30:00',
    priseEnCharge: '1 rue de la Paix',
    destination: 'Aéroport CDG',
    statut: 'Proposee',
    chauffeurPropose: 'Karim Zidane',
    idDossierPropose: 7,
    nombreCoursesHistorique: 3,
    raisonIa: 'Chauffeur habituel',
    favorisHistorique: null,
    chauffeurFinal: 'Karim Zidane',
    idDossierFinal: 7,
    typeVehicule: null,
    distanceKmPrecedente: null,
    typeService: null,
    ...overrides,
  }
}

function afficher() {
  return render(
    <MemoryRouter>
      <PlanificationIaPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  rechercheCourante = ''
  api.getReservationsStats.mockResolvedValue({ ...STATS })
  api.getChauffeurDossiers.mockResolvedValue(CHAUFFEURS)
  api.getReservations.mockResolvedValue({ items: [], total: 0 })
})

describe('PlanificationIaPage — popup des étapes', () => {
  it("affiche les 4 étapes et se ferme par Échap, par la croix et par un clic sur le fond", async () => {
    const user = userEvent.setup()
    afficher()

    await user.click(screen.getByRole('button', { name: /Étapes/ }))
    expect(screen.getByText('Les étapes de la planification')).toBeInTheDocument()
    expect(screen.getByText(/1\. Importer les réservations/, { selector: 'h4' })).toBeInTheDocument()
    expect(screen.getByText(/4\. Valider/, { selector: 'h4' })).toBeInTheDocument()
    expect(screen.getByText('Facultatif')).toBeInTheDocument()

    // Une autre touche ne ferme pas la popup.
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.getByText('Les étapes de la planification')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByText('Les étapes de la planification')).toBeNull()

    await user.click(screen.getByRole('button', { name: /Étapes/ }))
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByText('Les étapes de la planification')).toBeNull()

    await user.click(screen.getByRole('button', { name: /Étapes/ }))
    // Un clic dans la popup elle-même ne la ferme pas, seul le fond la ferme.
    fireEvent.mouseDown(screen.getByText('Les étapes de la planification'))
    expect(screen.getByText('Les étapes de la planification')).toBeInTheDocument()
    fireEvent.mouseDown(document.querySelector('.ia-etapes-overlay'))
    expect(screen.queryByText('Les étapes de la planification')).toBeNull()
  })
})

describe('PlanificationIaPage — import du CSV', () => {
  function champFichier(container) {
    return container.querySelector('input[type="file"]')
  }

  it('refuse un fichier qui n’est pas un CSV', async () => {
    const { container } = afficher()
    fireEvent.change(champFichier(container), { target: { files: [new File(['x'], 'notes.txt')] } })
    expect(await screen.findByText('Seuls les fichiers .csv sont acceptés.')).toBeInTheDocument()
    expect(screen.getByText('notes.txt')).toBeInTheDocument()
    expect(api.importerReservationsCsv).not.toHaveBeenCalled()
  })

  it('refuse un fichier trop volumineux', async () => {
    const { container } = afficher()
    const gros = new File(['x'], 'enorme.csv')
    Object.defineProperty(gros, 'size', { value: 151 * 1024 * 1024 })
    fireEvent.change(champFichier(container), { target: { files: [gros] } })
    expect(await screen.findByText('Fichier trop volumineux (150 Mo max).')).toBeInTheDocument()
    expect(api.importerReservationsCsv).not.toHaveBeenCalled()
  })

  it("ignore un changement sans fichier", async () => {
    const { container } = afficher()
    fireEvent.change(champFichier(container), { target: { files: [] } })
    await waitFor(() => expect(api.getReservations).toHaveBeenCalled())
    expect(api.importerReservationsCsv).not.toHaveBeenCalled()
  })

  it("importe un CSV et affiche le bilan complet, puis recharge le dernier jour", async () => {
    api.importerReservationsCsv.mockResolvedValue({
      ajoutees: 12,
      archiveesHistorique: 3,
      dejaDansHistorique: 2,
      ignorees: 1,
    })
    const { container } = afficher()
    await screen.findByText('Aucune réservation ce jour-là.')
    const fichier = new File(['a;b'], 'reservations.csv')

    fireEvent.change(champFichier(container), { target: { files: [fichier] } })

    const bilan = await screen.findByText(/réservation\(s\)\s+ajoutée\(s\) à planifier/)
    expect(bilan).toHaveTextContent('12 réservation(s)')
    expect(bilan).toHaveTextContent("3 déjà passée(s) et classée(s) automatiquement dans l'historique")
    expect(bilan).toHaveTextContent("2 déjà dans l'historique (ignorée(s))")
    expect(bilan).toHaveTextContent('1 ligne(s) ignorée(s)')
    expect(api.importerReservationsCsv).toHaveBeenCalledWith(fichier)
    // Statistiques rechargées après l'import (montage + import).
    await waitFor(() => expect(api.getReservationsStats).toHaveBeenCalledTimes(2))
  })

  it('affiche un bilan court quand rien n’a été archivé ni ignoré', async () => {
    api.importerReservationsCsv.mockResolvedValue({ ajoutees: 4, archiveesHistorique: 0, dejaDansHistorique: 0, ignorees: 0 })
    const { container } = afficher()
    fireEvent.change(champFichier(container), { target: { files: [new File(['a'], 'r.csv')] } })
    const bilan = await screen.findByText(/ajoutée\(s\) à planifier/)
    expect(bilan).not.toHaveTextContent('historique')
    expect(bilan).not.toHaveTextContent('ignorée')
  })

  it("affiche l'erreur renvoyée par l'API", async () => {
    api.importerReservationsCsv.mockRejectedValue(new Error('Colonne Dossier manquante'))
    const { container } = afficher()
    fireEvent.change(champFichier(container), { target: { files: [new File(['a'], 'r.csv')] } })
    expect(await screen.findByText('Colonne Dossier manquante')).toBeInTheDocument()
  })

  it('accepte un fichier glissé-déposé dans la zone', async () => {
    api.importerReservationsCsv.mockResolvedValue({ ajoutees: 1, archiveesHistorique: 0, dejaDansHistorique: 0, ignorees: 0 })
    afficher()
    const zone = screen.getByText('Glisse le CSV de réservations ici').closest('.ia-dropzone')
    const fichier = new File(['a'], 'depose.csv')

    fireEvent.dragOver(zone)
    fireEvent.drop(zone, { dataTransfer: { files: [fichier] } })

    await waitFor(() => expect(api.importerReservationsCsv).toHaveBeenCalledWith(fichier))
  })

  it('ouvre le sélecteur de fichiers avec le bouton Parcourir', async () => {
    const user = userEvent.setup()
    const { container } = afficher()
    const clic = vi.spyOn(champFichier(container), 'click')
    await user.click(screen.getByRole('button', { name: 'Parcourir…' }))
    expect(clic).toHaveBeenCalled()
  })
})

describe("PlanificationIaPage — affectation par l'IA et gain", () => {
  async function affecter(resultat) {
    const user = userEvent.setup()
    api.affecterReservationsAvecIa.mockResolvedValue(resultat)
    afficher()
    await user.click(await screen.findByRole('button', { name: /Affecter chauffeur avec IA \(2\)/ }))
    await user.click(await screen.findByRole('button', { name: "Gain apporté par l'optimisation IA" }))
    return user
  }

  it('affiche un gain positif en km à vide économisés', async () => {
    const user = await affecter({ kmTotalOptimise: 70.4, kmTotalNaif: 100.2, gainPourcentage: 30 })
    expect(screen.getByText("Gain apporté par l'IA")).toBeInTheDocument()
    expect(screen.getByText('-30 %')).toBeInTheDocument()
    expect(screen.getByText('de trajets à vide en moins')).toBeInTheDocument()
    expect(screen.getByText(/70 km à vide avec l'IA, contre/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByText("Gain apporté par l'IA")).toBeNull()
  })

  it('affiche un gain négatif comme des trajets à vide en plus', async () => {
    await affecter({ kmTotalOptimise: 110, kmTotalNaif: 100, gainPourcentage: -10 })
    expect(screen.getByText('+10 %')).toBeInTheDocument()
    expect(screen.getByText('de trajets à vide en plus')).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByText("Gain apporté par l'IA")).toBeNull()
  })

  it("explique qu'il n'y a pas assez de données quand la référence naïve vaut 0 km", async () => {
    await affecter({ kmTotalOptimise: 0, kmTotalNaif: 0, gainPourcentage: 0 })
    expect(screen.getByText('pas assez de données pour mesurer un gain')).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByText('pas assez de données pour mesurer un gain'))
    expect(screen.getByText("Gain apporté par l'IA")).toBeInTheDocument()
    fireEvent.mouseDown(document.querySelector('.ia-gain-overlay'))
    expect(screen.queryByText("Gain apporté par l'IA")).toBeNull()
  })

  it("affiche l'erreur si le service IA est indisponible", async () => {
    const user = userEvent.setup()
    api.affecterReservationsAvecIa.mockRejectedValue(new Error('Le service IA de planification est indisponible.'))
    afficher()
    await user.click(await screen.findByRole('button', { name: /Affecter chauffeur avec IA/ }))
    expect(await screen.findByText('Le service IA de planification est indisponible.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: "Gain apporté par l'optimisation IA" })).toBeNull()
  })
})

describe('PlanificationIaPage — navigation par jour et recherche', () => {
  it('passe au jour précédent, au jour suivant et revient au dernier jour de données', async () => {
    const user = userEvent.setup()
    afficher()
    await waitFor(() =>
      expect(api.getReservations).toHaveBeenCalledWith(expect.objectContaining({ dateDebut: '2026-01-16' })),
    )
    // Dernier jour : impossible d'aller plus loin.
    expect(screen.getByRole('button', { name: 'Jour suivant' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Dernier jour de données' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Jour précédent' }))
    await waitFor(() =>
      expect(api.getReservations).toHaveBeenCalledWith(expect.objectContaining({ dateDebut: '2026-01-15', dateFin: '2026-01-15' })),
    )

    await user.click(screen.getByRole('button', { name: 'Jour précédent' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Jour précédent' })).toBeDisabled())

    await user.click(screen.getByRole('button', { name: 'Jour suivant' }))
    await waitFor(() => expect(screen.getByLabelText('Choisir un jour')).toHaveValue('2026-01-15'))

    await user.click(screen.getByRole('button', { name: 'Dernier jour de données' }))
    await waitFor(() => expect(screen.getByLabelText('Choisir un jour')).toHaveValue('2026-01-16'))
  })

  it('change de jour avec le champ date et ignore une valeur vide', async () => {
    afficher()
    const champ = await screen.findByLabelText('Choisir un jour')
    await waitFor(() => expect(champ).toHaveValue('2026-01-16'))

    fireEvent.change(champ, { target: { value: '2026-01-14' } })
    await waitFor(() =>
      expect(api.getReservations).toHaveBeenCalledWith(expect.objectContaining({ dateDebut: '2026-01-14' })),
    )
    fireEvent.change(champ, { target: { value: '' } })
    expect(champ).toHaveValue('2026-01-14')
  })

  it('cherche dans toutes les réservations quand une recherche est saisie', async () => {
    rechercheCourante = 'Dupont'
    afficher()
    await waitFor(() =>
      expect(api.getReservations).toHaveBeenCalledWith({ search: 'Dupont', page: 1, pageSize: 50 }),
    )
    expect(await screen.findByText('Aucune réservation trouvée pour cette recherche.')).toBeInTheDocument()
    expect(screen.getByText(/Recherche « Dupont »/)).toBeInTheDocument()
    expect(screen.getByLabelText('Choisir un jour')).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Valider toutes les réservations/ })).toBeNull()
  })

  it("indique qu'aucune réservation n'a encore été importée", async () => {
    api.getReservationsStats.mockResolvedValue({ ...STATS, importee: 0, dateMin: null, dateMax: null })
    afficher()
    expect(await screen.findByText('Aucune réservation importée pour le moment.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Affecter chauffeur avec IA/ })).toBeDisabled()
    expect(api.getReservations).not.toHaveBeenCalled()
  })

  it('affiche les erreurs de chargement', async () => {
    api.getReservationsStats.mockRejectedValue(new Error('API injoignable'))
    afficher()
    expect(await screen.findByText('API injoignable')).toBeInTheDocument()
  })

  it('affiche une erreur si la liste des réservations ne se charge pas', async () => {
    api.getReservations.mockRejectedValue(new Error('Erreur de liste'))
    afficher()
    expect(await screen.findByText('Erreur de liste')).toBeInTheDocument()
  })
})

const LIGNES_VARIEES = [
  reservation({
    idReservation: 1,
    dossier: 'D1',
    typeService: 'S',
    typeVehicule: 'Rampe',
    favorisHistorique: 'Karim Zidane (3)',
    distanceKmPrecedente: 4.26,
  }),
  reservation({ idReservation: 2, dossier: 'D2', statut: 'Importee', chauffeurPropose: null, chauffeurFinal: null, idDossierFinal: null }),
  reservation({ idReservation: 3, dossier: 'D3', statut: 'Annulé', chauffeurPropose: null }),
  reservation({ idReservation: 4, dossier: 'D4', statut: 'Chauffeur OK', chauffeurPropose: null }),
  reservation({ idReservation: 5, dossier: 'D5', statut: 'NouveauClient', chauffeurPropose: null, raisonIa: null }),
  reservation({ idReservation: 6, dossier: 'D6', statut: 'NouveauClient', chauffeurPropose: null, raisonIa: 'Nouveau client' }),
]

describe('PlanificationIaPage — affichage des lignes', () => {
  it('affiche chaque cas de la colonne « Proposition IA »', async () => {
    api.getReservations.mockResolvedValue({
      items: LIGNES_VARIEES,
      total: 6,
    })
    afficher()

    expect(await screen.findByText('D1')).toBeInTheDocument()
    expect(screen.getByTitle('Service')).toHaveTextContent('S')
    expect(screen.getByLabelText('Passager à mobilité réduite (véhicule avec rampe)')).toBeInTheDocument()
    expect(screen.getByText('Véhicule : Rampe')).toBeInTheDocument()
    expect(screen.getByText('Favoris : Karim Zidane (3)')).toBeInTheDocument()
    expect(screen.getByText(/≈ 4\.3 km de la course précédente/)).toBeInTheDocument()
    expect(screen.getByText('Pas encore traité')).toBeInTheDocument()
    expect(screen.getByText('Annulée — pas de chauffeur nécessaire')).toBeInTheDocument()
    expect(screen.getByText('Déjà réglé côté Wayplan — pas de chauffeur nécessaire')).toBeInTheDocument()
    expect(screen.getByText('Chauffeur OK')).toBeInTheDocument()
    expect(screen.getByText('Aucun historique pour ce client')).toBeInTheDocument()
    expect(screen.getByText('Nouveau client', { selector: '.ia-pas-historique' })).toBeInTheDocument()
    expect(screen.getByText('6 réservation(s)')).toBeInTheDocument()
  })

  it('ouvre le détail de la bonne section au clic sur chaque cellule', async () => {
    const user = userEvent.setup()
    api.getReservations.mockResolvedValue({ items: LIGNES_VARIEES, total: LIGNES_VARIEES.length })
    afficher()
    await screen.findByText('D1')

    const ligne = (dossier) => screen.getByText(dossier).closest('tr')
    const ouvrir = async (dossier, titre, section) => {
      await user.click(within(ligne(dossier)).getAllByRole('button').find((b) => b.title === titre || b.textContent.includes(titre)))
      expect(screen.getByRole('dialog', { name: 'Détail' })).toHaveTextContent(`Détail ${dossier} / ${section}`)
      await user.click(screen.getByRole('button', { name: 'Fermer le détail' }))
    }
    await ouvrir('D1', "Voir la date et l'heure en détail", 'date')
    await ouvrir('D1', 'Voir le client en détail', 'client')
    await ouvrir('D1', 'Voir le trajet en détail', 'trajet')
    await ouvrir('D1', "Voir la proposition de l'IA en détail", 'proposition')
    await ouvrir('D2', 'Pas encore traité', 'proposition')
    await ouvrir('D3', 'Annulée — pas de chauffeur nécessaire', 'proposition')
    await ouvrir('D4', 'Déjà réglé côté Wayplan', 'proposition')
    await ouvrir('D5', 'Aucun historique pour ce client', 'proposition')
    expect(screen.queryByRole('dialog', { name: 'Détail' })).toBeNull()
  }, 20000)

  it('affiche « - » pour une date, une heure et un trajet manquants', async () => {
    api.getReservations.mockResolvedValue({
      items: [reservation({ dateCourse: null, heureDebut: null, priseEnCharge: null, destination: null })],
      total: 1,
    })
    afficher()
    expect(await screen.findByText('- → -')).toBeInTheDocument()
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(2)
  })
})

// Le tableau a aussi le menu « lignes par page » de la pagination : on cible le menu des chauffeurs.
const menuChauffeur = () => document.querySelector('select.ia-select')

describe('PlanificationIaPage — choix du chauffeur et validation', () => {
  async function afficherAvec(items) {
    api.getReservations.mockResolvedValue({ items, total: items.length })
    afficher()
    await screen.findByText(items[0].dossier)
  }

  it('change le chauffeur avec le menu déroulant puis le referme', async () => {
    const user = userEvent.setup()
    api.updateReservation.mockResolvedValue(reservation({ chauffeurFinal: 'Ali Ben', idDossierFinal: 3 }))
    await afficherAvec([reservation()])

    await user.click(screen.getByRole('button', { name: 'Karim Zidane' }))
    const menu = menuChauffeur()
    expect(within(menu).getAllByRole('option').map((o) => o.textContent)).toEqual([
      '— Choisir un chauffeur —',
      'Ali Ben',
      'Karim Zidane',
    ])

    await user.selectOptions(menu, 'Ali Ben')

    expect(api.updateReservation).toHaveBeenCalledWith(1, { chauffeurFinal: 'Ali Ben', idDossierFinal: 3, valider: false })
    expect(await screen.findByRole('button', { name: 'Ali Ben' })).toBeInTheDocument()
  })

  it("garde le chauffeur proposé par l'IA même s'il n'est plus dans la liste", async () => {
    const user = userEvent.setup()
    await afficherAvec([reservation({ chauffeurFinal: 'Ancien Chauffeur', idDossierFinal: 99 })])

    await user.click(screen.getByRole('button', { name: 'Ancien Chauffeur' }))
    expect(screen.getByRole('option', { name: 'Ancien Chauffeur (proposé, pas dans la liste)' })).toBeDisabled()

    fireEvent.blur(menuChauffeur())
    expect(document.querySelector('select.ia-select')).toBeNull()
  })

  it('peut retirer le chauffeur affecté', async () => {
    const user = userEvent.setup()
    api.updateReservation.mockResolvedValue(reservation({ chauffeurFinal: null, idDossierFinal: null }))
    await afficherAvec([reservation()])

    await user.click(screen.getByRole('button', { name: 'Karim Zidane' }))
    await user.selectOptions(menuChauffeur(), '— Choisir un chauffeur —')

    expect(api.updateReservation).toHaveBeenCalledWith(1, { chauffeurFinal: null, idDossierFinal: null, valider: false })
    expect(await screen.findByRole('button', { name: '— Choisir un chauffeur —' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeDisabled()
  })

  it('valide une réservation puis recharge les statistiques', async () => {
    const user = userEvent.setup()
    api.updateReservation.mockResolvedValue(reservation({ statut: 'Validee' }))
    await afficherAvec([reservation()])

    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(api.updateReservation).toHaveBeenCalledWith(1, { chauffeurFinal: 'Karim Zidane', idDossierFinal: 7, valider: true })
    expect(await screen.findByText('Validée', { selector: '.ia-valide' })).toBeInTheDocument()
    await waitFor(() => expect(api.getReservationsStats).toHaveBeenCalledTimes(2))
  })

  it('rouvre une réservation validée avec le bouton Modifier', async () => {
    const user = userEvent.setup()
    api.updateReservation.mockResolvedValue(reservation({ statut: 'Proposee' }))
    await afficherAvec([reservation({ statut: 'Validee' })])

    await user.click(screen.getByRole('button', { name: 'Modifier cette affectation' }))

    expect(api.updateReservation).toHaveBeenCalledWith(1, { chauffeurFinal: 'Karim Zidane', idDossierFinal: 7, valider: false })
    expect(await screen.findByRole('button', { name: 'Valider' })).toBeInTheDocument()
  })

  it("affiche l'erreur si l'enregistrement échoue", async () => {
    const user = userEvent.setup()
    api.updateReservation.mockRejectedValue(new Error('Chauffeur obligatoire pour valider'))
    await afficherAvec([reservation()])

    await user.click(screen.getByRole('button', { name: 'Valider' }))

    expect(await screen.findByText('Chauffeur obligatoire pour valider')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Valider' })).toBeEnabled()
  })
})

describe('PlanificationIaPage — suppression et emails', () => {
  async function afficherUne(overrides = {}) {
    api.getReservations.mockResolvedValue({ items: [reservation(overrides)], total: 1 })
    afficher()
    await screen.findByText('12345')
  }

  it('supprime une réservation après confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.supprimerReservation.mockResolvedValue()
    await afficherUne()

    await user.click(screen.getByRole('button', { name: 'Supprimer cette réservation' }))

    expect(api.supprimerReservation).toHaveBeenCalledWith(1)
    await waitFor(() => expect(screen.queryByText('12345')).toBeNull())
    expect(screen.getByText('0 réservation(s)')).toBeInTheDocument()
  })

  it('ne supprime rien si la confirmation est refusée', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    await afficherUne()

    await user.click(screen.getByRole('button', { name: 'Supprimer cette réservation' }))

    expect(api.supprimerReservation).not.toHaveBeenCalled()
    expect(screen.getByText('12345')).toBeInTheDocument()
  })

  it("affiche l'erreur si la suppression échoue et garde la ligne", async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    api.supprimerReservation.mockRejectedValue(new Error('Suppression impossible'))
    await afficherUne()

    await user.click(screen.getByRole('button', { name: 'Supprimer cette réservation' }))

    expect(await screen.findByText('Suppression impossible')).toBeInTheDocument()
    expect(screen.getByText('12345')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Supprimer cette réservation' })).toBeEnabled()
  })

  it("affiche une coche après l'envoi au chauffeur, puis la retire", async () => {
    api.notifierChauffeur.mockResolvedValue()
    await afficherUne()
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const bouton = screen.getByRole('button', { name: /envoyer la course au chauffeur par email/i })
      const iconeAvant = bouton.innerHTML
      fireEvent.click(bouton)
      await waitFor(() => expect(bouton.innerHTML).not.toBe(iconeAvant))
      await vi.advanceTimersByTimeAsync(2100)
      await waitFor(() => expect(bouton.innerHTML).toBe(iconeAvant))
    } finally {
      vi.useRealTimers()
    }
  })

  it("affiche l'erreur si l'email ne part pas", async () => {
    const user = userEvent.setup()
    api.notifierClient.mockRejectedValue(new Error('SMTP indisponible'))
    await afficherUne({ email: 'client@example.fr' })

    await user.click(screen.getByRole('button', { name: /envoyer la confirmation au client par email/i }))

    expect(await screen.findByText('SMTP indisponible')).toBeInTheDocument()
  })

  it('explique pourquoi les emails sont désactivés sans chauffeur', async () => {
    await afficherUne({ chauffeurFinal: null, idDossierFinal: null })
    expect(screen.getByRole('button', { name: /envoyer la course au chauffeur/i })).toHaveAttribute(
      'title',
      'Affecte un chauffeur avant de lui envoyer sa course par email',
    )
    expect(screen.getByRole('button', { name: /envoyer la confirmation au client/i })).toHaveAttribute(
      'title',
      'Affecte un chauffeur avant de confirmer au client',
    )
  })
})

describe('PlanificationIaPage — validation du jour, tracé et ajout', () => {
  it('valide toutes les réservations du jour et affiche le bilan', async () => {
    const user = userEvent.setup()
    api.validerReservationsDuJour.mockResolvedValue({ validees: 5, sansChauffeur: 2 })
    afficher()

    await user.click(await screen.findByRole('button', { name: /Valider toutes les réservations de ce jour/ }))

    expect(api.validerReservationsDuJour).toHaveBeenCalledWith('2026-01-16')
    expect(await screen.findByText(/5 validée\(s\), 2 sans chauffeur \(non validée\(s\)\)/)).toBeInTheDocument()
  })

  it('affiche un bilan simple quand toutes les réservations avaient un chauffeur', async () => {
    const user = userEvent.setup()
    api.validerReservationsDuJour.mockResolvedValue({ validees: 3, sansChauffeur: 0 })
    afficher()

    await user.click(await screen.findByRole('button', { name: /Valider toutes les réservations de ce jour/ }))

    const bilan = await screen.findByText(/3 validée\(s\)/)
    expect(bilan).not.toHaveTextContent('sans chauffeur')
  })

  it("affiche l'erreur si la validation du jour échoue", async () => {
    const user = userEvent.setup()
    api.validerReservationsDuJour.mockRejectedValue(new Error('Validation refusée'))
    afficher()

    await user.click(await screen.findByRole('button', { name: /Valider toutes les réservations de ce jour/ }))

    expect(await screen.findByText('Validation refusée')).toBeInTheDocument()
  })

  it('ouvre et ferme le tracé des chauffeurs du jour', async () => {
    const user = userEvent.setup()
    afficher()

    await user.click(await screen.findByRole('button', { name: /Voir le tracé/ }))
    expect(screen.getByRole('dialog', { name: 'Tracé' })).toHaveTextContent('Tracé du 2026-01-16')

    await user.click(screen.getByRole('button', { name: 'Fermer le tracé' }))
    expect(screen.queryByRole('dialog', { name: 'Tracé' })).toBeNull()
  })

  it("ajoute une réservation et affiche le jour de la course créée", async () => {
    const user = userEvent.setup()
    afficher()
    await screen.findByText('Aucune réservation ce jour-là.')

    await user.click(screen.getByRole('button', { name: /Ajouter une réservation/ }))
    expect(screen.getByRole('dialog', { name: 'Ajout' })).toHaveTextContent('Ajout pour le 2026-01-16')
    await user.click(screen.getByRole('button', { name: "Annuler l'ajout" }))
    expect(screen.queryByRole('dialog', { name: 'Ajout' })).toBeNull()

    await user.click(screen.getByRole('button', { name: /Ajouter une réservation/ }))
    await user.click(screen.getByRole('button', { name: 'Créer la réservation' }))

    expect(screen.queryByRole('dialog', { name: 'Ajout' })).toBeNull()
    await waitFor(() => expect(screen.getByLabelText('Choisir un jour')).toHaveValue('2026-01-14'))
    await waitFor(() =>
      expect(api.getReservations).toHaveBeenCalledWith(expect.objectContaining({ dateDebut: '2026-01-14' })),
    )
  })

  it('garde la vue de recherche après un ajout', async () => {
    const user = userEvent.setup()
    rechercheCourante = 'Dupont'
    afficher()
    await screen.findByText('Aucune réservation trouvée pour cette recherche.')

    await user.click(screen.getByRole('button', { name: /Ajouter une réservation/ }))
    await user.click(screen.getByRole('button', { name: 'Créer la réservation' }))

    await waitFor(() => expect(api.getReservationsStats).toHaveBeenCalledTimes(2))
    expect(screen.getByText(/Recherche « Dupont »/)).toBeInTheDocument()
  })
})
