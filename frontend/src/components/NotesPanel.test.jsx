import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import NotesPanel from './NotesPanel'
import { api } from '../api'
import { useAuth } from '../context/AuthContext'

vi.mock('../api', () => ({
  api: {
    getNotes: vi.fn(),
    createNote: vi.fn(),
    createNoteAvecFichier: vi.fn(),
    deleteNote: vi.fn(),
    updateNote: vi.fn(),
  },
  urlFichier: vi.fn(() => ''),
}))
vi.mock('../context/AuthContext', () => ({
  useAuth: vi.fn(),
}))

function noteDeBase(overrides = {}) {
  return {
    idNote: 1,
    contenu: 'Salut',
    nomAuteur: 'Bob',
    emailAuteur: 'bob@example.com',
    dateCreation: new Date().toISOString(),
    dateModification: null,
    fichierUrl: null,
    fichierNom: null,
    fichierTaille: null,
    ...overrides,
  }
}

describe('NotesPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useAuth.mockReturnValue({ auth: { email: 'alice@example.com' }, isAdmin: false })
  })

  it('charge les notes et envoie un nouveau message', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    api.createNote.mockResolvedValueOnce({})
    render(<NotesPanel />)

    expect(await screen.findByText("Aucun message pour l'instant. Lance la discussion !")).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText("Écrire un message à l'équipe..."), 'Bonjour{Enter}')

    expect(api.createNote).toHaveBeenCalledWith('Bonjour')
  })

  it('distingue mes messages (Toi) de ceux des autres (leur nom)', async () => {
    api.getNotes.mockResolvedValue([noteDeBase({ emailAuteur: 'alice@example.com' })])
    render(<NotesPanel />)

    expect(await screen.findByText('Toi')).toBeInTheDocument()
  })

  it("affiche le nom de l'auteur pour le message d'un autre utilisateur", async () => {
    api.getNotes.mockResolvedValue([noteDeBase()])
    render(<NotesPanel />)

    expect(await screen.findByText('Bob')).toBeInTheDocument()
  })

  it('affiche la mention modifié quand dateModification est présente', async () => {
    api.getNotes.mockResolvedValue([noteDeBase({ dateModification: new Date().toISOString() })])
    render(<NotesPanel />)

    expect(await screen.findByText('· modifié')).toBeInTheDocument()
  })

  it('n affiche pas de taille quand le fichier n en a pas', async () => {
    api.getNotes.mockResolvedValue([
      noteDeBase({ contenu: '', fichierUrl: 'abc.pdf', fichierNom: 'rapport.pdf', fichierTaille: null }),
    ])
    render(<NotesPanel />)

    const nomFichier = await screen.findByText('rapport.pdf')
    expect(nomFichier.closest('.note-fichier-infos').querySelector('.note-fichier-taille')).toHaveTextContent('')
  })

  it('affiche le fichier joint avec son nom et sa taille en Ko', async () => {
    api.getNotes.mockResolvedValue([
      noteDeBase({ contenu: '', fichierUrl: 'abc.pdf', fichierNom: 'rapport.pdf', fichierTaille: 2048 }),
    ])
    render(<NotesPanel />)

    expect(await screen.findByText('rapport.pdf')).toBeInTheDocument()
    expect(screen.getByText('2 Ko')).toBeInTheDocument()
  })

  it('formate une taille en Mo au-delà d un Mo', async () => {
    api.getNotes.mockResolvedValue([
      noteDeBase({ contenu: '', fichierUrl: 'abc.pdf', fichierNom: 'gros.pdf', fichierTaille: 2.5 * 1024 * 1024 }),
    ])
    render(<NotesPanel />)

    expect(await screen.findByText('2.5 Mo')).toBeInTheDocument()
  })

  it('affiche la date pour un message qui ne date pas d aujourd hui', async () => {
    const hier = new Date()
    hier.setDate(hier.getDate() - 1)
    api.getNotes.mockResolvedValue([noteDeBase({ dateCreation: hier.toISOString() })])
    render(<NotesPanel />)

    const jourMois = hier.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })
    expect(await screen.findByText(new RegExp(jourMois))).toBeInTheDocument()
  })

  it('affiche une erreur quand l envoi d un message échoue', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    api.createNote.mockRejectedValueOnce(new Error('echec envoi'))
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    await user.type(screen.getByPlaceholderText("Écrire un message à l'équipe..."), 'Bonjour{Enter}')

    expect(await screen.findByText('echec envoi')).toBeInTheDocument()
  })

  it("n'envoie rien avec la touche Entree quand le message est vide", async () => {
    api.getNotes.mockResolvedValue([])
    render(<NotesPanel />)
    const zone = await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    fireEvent.keyDown(zone, { key: 'Enter', shiftKey: false })

    expect(api.createNote).not.toHaveBeenCalled()
  })

  it('ignore la selection de fichier quand aucun fichier n est choisi', async () => {
    api.getNotes.mockResolvedValue([])
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    const input = document.querySelector('input[type="file"]')
    fireEvent.change(input, { target: { files: [] } })

    expect(api.createNoteAvecFichier).not.toHaveBeenCalled()
    expect(screen.queryByText(/Formats acceptés/)).not.toBeInTheDocument()
  })

  it('affiche une erreur quand le chargement des notes échoue', async () => {
    api.getNotes.mockRejectedValue(new Error('boom'))
    render(<NotesPanel />)

    expect(await screen.findByText('boom')).toBeInTheDocument()
  })

  it('un admin peut supprimer le message d un autre utilisateur', async () => {
    const user = userEvent.setup()
    useAuth.mockReturnValue({ auth: { email: 'alice@example.com' }, isAdmin: true })
    api.getNotes.mockResolvedValue([noteDeBase({ idNote: 7 })])
    api.deleteNote.mockResolvedValueOnce({})
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Supprimer ce message'))

    expect(api.deleteNote).toHaveBeenCalledWith(7)
  })

  it('un utilisateur non admin ne peut pas supprimer le message d un autre', async () => {
    api.getNotes.mockResolvedValue([noteDeBase()])
    render(<NotesPanel />)

    await screen.findByText('Salut')
    expect(screen.queryByLabelText('Supprimer ce message')).not.toBeInTheDocument()
  })

  it('affiche une erreur quand la suppression échoue', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([noteDeBase({ emailAuteur: 'alice@example.com' })])
    api.deleteNote.mockRejectedValueOnce(new Error('echec suppression'))
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Supprimer ce message'))

    expect(await screen.findByText('echec suppression')).toBeInTheDocument()
  })

  it('permet de modifier puis d annuler l édition avec Échap', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([noteDeBase({ emailAuteur: 'alice@example.com' })])
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Modifier ce message'))
    const zone = screen.getByDisplayValue('Salut')
    await user.type(zone, '{Escape}')

    expect(screen.queryByDisplayValue('Salut')).not.toBeInTheDocument()
    expect(screen.getByText('Salut')).toBeInTheDocument()
  })

  it('enregistre l édition avec Entrée', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([noteDeBase({ idNote: 3, emailAuteur: 'alice@example.com' })])
    api.updateNote.mockResolvedValueOnce(
      noteDeBase({ idNote: 3, contenu: 'Salut modifié', emailAuteur: 'alice@example.com' }),
    )
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Modifier ce message'))
    const zone = screen.getByDisplayValue('Salut')
    await user.clear(zone)
    await user.type(zone, 'Salut modifié{Enter}')

    expect(api.updateNote).toHaveBeenCalledWith(3, 'Salut modifié')
    expect(await screen.findByText('Salut modifié')).toBeInTheDocument()
  })

  it('ne modifie que la note ciblee et laisse les autres inchangees', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([
      noteDeBase({ idNote: 3, contenu: 'Salut', emailAuteur: 'alice@example.com' }),
      noteDeBase({ idNote: 4, contenu: 'Autre message', emailAuteur: 'alice@example.com' }),
    ])
    api.updateNote.mockResolvedValueOnce(
      noteDeBase({ idNote: 3, contenu: 'Salut modifié', emailAuteur: 'alice@example.com' }),
    )
    render(<NotesPanel />)
    await screen.findByText('Autre message')

    await user.click(screen.getAllByLabelText('Modifier ce message')[0])
    const zone = screen.getByDisplayValue('Salut')
    await user.clear(zone)
    await user.type(zone, 'Salut modifié{Enter}')

    expect(await screen.findByText('Salut modifié')).toBeInTheDocument()
    expect(screen.getByText('Autre message')).toBeInTheDocument()
  })

  it('refuse d enregistrer une édition vide sans fichier', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([noteDeBase({ emailAuteur: 'alice@example.com' })])
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Modifier ce message'))
    const zone = screen.getByDisplayValue('Salut')
    await user.clear(zone)
    await user.click(screen.getByLabelText('Enregistrer'))

    expect(await screen.findByText('Le message ne peut pas être vide.')).toBeInTheDocument()
    expect(api.updateNote).not.toHaveBeenCalled()
  })

  it('affiche une erreur quand l enregistrement de l édition échoue', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([noteDeBase({ emailAuteur: 'alice@example.com' })])
    api.updateNote.mockRejectedValueOnce(new Error('echec maj'))
    render(<NotesPanel />)

    await user.click(await screen.findByLabelText('Modifier ce message'))
    await user.click(screen.getByLabelText('Enregistrer'))

    expect(await screen.findByText('echec maj')).toBeInTheDocument()
  })

  it("rejette un fichier dont l'extension n'est pas autorisée", async () => {
    api.getNotes.mockResolvedValue([])
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'virus.exe', { type: 'application/x-msdownload' })
    Object.defineProperty(input, 'files', { value: [fichier], configurable: true })
    fireEvent.change(input)

    expect(await screen.findByText('Formats acceptés : PDF, Word, Excel, PowerPoint, CSV, TXT.')).toBeInTheDocument()
    expect(api.createNoteAvecFichier).not.toHaveBeenCalled()
  })

  it('rejette un fichier trop volumineux', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'gros.pdf', { type: 'application/pdf' })
    Object.defineProperty(fichier, 'size', { value: 20 * 1024 * 1024 })
    await user.upload(input, fichier)

    expect(await screen.findByText('Le fichier ne doit pas dépasser 15 Mo.')).toBeInTheDocument()
    expect(api.createNoteAvecFichier).not.toHaveBeenCalled()
  })

  it('envoie un fichier valide', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    api.createNoteAvecFichier.mockResolvedValueOnce({})
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'doc.pdf', { type: 'application/pdf' })
    await user.upload(input, fichier)

    expect(api.createNoteAvecFichier).toHaveBeenCalled()
  })

  it('affiche une erreur quand l envoi d un fichier échoue', async () => {
    const user = userEvent.setup()
    api.getNotes.mockResolvedValue([])
    api.createNoteAvecFichier.mockRejectedValueOnce(new Error('echec envoi fichier'))
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'doc.pdf', { type: 'application/pdf' })
    await user.upload(input, fichier)

    expect(await screen.findByText('echec envoi fichier')).toBeInTheDocument()
  })

  it('désactive le bouton d envoi quand le message est vide', async () => {
    api.getNotes.mockResolvedValue([])
    render(<NotesPanel />)
    await screen.findByPlaceholderText("Écrire un message à l'équipe...")

    expect(document.querySelector('button.notes-send')).toBeDisabled()
  })
})
