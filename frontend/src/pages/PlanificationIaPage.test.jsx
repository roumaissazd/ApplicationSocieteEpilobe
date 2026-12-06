import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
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
  },
}))
vi.mock('../context/SearchContext', () => ({ usePageSearch: () => '' }))

function reservationExemple(overrides = {}) {
  return {
    idReservation: 1,
    dossier: '12345',
    nomClient: 'Client Test',
    telephone: null,
    email: null,
    passagers: 'Client Test',
    dateCourse: '2026-01-15',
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

describe('PlanificationIaPage', () => {
  it("affiche une fenêtre de chargement pendant l'affectation par l'IA", async () => {
    const user = userEvent.setup()
    api.getReservationsStats.mockResolvedValue({
      importee: 2,
      proposee: 0,
      nouveauClient: 0,
      validee: 0,
      annulee: 0,
      dateMin: '2026-01-01',
      dateMax: '2026-01-20',
    })
    api.getChauffeurDossiers.mockResolvedValue([])
    api.getReservations.mockResolvedValue({ items: [], total: 0 })
    let terminer
    api.affecterReservationsAvecIa.mockReturnValueOnce(new Promise((resolve) => (terminer = resolve)))

    render(
      <MemoryRouter>
        <PlanificationIaPage />
      </MemoryRouter>,
    )

    await user.click(await screen.findByRole('button', { name: /Affecter chauffeur avec IA/ }))

    expect(screen.getByRole('dialog', { name: "L'IA affecte les chauffeurs" })).toBeInTheDocument()
    expect(screen.queryByText(/Ne recharge pas la page ni ne reclique/)).toBeNull()

    terminer({ kmTotalOptimise: 0 })
    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: "L'IA affecte les chauffeurs" })).toBeNull())
  })

  it('charge les statistiques et la file du dernier jour au montage', async () => {
    api.getReservationsStats.mockResolvedValueOnce({
      importee: 2,
      proposee: 0,
      nouveauClient: 0,
      validee: 0,
      annulee: 0,
      dateMin: '2026-01-01',
      dateMax: '2026-01-20',
    })
    api.getChauffeurDossiers.mockResolvedValueOnce([])
    api.getReservations.mockResolvedValueOnce({ items: [], total: 0 })

    render(
      <MemoryRouter>
        <PlanificationIaPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Planification')).toBeInTheDocument()
    expect(await screen.findByText(/Affecter chauffeur avec IA/)).toBeInTheDocument()
    expect(api.getReservationsStats).toHaveBeenCalled()
    expect(await screen.findByText('Aucune réservation ce jour-là.')).toBeInTheDocument()
  })

  it("envoie un email au chauffeur et désactive l'email client sans adresse connue", async () => {
    api.getReservationsStats.mockResolvedValueOnce({
      importee: 0,
      proposee: 1,
      nouveauClient: 0,
      validee: 0,
      annulee: 0,
      dateMin: '2026-01-15',
      dateMax: '2026-01-15',
    })
    api.getChauffeurDossiers.mockResolvedValueOnce([])
    api.getReservations.mockResolvedValueOnce({ items: [reservationExemple()], total: 1 })
    api.notifierChauffeur.mockResolvedValueOnce()

    render(
      <MemoryRouter>
        <PlanificationIaPage />
      </MemoryRouter>,
    )

    const boutonChauffeur = await screen.findByRole('button', { name: /envoyer la course au chauffeur par email/i })
    const boutonClient = screen.getByRole('button', { name: /envoyer la confirmation au client par email/i })
    expect(boutonClient).toBeDisabled()

    await userEvent.click(boutonChauffeur)

    expect(api.notifierChauffeur).toHaveBeenCalledWith(1)
  })

  it('envoie un email de confirmation au client quand son adresse est connue', async () => {
    api.getReservationsStats.mockResolvedValueOnce({
      importee: 0,
      proposee: 1,
      nouveauClient: 0,
      validee: 0,
      annulee: 0,
      dateMin: '2026-01-15',
      dateMax: '2026-01-15',
    })
    api.getChauffeurDossiers.mockResolvedValueOnce([])
    api.getReservations.mockResolvedValueOnce({
      items: [reservationExemple({ email: 'client@example.fr' })],
      total: 1,
    })
    api.notifierClient.mockResolvedValueOnce()

    render(
      <MemoryRouter>
        <PlanificationIaPage />
      </MemoryRouter>,
    )

    const boutonClient = await screen.findByRole('button', { name: /envoyer la confirmation au client par email/i })
    expect(boutonClient).toBeEnabled()

    await userEvent.click(boutonClient)

    expect(api.notifierClient).toHaveBeenCalledWith(1)
  })
})
