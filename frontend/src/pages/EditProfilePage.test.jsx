import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import EditProfilePage from './EditProfilePage'
import { api } from '../api'

vi.mock('../api', () => ({
  api: { getMonProfil: vi.fn(), updateMonProfil: vi.fn(), changerMonMotDePasse: vi.fn() },
  urlPhoto: vi.fn(() => null),
}))
const login = vi.fn()
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ auth: { nom: 'Alice', email: 'alice@example.com', role: 'Admin' }, login }),
}))
vi.mock('../components/VisagesProfil', () => ({ default: () => <div>VisagesProfil</div> }))

describe('EditProfilePage', () => {
  it('charge le profil et affiche la confirmation apres mise a jour', async () => {
    const user = userEvent.setup()
    api.getMonProfil.mockResolvedValueOnce({
      nom: 'Alice',
      email: 'alice@example.com',
      adresse: '',
      telephone: '',
      photoUrl: null,
    })
    api.updateMonProfil.mockResolvedValueOnce({ nom: 'Alice Dupont', email: 'alice@example.com' })
    render(
      <MemoryRouter>
        <EditProfilePage />
      </MemoryRouter>,
    )

    expect(await screen.findByDisplayValue('Alice')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))

    expect(api.updateMonProfil).toHaveBeenCalled()
    expect(await screen.findByText('Informations mises à jour.')).toBeInTheDocument()
  })

  it('change le mot de passe avec succes', async () => {
    const user = userEvent.setup()
    api.getMonProfil.mockResolvedValueOnce({
      nom: 'Alice',
      email: 'alice@example.com',
      adresse: '',
      telephone: '',
      photoUrl: null,
    })
    api.changerMonMotDePasse.mockResolvedValueOnce(undefined)
    render(
      <MemoryRouter>
        <EditProfilePage />
      </MemoryRouter>,
    )

    expect(await screen.findByDisplayValue('Alice')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Vous voulez modifier votre mot de passe/ }))
    await user.type(screen.getByLabelText('Mot de passe actuel'), 'Ancien1*')
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'Nouveau1*')
    await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }))

    expect(api.changerMonMotDePasse).toHaveBeenCalledWith('Ancien1*', 'Nouveau1*')
    expect(await screen.findByText('Mot de passe mis à jour.')).toBeInTheDocument()
  })

  it('affiche une erreur si le chargement du profil echoue', async () => {
    api.getMonProfil.mockRejectedValueOnce(new Error('Erreur API (500)'))
    render(
      <MemoryRouter>
        <EditProfilePage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Erreur API (500)')).toBeInTheDocument()
  })
})
