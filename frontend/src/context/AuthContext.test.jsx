import { describe, expect, it, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AuthProvider, useAuth } from './AuthContext'
import { api } from '../api'

vi.mock('../api', () => ({
  api: { getMonSession: vi.fn(), logout: vi.fn() },
  setUnauthorizedHandler: vi.fn(),
}))

function Consommateur() {
  const { auth, verificationEnCours, isAuthenticated, login, logout } = useAuth()
  if (verificationEnCours) return <div>chargement</div>
  return (
    <div>
      <div data-testid="etat">{isAuthenticated ? `connecte:${auth.nom}` : 'deconnecte'}</div>
      <button onClick={() => login({ nom: 'Alice', email: 'a@example.com', role: 'Admin' })}>login</button>
      <button onClick={() => logout()}>logout</button>
    </div>
  )
}

describe('AuthProvider', () => {
  beforeEach(() => {
    api.getMonSession.mockReset()
    api.logout.mockReset()
  })

  it('affiche un chargement puis restaure la session depuis le serveur', async () => {
    api.getMonSession.mockResolvedValueOnce({ nom: 'Alice', email: 'a@example.com', role: 'Admin' })
    render(
      <AuthProvider>
        <Consommateur />
      </AuthProvider>,
    )

    expect(screen.getByText('chargement')).toBeInTheDocument()

    expect(await screen.findByTestId('etat')).toHaveTextContent('connecte:Alice')
  })

  it('passe deconnecte si la session serveur echoue (401)', async () => {
    api.getMonSession.mockRejectedValueOnce(new Error('401'))
    render(
      <AuthProvider>
        <Consommateur />
      </AuthProvider>,
    )

    expect(await screen.findByTestId('etat')).toHaveTextContent('deconnecte')
  })

  it('login() met a jour auth immediatement', async () => {
    const user = userEvent.setup()
    api.getMonSession.mockRejectedValueOnce(new Error('401'))
    render(
      <AuthProvider>
        <Consommateur />
      </AuthProvider>,
    )
    await screen.findByTestId('etat')

    await user.click(screen.getByRole('button', { name: 'login' }))

    expect(screen.getByTestId('etat')).toHaveTextContent('connecte:Alice')
  })

  it("logout() appelle api.logout puis vide auth meme si l'appel echoue", async () => {
    const user = userEvent.setup()
    api.getMonSession.mockResolvedValueOnce({ nom: 'Alice', email: 'a@example.com', role: 'Admin' })
    api.logout.mockRejectedValueOnce(new Error('reseau'))
    render(
      <AuthProvider>
        <Consommateur />
      </AuthProvider>,
    )
    expect(await screen.findByTestId('etat')).toHaveTextContent('connecte:Alice')

    await user.click(screen.getByRole('button', { name: 'logout' }))

    expect(await screen.findByTestId('etat')).toHaveTextContent('deconnecte')
    expect(api.logout).toHaveBeenCalled()
  })

  it('logout() reussit et vide auth', async () => {
    const user = userEvent.setup()
    api.getMonSession.mockResolvedValueOnce({ nom: 'Alice', email: 'a@example.com', role: 'Admin' })
    api.logout.mockResolvedValueOnce(undefined)
    render(
      <AuthProvider>
        <Consommateur />
      </AuthProvider>,
    )
    expect(await screen.findByTestId('etat')).toHaveTextContent('connecte:Alice')

    await user.click(screen.getByRole('button', { name: 'logout' }))

    expect(await screen.findByTestId('etat')).toHaveTextContent('deconnecte')
    expect(api.logout).toHaveBeenCalled()
  })

  it('useAuth hors AuthProvider leve une erreur explicite', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Consommateur />)).toThrow('useAuth doit être utilisé dans un AuthProvider')

    spy.mockRestore()
  })
})
