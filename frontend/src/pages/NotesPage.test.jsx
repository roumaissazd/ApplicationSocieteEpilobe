import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import NotesPage from './NotesPage'
import { useNotesUnread } from '../context/NotesUnreadContext'

vi.mock('../context/NotesUnreadContext', () => ({ useNotesUnread: vi.fn() }))
vi.mock('../components/NotesPanel', () => ({ default: () => <div>panneau-notes</div> }))

describe('NotesPage', () => {
  it('marque les notes comme vues au montage et affiche le panneau', () => {
    const marquerVu = vi.fn()
    useNotesUnread.mockReturnValue({ marquerVu })

    render(<NotesPage />)

    expect(marquerVu).toHaveBeenCalled()
    expect(screen.getByText('Notes internes')).toBeInTheDocument()
    expect(screen.getByText('panneau-notes')).toBeInTheDocument()
  })
})
