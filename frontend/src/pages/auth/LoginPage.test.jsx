import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import LoginPage from './LoginPage'
import { api } from '../../api'

vi.mock('../../api', () => ({ api: { login: vi.fn() } }))
const login = vi.fn()
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ login }) }))

describe('LoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('connecte avec succes et appelle login', async () => {
    const user = userEvent.setup()
    api.login.mockResolvedValueOnce({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Mot de passe'), 'Password1*')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(api.login).toHaveBeenCalledWith('alice@example.com', 'Password1*')
    expect(login).toHaveBeenCalledWith({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
  })

  it("affiche l'erreur de connexion sans appeler login", async () => {
    const user = userEvent.setup()
    api.login.mockRejectedValueOnce(new Error('Identifiants invalides'))
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Mot de passe'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Se connecter' }))

    expect(await screen.findByText('Identifiants invalides')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
  })
})
