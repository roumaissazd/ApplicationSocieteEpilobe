import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import HistoriquePlanificationPage from './HistoriquePlanificationPage'
import { api } from '../api'
import { SearchProvider } from '../context/SearchContext'

vi.mock('../api', () => ({
  api: {
    getMissionsStats: vi.fn(),
    getMissionsDuJour: vi.fn(),
    getMissions: vi.fn(),
  },
}))
vi.mock('../components/ResumeJourneeIa', () => ({ default: () => <div>resume-journee-ia</div> }))

class FakeResizeObserver {
  observe() {}
  disconnect() {}
}

const STATS = { dateMin: '2026-01-01', dateMax: '2026-06-15' }

function mission(overrides = {}) {
  return {
    id_mission: 1,
    statut: 'Mission terminée',
    date_mission: '2026-06-15',
    heure_debut: '08:00:00',
    heure_fin: '09:00:00',
    nom_client: 'ACME',
    passagers: 'Jean Dupont',
    prise_en_charge: '1 rue A, Paris',
    destination: '2 rue B, Paris',
    type_vehicule: 'Rampe',
    nom_chauffeur: 'Martin',
    prenom_chauffeur: 'Luc',
    voiture: 'Classe E',
    partenaire: 'AGENCE VIP CAR',
    prix_vente_ttc: 42.5,
    dossier: 'D1',
    ...overrides,
  }
}

function missionSparse(overrides = {}) {
  return mission({
    id_mission: 2,
    statut: 'Annulé',
    nom_client: 'Client Minimal',
    heure_debut: null,
    heure_fin: null,
    prise_en_charge: '',
    destination: '',
    type_vehicule: null,
    nom_chauffeur: null,
    prenom_chauffeur: null,
    voiture: null,
    partenaire: null,
    prix_vente_ttc: null,
    dossier: 'D2',
    ...overrides,
  })
}

function afficher() {
  return render(
    <SearchProvider>
      <HistoriquePlanificationPage />
    </SearchProvider>,
  )
}

describe('HistoriquePlanificationPage', () => {
  beforeEach(() => {
    window.ResizeObserver = FakeResizeObserver
    localStorage.clear()
    api.getMissionsStats.mockReset()
    api.getMissionsDuJour.mockReset()
    api.getMissions.mockReset()
  })

  it('affiche une erreur si le chargement des statistiques echoue', async () => {
    api.getMissionsStats.mockRejectedValueOnce(new Error('stats indisponibles'))

    afficher()

    expect(await screen.findByText('stats indisponibles')).toBeInTheDocument()
  })

  it('affiche un message quand il n y a aucune course ce jour-la', async () => {
    const user = userEvent.setup()
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockResolvedValueOnce([])

    afficher()
    await user.click(await screen.findByRole('button', { name: /Courses du jour/ }))

    expect(await screen.findByText('Aucune course ce jour-là.')).toBeInTheDocument()
  })

  it('affiche une erreur si le chargement des courses du jour echoue', async () => {
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockRejectedValueOnce(new Error('courses indisponibles'))

    afficher()

    expect(await screen.findByText('courses indisponibles')).toBeInTheDocument()
  })

  it('affiche les courses du jour et le detail du trajet', async () => {
    const user = userEvent.setup()
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockResolvedValueOnce([mission(), missionSparse()])

    afficher()
    await user.click(await screen.findByRole('button', { name: /Courses du jour/ }))
    const tableau = within(await screen.findByRole('table'))
    tableau.getByText('ACME')

    expect(tableau.getByText('42.50 €')).toBeInTheDocument()
    expect(tableau.getByText('Non assigné')).toBeInTheDocument()

    await user.click(screen.getAllByTitle('Voir le trajet en détail')[0])
    const popup = within(screen.getByRole('presentation'))
    expect(popup.getByText('1 rue A, Paris')).toBeInTheDocument()
    expect(popup.getByText(/Dossier D1/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(screen.queryByText(/Dossier D1/)).not.toBeInTheDocument()
  })

  it('affiche "adresse non renseignee" pour un trajet sans adresses', async () => {
    const user = userEvent.setup()
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockResolvedValueOnce([missionSparse()])

    afficher()
    await user.click(await screen.findByRole('button', { name: /Courses du jour/ }))
    await user.click(screen.getByTitle('Voir le trajet en détail'))

    expect(screen.getAllByText('Adresse non renseignée')).toHaveLength(2)
  })

  it('filtre les courses et signale l absence de resultat sur filtres combines', async () => {
    const user = userEvent.setup()
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockResolvedValueOnce([mission(), missionSparse()])

    afficher()
    await user.click(await screen.findByRole('button', { name: /Courses du jour/ }))
    within(await screen.findByRole('table')).getByText('ACME')

    await user.selectOptions(screen.getByLabelText('Statut'), 'Mission terminée')
    expect(within(screen.getByRole('table')).getByText('ACME')).toBeInTheDocument()

    await user.selectOptions(screen.getByLabelText('Partenaire'), 'Aucun')

    expect(await screen.findByText('Aucune course ne correspond à ces filtres.')).toBeInTheDocument()
  })

  it('bascule en mode periode et interroge le serveur', async () => {
    const user = userEvent.setup()
    api.getMissionsStats.mockResolvedValueOnce(STATS)
    api.getMissionsDuJour.mockResolvedValueOnce([mission()])
    api.getMissions.mockResolvedValue({ items: [mission({ id_mission: 3, dossier: 'D3' })], total: 1 })

    afficher()
    await user.click(await screen.findByRole('button', { name: /Courses du jour/ }))
    within(await screen.findByRole('table')).getByText('ACME')

    fireEvent.change(screen.getByLabelText('Courses à partir du'), { target: { value: '2026-06-01' } })

    expect(await screen.findByText(/Courses de la période/)).toBeInTheDocument()
    expect(await screen.findByText('D3')).toBeInTheDocument()
    expect(screen.getByText(/page affichée/)).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText("Courses jusqu'au"), { target: { value: '2026-06-30' } })
    expect(await screen.findByText('D3')).toBeInTheDocument()
  })
})
