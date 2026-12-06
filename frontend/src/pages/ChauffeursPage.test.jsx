import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ChauffeursPage from './ChauffeursPage'
import { api } from '../api'
import { SearchProvider } from '../context/SearchContext'

vi.mock('../api', () => ({ api: { getChauffeurDossiers: vi.fn() } }))
vi.mock('../components/AjouterChauffeurPopup', () => ({
  default: ({ onFermer, onCree }) => (
    <div>
      <div>ajout-popup</div>
      <button onClick={() => onCree({ id_dossier: 99, civilite: 'M.', prenom: 'Nouveau', nom: 'Chauffeur' })}>
        confirmer-ajout
      </button>
      <button onClick={onFermer}>fermer-ajout</button>
    </div>
  ),
}))

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

function dossier(overrides = {}) {
  return {
    id_dossier: 1,
    civilite: 'M.',
    prenom: 'Jean',
    nom: 'Dupont',
    collaboration_en_cours: 'Activé',
    partenaire: 'AGENCE VIP CAR',
    matricule: 'MAT1',
    adresse: '1 rue A',
    code_postal: '75000',
    ville: 'Paris',
    telephone_fixe: '0100000000',
    telephone_mobile: null,
    telephone_mobile2: null,
    email: 'jean@chauffeur.fr',
    voiture: 'Classe E',
    present_visualimo: 'Oui',
    type_contrat: 'CDI',
    date_embauche: '15/03/2020',
    num_permis: 'P1',
    validite_permis: '2030',
    ...overrides,
  }
}

function afficher() {
  return render(
    <SearchProvider>
      <ChauffeursPage />
    </SearchProvider>,
  )
}

describe('ChauffeursPage', () => {
  beforeEach(() => {
    window.ResizeObserver = FakeResizeObserver
    localStorage.clear()
    api.getChauffeurDossiers.mockReset()
  })

  it('affiche un message quand il n y a aucun chauffeur', async () => {
    api.getChauffeurDossiers.mockResolvedValueOnce([])

    afficher()

    expect(await screen.findByText('Aucun chauffeur trouvé.')).toBeInTheDocument()
  })

  it('affiche les chauffeurs avec les colonnes par defaut', async () => {
    api.getChauffeurDossiers.mockResolvedValueOnce([dossier()])

    afficher()

    expect(await screen.findByText(/Jean Dupont/)).toBeInTheDocument()
    expect(screen.getByText('Paris')).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Statut' })).not.toBeInTheDocument()
  })

  it('affiche une erreur si le chargement echoue', async () => {
    api.getChauffeurDossiers.mockRejectedValueOnce(new Error('reseau indisponible'))

    afficher()

    expect(await screen.findByText('reseau indisponible')).toBeInTheDocument()
  })

  it('filtre par statut et partenaire combines sans resultat', async () => {
    const user = userEvent.setup()
    api.getChauffeurDossiers.mockResolvedValueOnce([
      dossier({ id_dossier: 1, collaboration_en_cours: 'Activé', partenaire: 'AGENCE VIP CAR' }),
      dossier({ id_dossier: 2, collaboration_en_cours: 'Désactivé', partenaire: 'UCP', nom: 'Autre' }),
    ])
    afficher()
    await screen.findByText(/Jean Dupont/)

    await user.selectOptions(screen.getByLabelText('Statut'), 'Activé')
    await user.selectOptions(screen.getByLabelText('Partenaire'), 'UCP')

    expect(await screen.findByText('Aucun chauffeur ne correspond à ces filtres.')).toBeInTheDocument()
  })

  it('filtre par periode d embauche', async () => {
    api.getChauffeurDossiers.mockResolvedValueOnce([
      dossier({ id_dossier: 1, date_embauche: '15/03/2020', nom: 'Ancien' }),
      dossier({ id_dossier: 2, date_embauche: '15/03/2022', nom: 'Recent' }),
    ])
    afficher()
    await screen.findByText(/Ancien/)

    fireEvent.change(screen.getByLabelText('Embauché à partir du'), { target: { value: '2021-01-01' } })

    expect(await screen.findByText(/Recent/)).toBeInTheDocument()
    expect(screen.queryByText(/Ancien/)).not.toBeInTheDocument()
  })

  it('ajoute une colonne masquee par defaut via le selecteur de colonnes', async () => {
    const user = userEvent.setup()
    api.getChauffeurDossiers.mockResolvedValueOnce([
      dossier(),
      dossier({ id_dossier: 2, nom: 'Autre', collaboration_en_cours: 'Désactivé' }),
    ])
    afficher()
    await screen.findByText(/Jean Dupont/)

    await user.click(screen.getByRole('button', { name: /Colonnes/ }))
    await user.click(within(screen.getByRole('menu')).getByLabelText('Statut'))

    expect(screen.getByRole('columnheader', { name: 'Statut' })).toBeInTheDocument()
    expect(screen.getByText('Activé', { selector: '.badge-success' })).toBeInTheDocument()
    expect(screen.getByText('Désactivé', { selector: '.badge-secondary' })).toBeInTheDocument()
  })

  it('ouvre le popup d ajout et ajoute le chauffeur cree en tete de liste', async () => {
    const user = userEvent.setup()
    api.getChauffeurDossiers.mockResolvedValueOnce([dossier()])
    afficher()
    await screen.findByText(/Jean Dupont/)

    await user.click(screen.getByRole('button', { name: /Ajouter un chauffeur/ }))
    expect(screen.getByText('ajout-popup')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'confirmer-ajout' }))

    expect(screen.queryByText('ajout-popup')).not.toBeInTheDocument()
    expect(screen.getByText(/Nouveau Chauffeur/)).toBeInTheDocument()
  })

  it('ferme le popup d ajout sans ajouter', async () => {
    const user = userEvent.setup()
    api.getChauffeurDossiers.mockResolvedValueOnce([dossier()])
    afficher()
    await screen.findByText(/Jean Dupont/)

    await user.click(screen.getByRole('button', { name: /Ajouter un chauffeur/ }))
    await user.click(screen.getByRole('button', { name: 'fermer-ajout' }))

    expect(screen.queryByText('ajout-popup')).not.toBeInTheDocument()
  })
})
