import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import VisagesProfil from './VisagesProfil'
import { api } from '../api'
import { useCamera } from '../hooks/useCamera'

vi.mock('../api', () => ({
  api: {
    getVisages: vi.fn(),
    ajouterVisage: vi.fn(),
    supprimerVisage: vi.fn(),
    supprimerTousVisages: vi.fn(),
    getVisageImage: vi.fn(),
  },
}))
vi.mock('../hooks/useCamera', () => ({ useCamera: vi.fn() }))

function camaraDeBase(overrides = {}) {
  return {
    videoRef: { current: null },
    ouverte: false,
    erreur: null,
    ouvrir: vi.fn(),
    arreter: vi.fn(),
    capturer: vi.fn(),
    ...overrides,
  }
}

describe('VisagesProfil', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    useCamera.mockReturnValue(camaraDeBase())
    URL.createObjectURL = vi.fn(() => 'blob:mock')
    URL.revokeObjectURL = vi.fn()
  })

  it('affiche le statut Face ID une fois les photos chargees', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)

    expect(await screen.findByText('Face ID non activé.')).toBeInTheDocument()
  })

  it('affiche le message Face ID activé', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: true })
    render(<VisagesProfil />)

    expect(await screen.findByText('Face ID activé.')).toBeInTheDocument()
  })

  it('affiche une erreur quand le chargement échoue', async () => {
    api.getVisages.mockRejectedValueOnce(new Error('boom visages'))
    render(<VisagesProfil />)

    expect(await screen.findByText('boom visages')).toBeInTheDocument()
  })

  it('affiche manquantes au singulier', async () => {
    api.getVisages.mockResolvedValueOnce({
      photos: [{ id: 1, pose: null }, { id: 2, pose: null }],
      maximum: 5,
      minimum: 3,
      faceIdActif: false,
    })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)

    expect(await screen.findByText('Encore 1 photo à ajouter (minimum 3).')).toBeInTheDocument()
  })

  it('affiche manquantes au pluriel', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)

    expect(await screen.findByText('Encore 3 photos à ajouter (minimum 3).')).toBeInTheDocument()
  })

  it('indique que les photos ne sont pas exploitables une fois le minimum atteint sans Face ID actif', async () => {
    api.getVisages.mockResolvedValueOnce({
      photos: [{ id: 1, pose: null }, { id: 2, pose: null }, { id: 3, pose: null }],
      maximum: 5,
      minimum: 3,
      faceIdActif: false,
    })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)

    expect(
      await screen.findByText('Les photos enregistrées ne sont pas exploitables, ajoutes-en de nouvelles.'),
    ).toBeInTheDocument()
  })

  it('propose de configurer Face ID quand aucune photo n a de pose', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [{ id: 1, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)

    expect(await screen.findByRole('button', { name: 'Configurer Face ID pas à pas' })).toBeInTheDocument()
  })

  it('affiche le libellé brut pour une pose inconnue', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [{ id: 1, pose: 'inconnue' }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)

    expect(await screen.findByText('inconnue')).toBeInTheDocument()
  })

  it('propose de refaire l enrôlement guidé quand une photo a une pose', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [{ id: 1, pose: 'face' }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)

    expect(await screen.findByRole('button', { name: 'Refaire l’enregistrement guidé' })).toBeInTheDocument()
  })

  it("ignore une image de miniature qui arrive apres le demontage", async () => {
    let resoudre
    api.getVisages.mockResolvedValueOnce({ photos: [{ id: 1, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockReturnValueOnce(new Promise((resolve) => { resoudre = resolve }))
    const { unmount } = render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    unmount()
    await act(async () => {
      resoudre(new Blob(['x']))
      await Promise.resolve()
    })
  })

  it('supprime une photo au clic sur la corbeille', async () => {
    const user = userEvent.setup()
    api.getVisages
      .mockResolvedValueOnce({ photos: [{ id: 42, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    api.supprimerVisage.mockResolvedValueOnce({})
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByLabelText('Supprimer cette photo'))

    expect(api.supprimerVisage).toHaveBeenCalledWith(42)
    expect(api.getVisages).toHaveBeenCalledTimes(2)
  })

  it('affiche une erreur quand la suppression d une photo échoue', async () => {
    const user = userEvent.setup()
    api.getVisages.mockResolvedValue({ photos: [{ id: 42, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    api.supprimerVisage.mockRejectedValueOnce(new Error('echec suppression photo'))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByLabelText('Supprimer cette photo'))

    expect(await screen.findByText('echec suppression photo')).toBeInTheDocument()
  })

  it('ne supprime pas tout si la confirmation est annulée', async () => {
    const user = userEvent.setup()
    window.confirm = vi.fn(() => false)
    api.getVisages.mockResolvedValue({ photos: [{ id: 1, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByText('Supprimer toutes mes photos'))

    expect(api.supprimerTousVisages).not.toHaveBeenCalled()
  })

  it('supprime toutes les photos après confirmation', async () => {
    const user = userEvent.setup()
    window.confirm = vi.fn(() => true)
    api.getVisages.mockResolvedValue({ photos: [{ id: 1, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    api.supprimerTousVisages.mockResolvedValueOnce({})
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByText('Supprimer toutes mes photos'))

    expect(api.supprimerTousVisages).toHaveBeenCalled()
  })

  it('affiche une erreur quand la suppression de toutes les photos échoue', async () => {
    const user = userEvent.setup()
    window.confirm = vi.fn(() => true)
    api.getVisages.mockResolvedValue({ photos: [{ id: 1, pose: null }], maximum: 5, minimum: 3, faceIdActif: false })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    api.supprimerTousVisages.mockRejectedValueOnce(new Error('echec suppression totale'))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByText('Supprimer toutes mes photos'))

    expect(await screen.findByText('echec suppression totale')).toBeInTheDocument()
  })

  it('ouvre le guide d enrôlement et masque le reste du panneau', async () => {
    const user = userEvent.setup()
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('button', { name: 'Configurer Face ID pas à pas' }))

    expect(await screen.findByRole('button', { name: /Commencer/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Utiliser la caméra/ })).not.toBeInTheDocument()
  })

  it('refuse d envoyer une photo sans consentement', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'photo.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [fichier] } })

    expect(await screen.findByText('Coche la case de consentement avant d’enregistrer une photo.')).toBeInTheDocument()
    expect(api.ajouterVisage).not.toHaveBeenCalled()
  })

  it('envoie une photo valide après consentement', async () => {
    const user = userEvent.setup()
    api.getVisages
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    api.ajouterVisage.mockResolvedValueOnce({})
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('checkbox'))
    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'photo.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [fichier] } })

    await vi.waitFor(() => expect(api.ajouterVisage).toHaveBeenCalledWith(fichier, true))
  })

  it('affiche une erreur quand l envoi d une photo échoue', async () => {
    const user = userEvent.setup()
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    api.ajouterVisage.mockRejectedValueOnce(new Error('echec envoi photo'))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('checkbox'))
    const input = document.querySelector('input[type="file"]')
    const fichier = new File(['x'], 'photo.png', { type: 'image/png' })
    fireEvent.change(input, { target: { files: [fichier] } })

    expect(await screen.findByText('echec envoi photo')).toBeInTheDocument()
  })

  it('désactive la caméra et affiche la limite atteinte', async () => {
    api.getVisages.mockResolvedValueOnce({
      photos: [{ id: 1, pose: null }, { id: 2, pose: null }],
      maximum: 2,
      minimum: 3,
      faceIdActif: false,
    })
    api.getVisageImage.mockResolvedValue(new Blob(['x']))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    expect(screen.getByRole('button', { name: /Utiliser la caméra/ })).toBeDisabled()
    expect(
      screen.getByText('Tu as atteint 2 photos : supprime-en une pour en ajouter une autre.'),
    ).toBeInTheDocument()
  })

  it('ouvre la caméra au clic', async () => {
    const user = userEvent.setup()
    const ouvrirMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ ouvrir: ouvrirMock }))
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('button', { name: /Utiliser la caméra/ }))

    expect(ouvrirMock).toHaveBeenCalled()
  })

  it('ferme la caméra au clic', async () => {
    const user = userEvent.setup()
    const arreterMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ ouverte: true, arreter: arreterMock }))
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('button', { name: 'Fermer la caméra' }))

    expect(arreterMock).toHaveBeenCalled()
  })

  it('affiche l erreur de la caméra', async () => {
    useCamera.mockReturnValue(camaraDeBase({ erreur: 'Caméra indisponible' }))
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)

    expect(await screen.findByText('Caméra indisponible')).toBeInTheDocument()
  })

  it('désactive la capture et affiche une aide sans consentement', async () => {
    useCamera.mockReturnValue(camaraDeBase({ ouverte: true }))
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    expect(screen.getByRole('button', { name: /Capturer/ })).toBeDisabled()
    expect(
      screen.getByText('Coche d’abord la case de consentement (en haut) pour pouvoir capturer.'),
    ).toBeInTheDocument()
  })

  it('capture une photo via la caméra et l envoie', async () => {
    const user = userEvent.setup()
    const capturerMock = vi.fn().mockResolvedValue(new File(['x'], 'visage.jpg', { type: 'image/jpeg' }))
    useCamera.mockReturnValue(camaraDeBase({ ouverte: true, capturer: capturerMock }))
    api.getVisages
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    api.ajouterVisage.mockResolvedValueOnce({})
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /Capturer/ }))

    expect(capturerMock).toHaveBeenCalled()
    await vi.waitFor(() => expect(api.ajouterVisage).toHaveBeenCalledWith(expect.anything(), true))
  })

  it("affiche l'état d'analyse pendant l'envoi de la capture", async () => {
    const user = userEvent.setup()
    const capturerMock = vi.fn().mockResolvedValue(new File(['x'], 'visage.jpg', { type: 'image/jpeg' }))
    useCamera.mockReturnValue(camaraDeBase({ ouverte: true, capturer: capturerMock }))
    api.getVisages
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
      .mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    let resoudre
    api.ajouterVisage.mockReturnValueOnce(new Promise((resolve) => { resoudre = resolve }))
    render(<VisagesProfil />)
    await screen.findByText('Face ID non activé.')

    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: /Capturer/ }))

    expect(await screen.findByRole('button', { name: /Analyse par l’IA…/ })).toBeInTheDocument()

    resoudre({})
    await screen.findByRole('button', { name: /Capturer/ })
  })
})
