import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import RegisterPage from './RegisterPage'
import { api } from '../../api'

vi.mock('../../api', () => ({ api: { register: vi.fn() } }))
const login = vi.fn()
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ login }) }))

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('cree le compte et appelle login', async () => {
    const user = userEvent.setup()
    api.register.mockResolvedValueOnce({ nom: 'Alice', email: 'alice@example.com', role: 'EnAttente' })
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nom'), 'Alice')
    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Mot de passe'), 'Password1*')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))

    expect(api.register).toHaveBeenCalledWith('Alice', 'alice@example.com', 'Password1*')
    expect(login).toHaveBeenCalledWith({ nom: 'Alice', email: 'alice@example.com', role: 'EnAttente' })
  })

  it("affiche un message si le mot de passe ne respecte pas la politique", async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nom'), 'Alice')
    await user.type(screen.getByLabelText('Email'), 'alice@example.com')
    await user.type(screen.getByLabelText('Mot de passe'), 'trop-court')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))

    expect(await screen.findByText(/doit contenir au moins 7 caractères/)).toBeInTheDocument()
    expect(api.register).not.toHaveBeenCalled()
  })
})
