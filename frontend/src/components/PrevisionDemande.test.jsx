import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import PrevisionDemande from './PrevisionDemande'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getPrevisionDemande: vi.fn() } }))
vi.mock('../utils/exportPdf', () => ({ exporterElementEnPdf: vi.fn() }))

describe('PrevisionDemande', () => {
  it('affiche la prevision du jour par defaut une fois chargee', async () => {
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [{ date: '2026-01-10', predit: 8, reel: 9, base: 7 }],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)

    expect(await screen.findByText('Prédiction IA du nombre de courses')).toBeInTheDocument()
    expect(screen.getByText(/missions prédites/)).toBeInTheDocument()
  })
})
