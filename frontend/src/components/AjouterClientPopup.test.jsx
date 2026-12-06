import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AjouterClientPopup from './AjouterClientPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { creerClient: vi.fn() } }))

describe('AjouterClientPopup', () => {
  beforeEach(() => vi.clearAllMocks())

  it('desactive le bouton Ajouter tant que le nom manque', async () => {
    const user = userEvent.setup()
    render(<AjouterClientPopup onFermer={() => {}} onCree={() => {}} />)

    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.type(screen.getByLabelText('Nom *'), 'Zenith Transport')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled()
  })

  it('appelle creerClient avec le nom trim et onCree avec le resultat', async () => {
    const user = userEvent.setup()
    const cree = { id_client: 1, nom_client: 'Zenith Transport' }
    api.creerClient.mockResolvedValueOnce(cree)
    const onCree = vi.fn()
    render(<AjouterClientPopup onFermer={() => {}} onCree={onCree} />)

    await user.type(screen.getByLabelText('Nom *'), '  Zenith Transport  ')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(api.creerClient).toHaveBeenCalledWith(expect.objectContaining({ nom_client: 'Zenith Transport' }))
    expect(onCree).toHaveBeenCalledWith(cree)
  })

  it("affiche l'erreur de l'API et n'appelle pas onCree en cas d'echec", async () => {
    const user = userEvent.setup()
    api.creerClient.mockRejectedValueOnce(new Error('Erreur API (500)'))
    const onCree = vi.fn()
    render(<AjouterClientPopup onFermer={() => {}} onCree={onCree} />)

    await user.type(screen.getByLabelText('Nom *'), 'Zenith Transport')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(await screen.findByText('Erreur API (500)')).toBeInTheDocument()
    expect(onCree).not.toHaveBeenCalled()
  })

  it('ignore une soumission du formulaire sans nom', () => {
    render(<AjouterClientPopup onFermer={() => {}} onCree={() => {}} />)

    fireEvent.submit(document.querySelector('form'))

    expect(api.creerClient).not.toHaveBeenCalled()
  })

  it("ferme au clic sur l'overlay mais pas au clic dans le formulaire", async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    render(<AjouterClientPopup onFermer={onFermer} onCree={() => {}} />)

    await user.click(screen.getByText('Ajouter un client'))
    expect(onFermer).not.toHaveBeenCalled()

    fireEvent.mouseDown(document.querySelector('.ajout-client-overlay'))
    expect(onFermer).toHaveBeenCalled()
  })
})
