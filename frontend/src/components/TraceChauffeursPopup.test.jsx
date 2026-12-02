import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import TraceChauffeursPopup from './TraceChauffeursPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getReservationsTrace: vi.fn() } }))

describe('TraceChauffeursPopup', () => {
  it('affiche le chemin du premier chauffeur une fois les donnees chargees', async () => {
    api.getReservationsTrace.mockResolvedValueOnce([
      {
        chauffeur: 'Karim Zidane',
        arrets: [
          {
            idReservation: 1,
            nomClient: 'Dupont',
            heureDebut: '08:00:00',
            priseEnCharge: '12 rue de Paris, 75001',
            destination: '5 rue de Lyon, 69000',
          },
        ],
      },
    ])
    render(<TraceChauffeursPopup jour="2026-01-15" onFermer={() => {}} />)

    expect(await screen.findByText('Karim Zidane')).toBeInTheDocument()
    expect(screen.getByText('Dupont')).toBeInTheDocument()
  })
})
