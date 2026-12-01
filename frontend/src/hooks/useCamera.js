import { useCallback, useEffect, useRef, useState } from 'react'
import { dimensionsCapture, messageErreurCamera } from '../utils/visage'

// Caméra du navigateur : ouvre le flux, capture une image JPEG réduite, et coupe toujours la caméra
// quand on quitte l'écran. `videoRef` est à brancher sur une balise <video> (voir CameraVue).
export function useCamera() {
  const videoRef = useRef(null)
  const fluxRef = useRef(null)
  const [ouverte, setOuverte] = useState(false)
  const [erreur, setErreur] = useState(null)

  const arreter = useCallback(() => {
    fluxRef.current?.getTracks().forEach((piste) => piste.stop())
    fluxRef.current = null
    setOuverte(false)
  }, [])

  useEffect(() => arreter, [arreter])

  // Branche le flux sur la balise <video> une fois celle-ci affichée.
  useEffect(() => {
    if (ouverte && videoRef.current && fluxRef.current) {
      videoRef.current.srcObject = fluxRef.current
    }
  }, [ouverte])

  const ouvrir = useCallback(async () => {
    setErreur(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setErreur("Ton navigateur ne permet pas d'utiliser la caméra ici.")
      return false
    }
    try {
      fluxRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      setOuverte(true)
      return true
    } catch (err) {
      setErreur(messageErreurCamera(err))
      return false
    }
  }, [])

  // Image actuelle de la caméra → fichier JPEG (côté le plus long ≤ 720 px). null si la caméra n'est pas prête.
  const capturer = useCallback(
    () =>
      new Promise((resolve) => {
        const video = videoRef.current
        if (!video?.videoWidth) {
          setErreur("La caméra n'est pas encore prête, réessaie dans un instant.")
          resolve(null)
          return
        }
        const { largeur, hauteur } = dimensionsCapture(video.videoWidth, video.videoHeight)
        const canvas = document.createElement('canvas')
        canvas.width = largeur
        canvas.height = hauteur
        canvas.getContext('2d').drawImage(video, 0, 0, largeur, hauteur)
        canvas.toBlob(
          (blob) => resolve(blob ? new File([blob], 'visage.jpg', { type: 'image/jpeg' }) : null),
          'image/jpeg',
          0.9,
        )
      }),
    [],
  )

  return { videoRef, ouverte, erreur, setErreur, ouvrir, arreter, capturer }
}
