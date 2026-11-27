// Même limite que l'API (150 Mo par fichier).
export const TAILLE_MAX_CSV = 150 * 1024 * 1024

export function estFichierCsv(nom) {
  return /\.csv$/i.test(nom ?? '')
}

// 1536 → « 1,5 Ko », 70 000 000 → « 66,8 Mo ».
export function formaterTaille(octets) {
  if (!Number.isFinite(octets) || octets < 0) return ''
  if (octets < 1024) return `${octets} o`
  const unites = ['Ko', 'Mo', 'Go']
  let valeur = octets / 1024
  let i = 0
  while (valeur >= 1024 && i < unites.length - 1) {
    valeur /= 1024
    i++
  }
  return `${valeur.toFixed(1).replace('.', ',')} ${unites[i]}`
}
