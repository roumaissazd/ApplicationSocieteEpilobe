import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ForgotPasswordPage from './ForgotPasswordPage'
import { api } from '../../api'

vi.mock('../../api', () => ({ api: { motDePasseOublie: vi.fn() } }))

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('envoie la demande et affiche la confirmation', async () => {
    const user = userEvent.setup()
    api.motDePasseOublie.mockResolvedValueOnce(undefined)
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email'), 'a@b.fr')
    await user.click(screen.getByRole('button', { name: 'Envoyer le lien' }))

    expect(await screen.findByText(/vient d'être envoyé/)).toBeInTheDocument()
    expect(api.motDePasseOublie).toHaveBeenCalledWith('a@b.fr')
  })

  it("affiche une erreur si l'envoi echoue", async () => {
    const user = userEvent.setup()
    api.motDePasseOublie.mockRejectedValueOnce(new Error('Erreur serveur'))
    render(
      <MemoryRouter>
        <ForgotPasswordPage />
      </MemoryRouter>,
    )

    await user.type(screen.getByLabelText('Email'), 'a@b.fr')
    await user.click(screen.getByRole('button', { name: 'Envoyer le lien' }))

    expect(await screen.findByText('Erreur serveur')).toBeInTheDocument()
  })
})
