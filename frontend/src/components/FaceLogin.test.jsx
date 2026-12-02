import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import FaceLogin from './FaceLogin'
import { api } from '../api'

vi.mock('../api', () => ({ api: { loginVisage: vi.fn() } }))
const login = vi.fn()
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ login }) }))
vi.mock('../hooks/useCamera', () => ({
  useCamera: () => ({
    videoRef: { current: null },
    ouverte: true,
    erreur: null,
    ouvrir: vi.fn(),
    arreter: vi.fn(),
    capturer: vi.fn().mockResolvedValue(new File(['x'], 'visage.jpg', { type: 'image/jpeg' })),
  }),
}))

describe('FaceLogin', () => {
  it('capture une photo et appelle loginVisage puis login', async () => {
    const user = userEvent.setup()
    api.loginVisage.mockResolvedValueOnce({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
    render(
      <MemoryRouter>
        <FaceLogin emailInitial="alice@example.com" onRetour={() => {}} />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(api.loginVisage).toHaveBeenCalledWith('alice@example.com', expect.any(File))
    expect(login).toHaveBeenCalledWith({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
  })
})
