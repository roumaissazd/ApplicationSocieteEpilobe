import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { NotesUnreadProvider, useNotesUnread } from './NotesUnreadContext'
import { api } from '../api'
import { useAuth } from './AuthContext'

vi.mock('../api', () => ({ api: { getNotesCompteur: vi.fn(), marquerNotesVues: vi.fn() } }))
vi.mock('./AuthContext', () => ({ useAuth: vi.fn() }))

function Consommateur() {
  const { nonLus, marquerVu } = useNotesUnread()
  return (
    <div>
      <div data-testid="non-lus">{nonLus}</div>
      <button onClick={marquerVu}>marquer</button>
    </div>
  )
}

describe('NotesUnreadProvider', () => {
  beforeEach(() => {
    api.getNotesCompteur.mockReset()
    api.marquerNotesVues.mockReset()
    useAuth.mockReturnValue({ canWrite: true })
  })

  afterEach(() => {
    vi.useRealTimers()
    delete window.AudioContext
  })

  it("ne charge rien si l'utilisateur ne peut pas ecrire", () => {
    useAuth.mockReturnValue({ canWrite: false })
    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )

    expect(screen.getByTestId('non-lus')).toHaveTextContent('0')
    expect(api.getNotesCompteur).not.toHaveBeenCalled()
  })

  it('charge le compteur au montage sans jouer de son la premiere fois', async () => {
    api.getNotesCompteur.mockResolvedValue({ nonLus: 3 })
    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )

    expect(await screen.findByText('3')).toBeInTheDocument()
  })

  it('joue un son quand le compteur augmente lors d un rafraichissement', async () => {
    vi.useFakeTimers()
    class FakeAudioContext {
      constructor() {
        this.currentTime = 0
        this.destination = {}
      }
      createOscillator() {
        return { type: '', frequency: { setValueAtTime: vi.fn() }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
      }
      createGain() {
        return { gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() }, connect: vi.fn() }
      }
    }
    window.AudioContext = FakeAudioContext
    api.getNotesCompteur.mockResolvedValueOnce({ nonLus: 2 }).mockResolvedValueOnce({ nonLus: 5 })

    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('2')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('5')
  })

  it('met a jour le compteur meme si la lecture du son echoue (API absente)', async () => {
    vi.useFakeTimers()
    expect(window.AudioContext).toBeUndefined()
    api.getNotesCompteur.mockResolvedValueOnce({ nonLus: 2 }).mockResolvedValueOnce({ nonLus: 5 })

    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('2')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('5')
  })

  it('ne joue pas de son quand le compteur ne fait que baisser', async () => {
    vi.useFakeTimers()
    api.getNotesCompteur.mockResolvedValueOnce({ nonLus: 5 }).mockResolvedValueOnce({ nonLus: 3 })

    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('5')

    await act(async () => {
      await vi.advanceTimersByTimeAsync(8000)
    })
    expect(screen.getByTestId('non-lus')).toHaveTextContent('3')
  })

  it("ignore une reponse qui arrive apres le demontage", async () => {
    let resoudre
    api.getNotesCompteur.mockReturnValueOnce(new Promise((resolve) => { resoudre = resolve }))
    const { unmount } = render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )

    unmount()
    await act(async () => {
      resoudre({ nonLus: 7 })
      await Promise.resolve()
    })
  })

  it('ignore silencieusement un echec de chargement du compteur', async () => {
    api.getNotesCompteur.mockRejectedValue(new Error('reseau'))
    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )

    await act(async () => {})

    expect(screen.getByTestId('non-lus')).toHaveTextContent('0')
  })

  it('marquerVu remet le compteur a 0 et appelle l API', async () => {
    const user = userEvent.setup()
    api.getNotesCompteur.mockResolvedValue({ nonLus: 4 })
    api.marquerNotesVues.mockResolvedValue()
    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )
    await screen.findByText('4')

    await user.click(screen.getByRole('button', { name: 'marquer' }))

    expect(screen.getByTestId('non-lus')).toHaveTextContent('0')
    expect(api.marquerNotesVues).toHaveBeenCalled()
  })

  it('marquerVu ignore silencieusement un echec de l API', async () => {
    const user = userEvent.setup()
    api.getNotesCompteur.mockResolvedValue({ nonLus: 4 })
    api.marquerNotesVues.mockRejectedValue(new Error('reseau'))
    render(
      <NotesUnreadProvider>
        <Consommateur />
      </NotesUnreadProvider>,
    )
    await screen.findByText('4')

    await user.click(screen.getByRole('button', { name: 'marquer' }))

    expect(screen.getByTestId('non-lus')).toHaveTextContent('0')
  })

  it('useNotesUnread hors provider leve une erreur explicite', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(() => render(<Consommateur />)).toThrow('useNotesUnread doit être utilisé dans un NotesUnreadProvider')

    spy.mockRestore()
  })
})
