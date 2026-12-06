import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useCamera } from './useCamera'

function fluxFactice() {
  const stop = vi.fn()
  return { getTracks: vi.fn(() => [{ stop }]), stop }
}

describe('useCamera', () => {
  const getUserMedia = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia },
      configurable: true,
    })
  })

  afterEach(() => {
    delete navigator.mediaDevices
  })

  it("signale une erreur si le navigateur n'expose pas getUserMedia", async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    const { result } = renderHook(() => useCamera())

    let ok
    await act(async () => {
      ok = await result.current.ouvrir()
    })

    expect(ok).toBe(false)
    expect(result.current.erreur).toBe("Ton navigateur ne permet pas d'utiliser la caméra ici.")
  })

  it('ouvre la caméra et branche le flux sur la balise video', async () => {
    const flux = fluxFactice()
    getUserMedia.mockResolvedValueOnce(flux)
    const { result } = renderHook(() => useCamera())
    result.current.videoRef.current = { srcObject: null }

    let ok
    await act(async () => {
      ok = await result.current.ouvrir()
    })

    expect(ok).toBe(true)
    expect(result.current.ouverte).toBe(true)
    expect(result.current.videoRef.current.srcObject).toBe(flux)
  })

  it("affiche un message d'erreur traduit quand l'accès est refusé", async () => {
    getUserMedia.mockRejectedValueOnce({ name: 'NotAllowedError' })
    const { result } = renderHook(() => useCamera())

    let ok
    await act(async () => {
      ok = await result.current.ouvrir()
    })

    expect(ok).toBe(false)
    expect(result.current.erreur).toMatch(/accès à la caméra a été refusé/)
  })

  it('arreter coupe les pistes du flux et repasse ouverte à false', async () => {
    const flux = fluxFactice()
    getUserMedia.mockResolvedValueOnce(flux)
    const { result } = renderHook(() => useCamera())
    await act(async () => {
      await result.current.ouvrir()
    })

    act(() => result.current.arreter())

    expect(flux.stop).toHaveBeenCalled()
    expect(result.current.ouverte).toBe(false)
  })

  it('coupe la caméra au démontage', async () => {
    const flux = fluxFactice()
    getUserMedia.mockResolvedValueOnce(flux)
    const { result, unmount } = renderHook(() => useCamera())
    await act(async () => {
      await result.current.ouvrir()
    })

    unmount()

    expect(flux.stop).toHaveBeenCalled()
  })

  it("capturer renvoie null et signale une erreur si la vidéo n'est pas prête", async () => {
    const { result } = renderHook(() => useCamera())

    let fichier
    await act(async () => {
      fichier = await result.current.capturer()
    })

    expect(fichier).toBeNull()
    expect(result.current.erreur).toBe("La caméra n'est pas encore prête, réessaie dans un instant.")
  })

  it('capturer renvoie un fichier JPEG à partir de la vidéo', async () => {
    const drawImage = vi.fn()
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage })
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) =>
      cb(new Blob(['x'], { type: 'image/jpeg' })),
    )
    const { result } = renderHook(() => useCamera())
    result.current.videoRef.current = { videoWidth: 1280, videoHeight: 720 }

    let fichier
    await act(async () => {
      fichier = await result.current.capturer()
    })

    expect(fichier).toBeInstanceOf(File)
    expect(fichier.name).toBe('visage.jpg')
    expect(drawImage).toHaveBeenCalled()
  })

  it('capturer renvoie null si le canvas ne produit pas de blob', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() })
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => cb(null))
    const { result } = renderHook(() => useCamera())
    result.current.videoRef.current = { videoWidth: 1280, videoHeight: 720 }

    let fichier
    await act(async () => {
      fichier = await result.current.capturer()
    })

    expect(fichier).toBeNull()
  })
})
