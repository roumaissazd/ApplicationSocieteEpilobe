import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PlanificationIaPage from './PlanificationIaPage'
import { api } from '../api'

vi.mock('../api', () => ({
  api: {
    getReservationsStats: vi.fn(),
    getChauffeurDossiers: vi.fn(),
    getReservations: vi.fn(),
  },
}))
vi.mock('../context/SearchContext', () => ({ usePageSearch: () => '' }))

describe('PlanificationIaPage', () => {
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
})
