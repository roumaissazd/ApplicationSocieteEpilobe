import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import ProfileMenu from './ProfileMenu'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getMonProfil: vi.fn() }, urlPhoto: vi.fn(() => null) }))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ auth: { nom: 'Alice', email: 'alice@example.com', role: 'Admin' } }),
}))

describe('ProfileMenu', () => {
  it('ouvre le panneau et charge le profil au clic', async () => {
    const user = userEvent.setup()
    api.getMonProfil.mockResolvedValueOnce({
      nom: 'Alice',
      email: 'alice@example.com',
      telephone: '',
      adresse: '',
      photoUrl: null,
    })
    render(
      <MemoryRouter>
        <ProfileMenu />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: /Alice/ }))

    const lienModifier = await screen.findByText('Modifier mon profil')
    expect(lienModifier).toBeInTheDocument()
    expect(api.getMonProfil).toHaveBeenCalled()

    await user.click(lienModifier)
  })
})
