import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'
import GuideEnrolement from './GuideEnrolement'
import { api } from '../api'
import { useCamera } from '../hooks/useCamera'

vi.mock('../api', () => ({ api: { ajouterVisage: vi.fn() } }))
vi.mock('../hooks/useCamera', () => ({ useCamera: vi.fn() }))

function camaraDeBase(overrides = {}) {
  return {
    videoRef: { current: null },
    ouverte: false,
    erreur: null,
    ouvrir: vi.fn().mockResolvedValue(true),
    arreter: vi.fn(),
    capturer: vi.fn(),
    ...overrides,
  }
}

function proprietesDeBase(overrides = {}) {
  return {
    photos: [],
    minimum: 3,
    consentement: false,
    onConsentement: vi.fn(),
    onChange: vi.fn().mockResolvedValue(undefined),
    onFermer: vi.fn(),
    ...overrides,
  }
}

// Une photo par pose demandée (toutes les étapes sont alors "faites" du point de vue des props).
function photosToutesPoses() {
  return ['face', 'gauche', 'droite', 'haut', 'bas'].map((pose, i) => ({ id: i + 1, pose }))
}

async function demarrer(proprietes = {}) {
  render(<GuideEnrolement {...proprietesDeBase(proprietes)} />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Commencer/ }))
    await Promise.resolve()
  })
}

describe('GuideEnrolement', () => {
  afterEach(() => vi.useRealTimers())

  beforeEach(() => {
    vi.clearAllMocks()
    useCamera.mockReturnValue(camaraDeBase())
  })

  // ------------------------------------------------------------------------------------------ intro
  it('affiche les etapes et desactive Commencer sans consentement', () => {
    render(<GuideEnrolement {...proprietesDeBase()} />)

    expect(screen.getByText('De face')).toBeInTheDocument()
    expect(screen.getByText('En bas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Commencer/ })).toBeDisabled()
    expect(screen.getByText('Coche la case de consentement pour commencer.')).toBeInTheDocument()
  })

  it('coche le consentement appelle onConsentement', () => {
    const onConsentement = vi.fn()
    render(<GuideEnrolement {...proprietesDeBase({ onConsentement })} />)

    fireEvent.click(screen.getByRole('checkbox'))

    expect(onConsentement).toHaveBeenCalledWith(true)
  })

  it('affiche l erreur de la camera sur l ecran d intro', () => {
    useCamera.mockReturnValue(camaraDeBase({ erreur: 'Caméra indisponible' }))
    render(<GuideEnrolement {...proprietesDeBase()} />)

    expect(screen.getByText('Caméra indisponible')).toBeInTheDocument()
  })

  it('annuler depuis l intro ferme directement sans toucher a la camera', () => {
    const arreterMock = vi.fn()
    const onFermer = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ arreter: arreterMock }))
    render(<GuideEnrolement {...proprietesDeBase({ onFermer })} />)

    fireEvent.click(screen.getByText('Annuler'))

    expect(onFermer).toHaveBeenCalled()
    expect(arreterMock).not.toHaveBeenCalled()
  })

  it('passe aux etapes quand la camera s ouvre', async () => {
    await demarrer({ consentement: true })

    expect(await screen.findByText('Étape 1 sur 5')).toBeInTheDocument()
  })

  it('reste sur l intro si la camera ne s ouvre pas', async () => {
    const ouvrirMock = vi.fn().mockResolvedValue(false)
    useCamera.mockReturnValue(camaraDeBase({ ouvrir: ouvrirMock }))

    await demarrer({ consentement: true })

    await vi.waitFor(() => expect(ouvrirMock).toHaveBeenCalled())
    expect(screen.getByText('Configurer Face ID')).toBeInTheDocument()
    expect(screen.queryByText('Étape 1 sur 5')).not.toBeInTheDocument()
  })

  // ----------------------------------------------------------------------------------------- etapes
  it('affiche la premiere etape de face sans fleche, et capture apres le compte a rebours', async () => {
    const fichier = new File(['x'], 'visage.jpg', { type: 'image/jpeg' })
    const capturerMock = vi.fn().mockResolvedValue(fichier)
    const onChange = vi.fn().mockResolvedValue(undefined)
    useCamera.mockReturnValue(camaraDeBase({ capturer: capturerMock }))
    api.ajouterVisage.mockResolvedValueOnce({})
    render(<GuideEnrolement {...proprietesDeBase({ consentement: true, onChange })} />)
    fireEvent.click(screen.getByRole('button', { name: /Commencer/ }))
    await screen.findByText('Étape 1 sur 5')
    expect(document.querySelector('.guide-fleche')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Passer cette étape' })).not.toBeInTheDocument()

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /Je suis prêt/ }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })

    expect(capturerMock).toHaveBeenCalled()
    expect(api.ajouterVisage).toHaveBeenCalledWith(fichier, true, 'face')
    expect(onChange).toHaveBeenCalled()
  })

  it('ignore la fin du compte a rebours si le composant est demonte', async () => {
    const capturerMock = vi.fn().mockResolvedValue(new File(['x'], 'visage.jpg', { type: 'image/jpeg' }))
    useCamera.mockReturnValue(camaraDeBase({ capturer: capturerMock }))
    const { unmount } = render(<GuideEnrolement {...proprietesDeBase({ consentement: true })} />)
    fireEvent.click(screen.getByRole('button', { name: /Commencer/ }))
    await screen.findByText('Étape 1 sur 5')

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /Je suis prêt/ }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })

    unmount()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(capturerMock).not.toHaveBeenCalled()
  })

  it('affiche l erreur caméra pendant les etapes', async () => {
    useCamera.mockReturnValue(camaraDeBase({ erreur: 'Caméra indisponible' }))
    await demarrer({ consentement: true })
    await screen.findByText('Étape 1 sur 5')

    expect(screen.getByText('Caméra indisponible')).toBeInTheDocument()
  })

  it('affiche une fleche pour une etape directionnelle', async () => {
    await demarrer({ consentement: true, photos: [{ id: 1, pose: 'face' }] })

    expect(await screen.findByText('Étape 2 sur 5')).toBeInTheDocument()
    expect(screen.getByText('←')).toBeInTheDocument()
  })

  it('ne fait rien si la camera renvoie une image non prete', async () => {
    const capturerMock = vi.fn().mockResolvedValue(null)
    useCamera.mockReturnValue(camaraDeBase({ capturer: capturerMock }))
    render(<GuideEnrolement {...proprietesDeBase({ consentement: true })} />)
    fireEvent.click(screen.getByRole('button', { name: /Commencer/ }))
    await screen.findByText('Étape 1 sur 5')

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /Je suis prêt/ }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })

    expect(api.ajouterVisage).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: /Je suis prêt/ })).not.toBeDisabled()
  })

  it('affiche l erreur et propose de passer apres 2 echecs, puis passe a l etape suivante', async () => {
    const capturerMock = vi.fn().mockRejectedValue(new Error('Visage non détecté'))
    useCamera.mockReturnValue(camaraDeBase({ capturer: capturerMock }))
    render(<GuideEnrolement {...proprietesDeBase({ consentement: true, photos: [{ id: 1, pose: 'face' }] })} />)
    fireEvent.click(screen.getByRole('button', { name: /Commencer/ }))
    await screen.findByText('Étape 2 sur 5')

    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: /Je suis prêt/ }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(screen.getByText('Visage non détecté')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Passer cette étape' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Réessayer/ }))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(screen.getByText('Visage non détecté')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Passer cette étape' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Passer cette étape' }))

    expect(screen.getByText('Étape 3 sur 5')).toBeInTheDocument()
  })

  it('affiche Terminer pendant les etapes si le minimum de photos est deja atteint', async () => {
    const onFermer = vi.fn()
    const arreterMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ arreter: arreterMock }))
    await demarrer({
      consentement: true,
      onFermer,
      minimum: 1,
      photos: [{ id: 1, pose: 'face' }],
    })
    await screen.findByText('Étape 2 sur 5')

    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }))

    expect(arreterMock).toHaveBeenCalled()
    expect(onFermer).toHaveBeenCalled()
  })

  it('annuler pendant les etapes coupe la camera avant de fermer', async () => {
    const onFermer = vi.fn()
    const arreterMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ arreter: arreterMock }))
    await demarrer({ consentement: true, onFermer })
    await screen.findByText('Étape 1 sur 5')

    fireEvent.click(screen.getByText('Annuler'))

    expect(arreterMock).toHaveBeenCalled()
    expect(onFermer).toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------------------------- fin
  it('affiche le bilan de succes quand assez de photos ont ete prises', async () => {
    const arreterMock = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ arreter: arreterMock }))
    await demarrer({ consentement: true, photos: photosToutesPoses(), minimum: 3 })

    expect(await screen.findByText('Face ID activé')).toBeInTheDocument()
    expect(screen.getByText(/5 photos enregistrées/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reprendre/ })).not.toBeInTheDocument()
    expect(arreterMock).toHaveBeenCalled()
  })

  it('affiche le bilan incomplet et permet de reprendre', async () => {
    const ouvrirMock = vi.fn().mockResolvedValue(true)
    useCamera.mockReturnValue(camaraDeBase({ ouvrir: ouvrirMock }))
    await demarrer({ consentement: true, photos: photosToutesPoses(), minimum: 10 })

    expect(await screen.findByText('Il manque des photos')).toBeInTheDocument()
    expect(screen.getByText(/5 enregistrées/)).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reprendre/ }))
      await Promise.resolve()
    })

    expect(ouvrirMock).toHaveBeenCalledTimes(2)
  })

  it('reprendre reste sur le bilan si la camera ne se rouvre pas', async () => {
    const ouvrirMock = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    useCamera.mockReturnValue(camaraDeBase({ ouvrir: ouvrirMock }))
    await demarrer({ consentement: true, photos: photosToutesPoses(), minimum: 10 })
    await screen.findByText('Il manque des photos')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Reprendre/ }))
      await Promise.resolve()
    })

    expect(ouvrirMock).toHaveBeenCalledTimes(2)
    expect(screen.getByText('Il manque des photos')).toBeInTheDocument()
  })

  it('terminer depuis le bilan ferme la camera et le popup', async () => {
    const arreterMock = vi.fn()
    const onFermer = vi.fn()
    useCamera.mockReturnValue(camaraDeBase({ arreter: arreterMock }))
    await demarrer({ consentement: true, photos: photosToutesPoses(), minimum: 3, onFermer })
    await screen.findByText('Face ID activé')
    arreterMock.mockClear()

    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }))

    expect(arreterMock).toHaveBeenCalled()
    expect(onFermer).toHaveBeenCalled()
  })
})
