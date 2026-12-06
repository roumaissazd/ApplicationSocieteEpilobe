import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ResetPasswordPage from './ResetPasswordPage'
import { api } from '../../api'

vi.mock('../../api', () => ({ api: { reinitialiserMotDePasse: vi.fn() } }))

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('signale un lien invalide quand il n y a pas de token', () => {
    render(
      <MemoryRouter initialEntries={['/reset']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    expect(screen.getByText('Lien de réinitialisation invalide ou incomplet.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Réinitialiser/ })).toBeDisabled()
  })

  it('refuse un mot de passe qui ne respecte pas la politique, sans appeler l API', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/reset?token=abc']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'faible')
    await user.click(screen.getByRole('button', { name: /Réinitialiser/ }))

    expect(api.reinitialiserMotDePasse).not.toHaveBeenCalled()
  })

  it('reinitialise avec succes', async () => {
    const user = userEvent.setup()
    api.reinitialiserMotDePasse.mockResolvedValueOnce(undefined)
    render(
      <MemoryRouter initialEntries={['/reset?token=abc']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'Abcdef1*')
    await user.click(screen.getByRole('button', { name: /Réinitialiser/ }))

    expect(await screen.findByText(/Mot de passe réinitialisé/)).toBeInTheDocument()
    expect(api.reinitialiserMotDePasse).toHaveBeenCalledWith('abc', 'Abcdef1*')
  })

  it('affiche une erreur si la reinitialisation echoue', async () => {
    const user = userEvent.setup()
    api.reinitialiserMotDePasse.mockRejectedValueOnce(new Error('Token expiré'))
    render(
      <MemoryRouter initialEntries={['/reset?token=abc']}>
        <ResetPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'Abcdef1*')
    await user.click(screen.getByRole('button', { name: /Réinitialiser/ }))

    expect(await screen.findByText('Token expiré')).toBeInTheDocument()
  })
})
