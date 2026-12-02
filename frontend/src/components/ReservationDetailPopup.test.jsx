import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ReservationDetailPopup from './ReservationDetailPopup'

describe('ReservationDetailPopup', () => {
  it('affiche la section demandee et appelle onFermer au clic', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    const reservation = { dossier: 'M123', dateCourse: '2026-01-15', heureDebut: '14:30:00', nomClient: 'Dupont' }
    render(<ReservationDetailPopup reservation={reservation} section="date" onFermer={onFermer} />)

    expect(screen.getByText('Date et heure')).toBeInTheDocument()
    expect(screen.getByText('Dossier M123')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onFermer).toHaveBeenCalled()
  })
})
