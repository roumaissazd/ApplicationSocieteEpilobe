import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DashboardPage from './DashboardPage'
import { api } from '../api'

vi.mock('../api', () => ({
  api: {
    getChauffeurDossiers: vi.fn(),
    getClients: vi.fn(),
    getMissions: vi.fn(),
    getMissionsStats: vi.fn(),
    getMissionsStatistiques: vi.fn(),
  },
}))
vi.mock('../components/StatistiquesMissions', () => ({
  default: ({ vue, categorie, onFermer }) => (
    <div>
      <div>
        stats-panel:{vue}:{categorie ? categorie.cle : 'aucune'}
      </div>
      <button onClick={onFermer}>fermer-stats</button>
    </div>
  ),
}))
vi.mock('../components/PrevisionDemande', () => ({
  default: ({ horizonJours, onFermer }) => (
    <div>
      <div>prevision-panel:{horizonJours}</div>
      <button onClick={onFermer}>fermer-prevision</button>
    </div>
  ),
}))

const STATS = {
  total: 42,
  caTtc: 12345,
  dateMin: '2026-01-01',
  dateMax: '2026-06-01',
  parStatut: [
    { statut: 'Devis en cours', nombre: 3 },
    { statut: 'Chauffeur OK', nombre: 5 },
    { statut: 'Mission terminée', nombre: 10 },
    { statut: 'Annulé', nombre: 2 },
  ],
}

function configurerApiParDefaut() {
  api.getChauffeurDossiers.mockResolvedValue([{ id_dossier: 1 }, { id_dossier: 2 }])
  api.getClients.mockResolvedValue([{ id_client: 1 }, { id_client: 2 }, { id_client: 3 }])
  api.getMissions.mockResolvedValue({ total: 7, items: [] })
  api.getMissionsStats.mockResolvedValue(STATS)
  api.getMissionsStatistiques.mockResolvedValue({ evolution: [] })
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('affiche un loader pendant le chargement', () => {
    configurerApiParDefaut()

    render(<DashboardPage />)

    expect(screen.getByText('Chargement du tableau de bord...')).toBeInTheDocument()
  })

  it("affiche une erreur si l'un des chargements echoue", async () => {
    configurerApiParDefaut()
    api.getMissionsStats.mockRejectedValueOnce(new Error('reseau indisponible'))

    render(<DashboardPage />)

    expect(await screen.findByText('reseau indisponible')).toBeInTheDocument()
  })

  it('affiche les compteurs, le graphique, les KPI et le reseau partenaire', async () => {
    configurerApiParDefaut()

    render(<DashboardPage />)
    await screen.findByText('Chauffeurs')

    expect(within(screen.getByText('Chauffeurs').closest('.stat-card')).getByText('2')).toBeInTheDocument()
    expect(within(screen.getByText('Clients').closest('.stat-card')).getByText('3')).toBeInTheDocument()
    expect(within(screen.getByText('Planifications').closest('.stat-card')).getByText('7')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Missions/ })).toBeInTheDocument()
    expect(screen.getByText('AGENCE VIP CAR')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Contacter/ }).length).toBeGreaterThan(0)
  })

  it('ouvre et ferme le panneau de statistiques generales au clic sur un KPI', async () => {
    const user = userEvent.setup()
    configurerApiParDefaut()
    render(<DashboardPage />)
    await screen.findByRole('button', { name: /Chiffre d'affaires/ })

    await user.click(screen.getByRole('button', { name: /Chiffre d'affaires/ }))
    expect(await screen.findByText('stats-panel:ca:aucune')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Chiffre d'affaires/ }))
    expect(screen.queryByText(/stats-panel/)).not.toBeInTheDocument()
  })

  it('ouvre le panneau de statistiques d une categorie', async () => {
    const user = userEvent.setup()
    configurerApiParDefaut()
    render(<DashboardPage />)
    await screen.findByRole('button', { name: /En attente/ })

    await user.click(screen.getByRole('button', { name: /En attente/ }))

    expect(await screen.findByText('stats-panel:general:en_attente')).toBeInTheDocument()
  })

  it('ouvre et ferme le panneau de prevision de la demande', async () => {
    const user = userEvent.setup()
    configurerApiParDefaut()
    render(<DashboardPage />)
    await screen.findByRole('button', { name: /Prévision demande/ })

    await user.click(screen.getByRole('button', { name: /Prévision demande/ }))
    expect(await screen.findByText('prevision-panel:14')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'fermer-prevision' }))
    expect(screen.queryByText(/prevision-panel/)).not.toBeInTheDocument()
  })
})
