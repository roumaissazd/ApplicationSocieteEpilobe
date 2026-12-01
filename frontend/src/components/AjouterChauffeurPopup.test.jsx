import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AjouterChauffeurPopup from './AjouterChauffeurPopup'
import { api } from '../api'

vi.mock('../api', () => ({ api: { creerChauffeurDossier: vi.fn() } }))

describe('AjouterChauffeurPopup', () => {
  it('desactive le bouton Ajouter tant que le nom ou le prenom manque', async () => {
    const user = userEvent.setup()
    render(<AjouterChauffeurPopup onFermer={() => {}} onCree={() => {}} />)

    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.type(screen.getByLabelText('Prénom *'), 'Karim')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeDisabled()

    await user.type(screen.getByLabelText('Nom *'), 'Zidane')
    expect(screen.getByRole('button', { name: 'Ajouter' })).toBeEnabled()
  })

  it('appelle creerChauffeurDossier avec les valeurs trimees et onCree avec le resultat', async () => {
    const user = userEvent.setup()
    const cree = { id_dossier: 1, nom: 'Zidane' }
    api.creerChauffeurDossier.mockResolvedValueOnce(cree)
    const onCree = vi.fn()
    render(<AjouterChauffeurPopup onFermer={() => {}} onCree={onCree} />)

    await user.type(screen.getByLabelText('Prénom *'), '  Karim  ')
    await user.type(screen.getByLabelText('Nom *'), '  Zidane  ')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(api.creerChauffeurDossier).toHaveBeenCalledWith(expect.objectContaining({ nom: 'Zidane', prenom: 'Karim' }))
    expect(onCree).toHaveBeenCalledWith(cree)
  })

  it("affiche l'erreur de l'API et n'appelle pas onCree en cas d'echec", async () => {
    const user = userEvent.setup()
    api.creerChauffeurDossier.mockRejectedValueOnce(new Error('Erreur API (500)'))
    const onCree = vi.fn()
    render(<AjouterChauffeurPopup onFermer={() => {}} onCree={onCree} />)

    await user.type(screen.getByLabelText('Prénom *'), 'Karim')
    await user.type(screen.getByLabelText('Nom *'), 'Zidane')
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(await screen.findByText('Erreur API (500)')).toBeInTheDocument()
    expect(onCree).not.toHaveBeenCalled()
  })
})
