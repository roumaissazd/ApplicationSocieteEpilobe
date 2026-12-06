import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import FaceLogin from './FaceLogin'
import { api } from '../api'
import { useCamera } from '../hooks/useCamera'

vi.mock('../api', () => ({ api: { loginVisage: vi.fn() } }))
const login = vi.fn()
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ login }) }))
vi.mock('../hooks/useCamera', () => ({ useCamera: vi.fn() }))

function camaraDeBase(overrides = {}) {
  return {
    videoRef: { current: null },
    ouverte: true,
    erreur: null,
    ouvrir: vi.fn(),
    arreter: vi.fn(),
    capturer: vi.fn().mockResolvedValue(new File(['x'], 'visage.jpg', { type: 'image/jpeg' })),
    ...overrides,
  }
}

function afficher(proprietes = {}) {
  return render(
    <MemoryRouter>
      <FaceLogin emailInitial="alice@example.com" onRetour={() => {}} {...proprietes} />
    </MemoryRouter>,
  )
}

describe('FaceLogin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useCamera.mockReturnValue(camaraDeBase())
  })

  it('capture une photo et appelle loginVisage puis login', async () => {
    const user = userEvent.setup()
    api.loginVisage.mockResolvedValueOnce({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
    afficher()

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(api.loginVisage).toHaveBeenCalledWith('alice@example.com', expect.any(File))
    expect(login).toHaveBeenCalledWith({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
  })

  it("affiche une erreur et n'appelle pas la caméra si l'email est vide", async () => {
    const user = userEvent.setup()
    const capturerMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ capturer: capturerMock }))
    afficher({ emailInitial: '' })

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(screen.getByText('Saisis ton email avant de scanner ton visage.')).toBeInTheDocument()
    expect(capturerMock).not.toHaveBeenCalled()
  })

  it('affiche une erreur si loginVisage échoue', async () => {
    const user = userEvent.setup()
    api.loginVisage.mockRejectedValueOnce(new Error('Visage non reconnu'))
    afficher()

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(await screen.findByText('Visage non reconnu')).toBeInTheDocument()
    expect(login).not.toHaveBeenCalled()
  })

  it("n'appelle pas loginVisage quand la capture échoue (photo nulle)", async () => {
    const user = userEvent.setup()
    useCamera.mockReturnValue(camaraDeBase({ capturer: vi.fn().mockResolvedValue(null) }))
    afficher()

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(api.loginVisage).not.toHaveBeenCalled()
  })

  it('affiche une erreur caméra', async () => {
    useCamera.mockReturnValue(camaraDeBase({ erreur: 'Caméra indisponible' }))
    afficher()

    expect(screen.getByText('Caméra indisponible')).toBeInTheDocument()
  })

  it("affiche l'état d'analyse pendant l'appel à loginVisage", async () => {
    const user = userEvent.setup()
    let resoudre
    api.loginVisage.mockReturnValueOnce(new Promise((resolve) => { resoudre = resolve }))
    afficher()

    await user.click(screen.getByRole('button', { name: /Scanner mon visage/ }))

    expect(await screen.findByRole('button', { name: /Analyse par l’IA…/ })).toBeDisabled()

    resoudre({ nom: 'Alice', email: 'alice@example.com', role: 'Admin' })
    await screen.findByRole('button', { name: /Scanner mon visage/ })
  })

  it('propose d activer la caméra quand elle est fermée', async () => {
    const user = userEvent.setup()
    const ouvrirMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ ouverte: false, ouvrir: ouvrirMock }))
    afficher()

    await user.click(screen.getByRole('button', { name: 'Activer la caméra' }))

    expect(ouvrirMock).toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: /Scanner mon visage/ })).not.toBeInTheDocument()
  })
})
