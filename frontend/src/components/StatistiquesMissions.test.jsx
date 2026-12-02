import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import StatistiquesMissions from './StatistiquesMissions'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getMissionsStatistiques: vi.fn() } }))
vi.mock('../utils/exportPdf', () => ({ exporterElementEnPdf: vi.fn() }))

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

describe('StatistiquesMissions', () => {
  it('affiche le titre et les KPIs une fois les statistiques chargees', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce({
      granularite: 'mois',
      total: 120,
      annulees: 5,
      tauxAnnulation: 4.2,
      caTtc: 15000,
      panierMoyen: 125,
      totalPeriode: 120,
      evolution: [{ periode: '2026-01', missions: 10, annulees: 1, caTtc: 1000 }],
      parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
      parHeure: [{ heure: 8, missions: 3 }],
      topClients: [{ nom: 'Client A', missions: 4, caTtc: 500 }],
      topChauffeurs: [{ nom: 'Chauffeur A', missions: 6 }],
      parStatut: [],
    })
    render(<StatistiquesMissions onFermer={() => {}} />)

    expect(await screen.findByText('Statistiques et courbes')).toBeInTheDocument()
    expect(screen.getByText('Panier moyen')).toBeInTheDocument()
  })
})
