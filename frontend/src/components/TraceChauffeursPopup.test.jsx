import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import TraceChauffeursPopup from './TraceChauffeursPopup'
import { api } from '../api'

vi.mock('../api', () => ({
  api: {
    getReservationsTrace: vi.fn(),
  },
}))

describe('TraceChauffeursPopup', () => {
  it('affiche le QR code (trajet en texte) après clic sur le bouton QR code', async () => {
    api.getReservationsTrace.mockResolvedValueOnce([
      {
        chauffeur: 'Dupont Jean',
        arrets: [
          {
            idReservation: 1,
            heureDebut: '08:30:00',
            nomClient: 'Client Test',
            priseEnCharge: '1 rue de la Paix, 75002 Paris, France',
            destination: 'Aéroport CDG, 95700 Roissy, France',
          },
        ],
      },
    ])

    render(<TraceChauffeursPopup jour="2026-01-15" onFermer={() => {}} />)

    await userEvent.click(await screen.findByRole('button', { name: /qr code/i }))

    const image = await screen.findByAltText(/qr code du trajet/i)
    expect(image.src).toMatch(/^data:image\/png;base64,/)
  })
})
