// Taille maximale (côté le plus long) d'une photo de visage capturée : assez pour la reconnaissance
// faciale, bien en dessous de la limite d'envoi de 3 Mo.
export const COTE_MAX_CAPTURE = 720

// Réduit (jamais agrandit) des dimensions pour que le plus grand côté ne dépasse pas `max`, en gardant
// les proportions. Ex. 1920×1080 → 720×405.
export function dimensionsCapture(largeur, hauteur, max = COTE_MAX_CAPTURE) {
  if (!largeur || !hauteur) return { largeur: 0, hauteur: 0 }
  const echelle = Math.min(1, max / Math.max(largeur, hauteur))
  return { largeur: Math.round(largeur * echelle), hauteur: Math.round(hauteur * echelle) }
}

// Message lisible pour une erreur d'accès à la caméra (getUserMedia).
export function messageErreurCamera(erreur) {
  switch (erreur?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return "L'accès à la caméra a été refusé : autorise-le dans ton navigateur (icône de cadenas, à gauche de l'adresse)."
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Aucune caméra détectée sur cet appareil. Tu peux importer une photo à la place.'
    case 'NotReadableError':
      return 'La caméra est utilisée par une autre application : ferme-la puis réessaie.'
    default:
      return "Impossible d'ouvrir la caméra. Tu peux importer une photo à la place."
  }
}
