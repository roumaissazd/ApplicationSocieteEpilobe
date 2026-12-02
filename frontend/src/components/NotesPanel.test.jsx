import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NotesPanel from './NotesPanel'
import { api } from '../api'

vi.mock('../api', () => ({
  api: { getNotes: vi.fn(), createNote: vi.fn() },
  urlFichier: vi.fn(() => ''),
}))
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ auth: { email: 'alice@example.com' }, isAdmin: false }),
}))

describe('NotesPanel', () => {
  it('charge les notes et envoie un nouveau message', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    api.createNote.mockResolvedValueOnce({})
    render(<NotesPanel />)

    expect(await screen.findByText("Aucun message pour l'instant. Lance la discussion !")).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText("Écrire un message à l'équipe..."), 'Bonjour{Enter}')

    expect(api.createNote).toHaveBeenCalledWith('Bonjour')
  })
})
