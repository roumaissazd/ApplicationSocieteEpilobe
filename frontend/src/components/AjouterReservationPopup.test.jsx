import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AjouterReservationPopup from './AjouterReservationPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { creerReservation: vi.fn() } }))

describe('AjouterReservationPopup', () => {
  beforeEach(() => vi.clearAllMocks())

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

  it('ignore une soumission du formulaire sans client ni date', () => {
    render(<AjouterReservationPopup jourParDefaut="" onFermer={() => {}} onCreee={() => {}} />)

    fireEvent.submit(document.querySelector('form'))

    expect(api.creerReservation).not.toHaveBeenCalled()
  })

  it("ferme au clic sur l'overlay mais pas au clic dans le formulaire", async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    render(<AjouterReservationPopup jourParDefaut="2026-12-01" onFermer={onFermer} onCreee={() => {}} />)

    await user.click(screen.getByText('Ajouter une réservation'))
    expect(onFermer).not.toHaveBeenCalled()

    fireEvent.mouseDown(document.querySelector('.ajout-overlay'))
    expect(onFermer).toHaveBeenCalled()
  })
})
