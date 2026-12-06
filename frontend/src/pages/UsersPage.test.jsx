import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import UsersPage from './UsersPage'
import { api } from '../api'

vi.mock('../api', () => ({
  api: { getUsers: vi.fn(), updateUserRole: vi.fn(), deleteUser: vi.fn(), resetUserPassword: vi.fn() },
}))
vi.mock('../context/SearchContext', () => ({ usePageSearch: () => {} }))

const enAttente = { idUtilisateur: 7, nom: 'Alice', email: 'alice@example.com', role: 'EnAttente', dateCreation: null }

describe('UsersPage — comptes en attente', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getUsers.mockResolvedValue([enAttente])
  })

  it('accepte le compte avec le rôle Planificateur par défaut', async () => {
    const user = userEvent.setup()
    api.updateUserRole.mockResolvedValueOnce({})
    render(<UsersPage />)

    await user.click(await screen.findByRole('button', { name: 'Accepter' }))

    expect(api.updateUserRole).toHaveBeenCalledWith(7, 'Planificateur')
  })

  it('accepte le compte avec le rôle Admin choisi', async () => {
    const user = userEvent.setup()
    api.updateUserRole.mockResolvedValueOnce({})
    render(<UsersPage />)

    await user.selectOptions(await screen.findByLabelText('Rôle de Alice'), 'Admin')
    await user.click(screen.getByRole('button', { name: 'Accepter' }))

    expect(api.updateUserRole).toHaveBeenCalledWith(7, 'Admin')
  })

  it('refuse la demande en supprimant le compte après confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    api.deleteUser.mockResolvedValueOnce({})
    render(<UsersPage />)

    await user.click(await screen.findByRole('button', { name: 'Refuser' }))

    expect(api.deleteUser).toHaveBeenCalledWith(7)
    expect(api.updateUserRole).not.toHaveBeenCalled()
  })

  it("ne propose plus le rôle Visiteur", async () => {
    render(<UsersPage />)
    await screen.findByRole('button', { name: 'Accepter' })
    expect(screen.queryByRole('option', { name: 'Visiteur' })).toBeNull()
  })
})

const actif = { idUtilisateur: 3, nom: 'Bob', email: 'bob@example.com', role: 'Admin', dateCreation: '2026-01-01T00:00:00Z' }

describe('UsersPage — comptes actifs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('affiche un loader pendant le chargement', () => {
    api.getUsers.mockResolvedValue([])
    render(<UsersPage />)

    expect(screen.getByText('Chargement...')).toBeInTheDocument()
  })

  it('affiche une erreur si le chargement echoue', async () => {
    api.getUsers.mockRejectedValueOnce(new Error('reseau indisponible'))
    render(<UsersPage />)

    expect(await screen.findByText('reseau indisponible')).toBeInTheDocument()
  })

  it('affiche un message quand il n y a aucun compte actif', async () => {
    api.getUsers.mockResolvedValue([])
    render(<UsersPage />)

    expect(await screen.findByText('Aucun compte actif pour le moment.')).toBeInTheDocument()
  })

  it('change le role d un compte actif', async () => {
    const user = userEvent.setup()
    api.getUsers.mockResolvedValue([actif])
    api.updateUserRole.mockResolvedValueOnce({})
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.selectOptions(screen.getByDisplayValue('Admin'), 'Planificateur')

    expect(api.updateUserRole).toHaveBeenCalledWith(3, 'Planificateur')
  })

  it('affiche une erreur si le changement de role echoue', async () => {
    const user = userEvent.setup()
    api.getUsers.mockResolvedValue([actif])
    api.updateUserRole.mockRejectedValueOnce(new Error('maj refusee'))
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.selectOptions(screen.getByDisplayValue('Admin'), 'Planificateur')

    expect(await screen.findByText('maj refusee')).toBeInTheDocument()
  })

  it('supprime un compte actif apres confirmation', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(true)
    api.getUsers.mockResolvedValue([actif])
    api.deleteUser.mockResolvedValueOnce({})
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: 'Supprimer' }))

    expect(api.deleteUser).toHaveBeenCalledWith(3)
  })

  it('n annule la suppression si la confirmation est refusee', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false)
    api.getUsers.mockResolvedValue([actif])
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: 'Supprimer' }))

    expect(api.deleteUser).not.toHaveBeenCalled()
  })

  it('reinitialise le mot de passe apres une saisie invalide puis valide', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValueOnce('faible').mockReturnValueOnce('Abcdef1*')
    vi.spyOn(window, 'alert').mockImplementation(() => {})
    api.getUsers.mockResolvedValue([actif])
    api.resetUserPassword.mockResolvedValueOnce({})
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }))

    expect(api.resetUserPassword).toHaveBeenCalledWith(3, 'Abcdef1*')
    expect(window.alert).toHaveBeenCalled()
  })

  it('annule la reinitialisation si la saisie est vide', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValueOnce(null)
    api.getUsers.mockResolvedValue([actif])
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }))

    expect(api.resetUserPassword).not.toHaveBeenCalled()
  })

  it('affiche une erreur si la reinitialisation du mot de passe echoue', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'prompt').mockReturnValueOnce('Abcdef1*')
    api.getUsers.mockResolvedValue([actif])
    api.resetUserPassword.mockRejectedValueOnce(new Error('reset refuse'))
    render(<UsersPage />)
    await screen.findByText('Bob')

    await user.click(screen.getByRole('button', { name: 'Réinitialiser le mot de passe' }))

    expect(await screen.findByText('reset refuse')).toBeInTheDocument()
  })
})
