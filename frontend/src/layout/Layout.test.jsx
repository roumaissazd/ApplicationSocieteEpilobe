import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Layout from './Layout'

beforeAll(() => {
  window.matchMedia =
    window.matchMedia ||
    vi.fn().mockImplementation((query) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
})

vi.mock('../api', () => ({
  api: { getMonProfil: vi.fn(), getAssistantConversation: vi.fn() },
  urlPhoto: vi.fn(() => null),
}))
vi.mock('../context/SearchContext', () => ({
  useSearch: () => ({ query: '', setQuery: vi.fn(), placeholder: 'Rechercher...' }),
}))
const logout = vi.fn().mockResolvedValue(undefined)
vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({ isAdmin: true, canWrite: true, logout }),
}))
vi.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', basculerTheme: vi.fn() }),
}))
vi.mock('../context/NotesUnreadContext', () => ({
  NotesUnreadProvider: ({ children }) => children,
  useNotesUnread: () => ({ nonLus: 2 }),
}))

describe('Layout', () => {
  it('affiche la navigation admin et se deconnecte au clic sur Deconnexion', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter>
        <Layout />
      </MemoryRouter>,
    )

    expect(screen.getByText('Tableau de bord')).toBeInTheDocument()
    expect(screen.getByText('Utilisateurs')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Déconnexion/ }))

    expect(logout).toHaveBeenCalled()
  })
})
