import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Layout from './Layout'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useNotesUnread } from '../context/NotesUnreadContext'

vi.mock('../api', () => ({
  api: { getMonProfil: vi.fn(), getAssistantConversation: vi.fn() },
  urlPhoto: vi.fn(() => null),
}))
vi.mock('../context/SearchContext', () => ({
  useSearch: () => ({ query: '', setQuery: vi.fn(), placeholder: 'Rechercher...' }),
}))
const logout = vi.fn().mockResolvedValue(undefined)
vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))
vi.mock('../context/ThemeContext', () => ({
  useTheme: vi.fn(),
}))
vi.mock('../context/NotesUnreadContext', () => ({
  NotesUnreadProvider: ({ children }) => children,
  useNotesUnread: vi.fn(),
}))

function stubMatchMedia(matches) {
  const listeners = []
  window.matchMedia = vi.fn().mockImplementation((query) => ({
    matches,
    media: query,
    addEventListener: (_event, cb) => listeners.push(cb),
    removeEventListener: vi.fn(),
  }))
  return {
    declencherChangement: (nouvelEtat) => act(() => listeners.forEach((cb) => cb({ matches: nouvelEtat }))),
  }
}

function afficher() {
  return render(
    <MemoryRouter>
      <Layout />
    </MemoryRouter>,
  )
}

describe('Layout', () => {
  beforeEach(() => {
    localStorage.clear()
    stubMatchMedia(false)
    useAuth.mockReturnValue({ isAdmin: true, canWrite: true, logout })
    useTheme.mockReturnValue({ theme: 'light', basculerTheme: vi.fn() })
    useNotesUnread.mockReturnValue({ nonLus: 2 })
  })

  it('affiche la navigation admin et se deconnecte au clic sur Deconnexion', async () => {
    const user = userEvent.setup()
    afficher()

    expect(screen.getByText('Tableau de bord')).toBeInTheDocument()
    expect(screen.getByText('Utilisateurs')).toBeInTheDocument()
    expect(screen.getByText('Planification')).toBeInTheDocument()
    expect(screen.getByText('Notes internes')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Déconnexion/ }))

    expect(logout).toHaveBeenCalled()
  })

  it('masque planification, notes et administration pour un compte lecture seule', () => {
    useAuth.mockReturnValue({ isAdmin: false, canWrite: false, logout })
    afficher()

    expect(screen.queryByText('Planification')).not.toBeInTheDocument()
    expect(screen.queryByText('Notes internes')).not.toBeInTheDocument()
    expect(screen.queryByText('Utilisateurs')).not.toBeInTheDocument()
    expect(screen.queryByText('Administration')).not.toBeInTheDocument()
  })

  it('plafonne le badge de notes non lues a 9+', () => {
    useNotesUnread.mockReturnValue({ nonLus: 15 })
    afficher()

    expect(screen.getByText('9+')).toBeInTheDocument()
  })

  it('n affiche pas de badge quand il n y a aucune note non lue', () => {
    useNotesUnread.mockReturnValue({ nonLus: 0 })
    afficher()

    expect(screen.queryByText('9+')).not.toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('replie et deplie la sidebar en sauvegardant la preference', async () => {
    const user = userEvent.setup()
    afficher()

    await user.click(screen.getByRole('button', { name: 'Masquer le menu' }))

    expect(screen.getByRole('button', { name: 'Afficher le menu' })).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('epilobe-sidebar-ouverte')).toBe('false')

    await user.click(screen.getByRole('button', { name: 'Afficher le menu' }))
    expect(localStorage.getItem('epilobe-sidebar-ouverte')).toBe('true')
  })

  it('bascule le theme au clic sur le bouton de theme', async () => {
    const user = userEvent.setup()
    const basculerTheme = vi.fn()
    useTheme.mockReturnValue({ theme: 'dark', basculerTheme })
    afficher()

    await user.click(screen.getByRole('button', { name: 'Passer en mode clair' }))
    expect(basculerTheme).toHaveBeenCalled()
  })

  it('ouvre la sidebar mobile en panneau superpose et la ferme au clic sur le fond', async () => {
    const user = userEvent.setup()
    stubMatchMedia(true)
    afficher()

    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'repliee')

    await user.click(screen.getByRole('button', { name: 'Afficher le menu' }))
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'ouverte')

    await user.click(screen.getByRole('presentation'))
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'repliee')
  })

  it('ferme la sidebar mobile au clic sur un lien de navigation', async () => {
    const user = userEvent.setup()
    stubMatchMedia(true)
    afficher()

    await user.click(screen.getByRole('button', { name: 'Afficher le menu' }))
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'ouverte')

    await user.click(screen.getByText('Chauffeurs'))
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'repliee')
  })

  it('reagit au changement de taille d ecran', () => {
    const controle = stubMatchMedia(false)
    afficher()
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'ouverte')

    controle.declencherChangement(true)
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'repliee')

    controle.declencherChangement(false)
    expect(document.querySelector('.app-shell')).toHaveAttribute('data-sidebar', 'ouverte')
  })
})
