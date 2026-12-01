import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AjouterReservationPopup from './AjouterReservationPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { creerReservation: vi.fn() } }))

describe('AjouterReservationPopup', () => {
  it('desactive le bouton Ajouter tant que le client ou la date manque', async () => {
    const user = userEvent.setup()
    render(<AjouterReservationPopup jourParDefaut="" onFermer={() => {}} onCreee={() => {}} />)

    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.type(screen.getByPlaceholderText('Nom du client'), 'Test Dupont')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.type(screen.getByLabelText('Date *'), '2026-12-01')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled()
  })

  it('envoie les champs vides comme null et appelle onCreee avec le resultat', async () => {
    const user = userEvent.setup()
    const creee = { idReservation: 1, dateCourse: '2026-12-01' }
    api.creerReservation.mockResolvedValueOnce(creee)
    const onCreee = vi.fn()
    render(<AjouterReservationPopup jourParDefaut="2026-12-01" onFermer={() => {}} onCreee={onCreee} />)

    await user.type(screen.getByPlaceholderText('Nom du client'), '  Test Dupont  ')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(api.creerReservation).toHaveBeenCalledWith({
      nomClient: 'Test Dupont',
      telephone: null,
      email: null,
      dateCourse: '2026-12-01',
      heureDebut: null,
      passagers: null,
      priseEnCharge: null,
      destination: null,
      typeService: null,
      typeVehicule: null,
    })
    expect(onCreee).toHaveBeenCalledWith(creee)
  })

  it("affiche l'erreur de l'API et n'appelle pas onCreee en cas d'echec", async () => {
    const user = userEvent.setup()
    api.creerReservation.mockRejectedValueOnce(new Error('Erreur API (500)'))
    const onCreee = vi.fn()
    render(<AjouterReservationPopup jourParDefaut="2026-12-01" onFermer={() => {}} onCreee={onCreee} />)

    await user.type(screen.getByPlaceholderText('Nom du client'), 'Test Dupont')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(await screen.findByText('Erreur API (500)')).toBeInTheDocument()
    expect(onCreee).not.toHaveBeenCalled()
  })
})
