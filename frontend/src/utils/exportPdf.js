import { jsPDF } from 'jspdf'
import html2canvas from 'html2canvas'

async function logoEnDataUrl() {
  const img = new Image()
  img.src = '/favicon.svg'
  await new Promise((resolve, reject) => {
    img.onload = resolve
    img.onerror = reject
  })
  const taille = 128
  const canvas = document.createElement('canvas')
  canvas.width = taille
  canvas.height = taille
  canvas.getContext('2d').drawImage(img, 0, 0, taille, taille)
  return canvas.toDataURL('image/png')
}

// Exporte un élément du DOM (le panneau d'un popup de statistiques) en PDF : logo EPILOBE en
// en-tête, puis une capture de tout son contenu — y compris la partie actuellement masquée par le
// défilement, pas juste ce qui est visible à l'écran au moment du clic.
export async function exporterElementEnPdf(element, nomFichier) {
  const stylesOriginaux = {
    maxHeight: element.style.maxHeight,
    overflowY: element.style.overflowY,
    height: element.style.height,
  }
  element.style.maxHeight = 'none'
  element.style.overflowY = 'visible'
  element.style.height = 'auto'

  let logo = null
  try {
    logo = await logoEnDataUrl()
  } catch {
    // Pas de logo disponible : le PDF se fait quand même, juste sans l'image en en-tête.
  }

  try {
    const canvas = await html2canvas(element, { scale: 2, useCORS: true })

    const pdf = new jsPDF({ orientation: 'p', unit: 'pt', format: 'a4' })
    const largeurPage = pdf.internal.pageSize.getWidth()
    const hauteurPage = pdf.internal.pageSize.getHeight()
    const marge = 24

    let y = marge
    if (logo) {
      pdf.addImage(logo, 'PNG', marge, y, 28, 28)
      pdf.setFontSize(14)
      pdf.text('EPILOBE', marge + 36, y + 19)
      y += 28 + 16
    }

    const largeurImage = largeurPage - marge * 2
    const ratio = largeurImage / canvas.width
    const hauteurDispoPremierePage = hauteurPage - y - marge
    const hauteurDispoPageSuivante = hauteurPage - marge * 2

    let positionSourcePx = 0
    let dabord = true
    while (positionSourcePx < canvas.height) {
      const hauteurDispoPt = dabord ? hauteurDispoPremierePage : hauteurDispoPageSuivante
      const hauteurTranchePx = Math.max(1, Math.min(canvas.height - positionSourcePx, hauteurDispoPt / ratio))

      const tranche = document.createElement('canvas')
      tranche.width = canvas.width
      tranche.height = hauteurTranchePx
      tranche
        .getContext('2d')
        .drawImage(canvas, 0, positionSourcePx, canvas.width, hauteurTranchePx, 0, 0, canvas.width, hauteurTranchePx)

      if (!dabord) {
        pdf.addPage()
        y = marge
      }
      pdf.addImage(tranche.toDataURL('image/png'), 'PNG', marge, y, largeurImage, hauteurTranchePx * ratio)

      positionSourcePx += hauteurTranchePx
      dabord = false
    }

    pdf.save(nomFichier)
  } finally {
    element.style.maxHeight = stylesOriginaux.maxHeight
    element.style.overflowY = stylesOriginaux.overflowY
    element.style.height = stylesOriginaux.height
  }
}
