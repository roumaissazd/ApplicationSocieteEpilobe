const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
const MOIS_LONGS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
]

// 'aaaa-mm' (par mois) ou 'aaaa-mm-jj' (par jour) → [année, mois (1-12), jour | null]
function decouper(periode) {
  const [annee, mois, jour] = periode.split('-').map(Number)
  return [annee, mois, jour ?? null]
}

// Étiquette courte pour l'axe d'un graphique : « janv. 2023 » ou « 05/07 ».
export function libellePeriode(periode, granularite) {
  const [annee, mois, jour] = decouper(periode)
  if (granularite === 'jour') {
    return `${String(jour).padStart(2, '0')}/${String(mois).padStart(2, '0')}`
  }
  return `${MOIS_COURTS[mois - 1]} ${annee}`
}

// Étiquette complète pour l'infobulle : « juillet 2026 » ou « 5 juillet 2026 ».
export function libellePeriodeLong(periode, granularite) {
  const [annee, mois, jour] = decouper(periode)
  if (granularite === 'jour') return `${jour} ${MOIS_LONGS[mois - 1]} ${annee}`
  return `${MOIS_LONGS[mois - 1]} ${annee}`
}

export const formatNombre = (n) => new Intl.NumberFormat('fr-FR').format(n ?? 0)

export const formatMontant = (n) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n ?? 0)

// Montant compact pour l'axe : 157 661 → « 158 k€ », 1 234 567 → « 1,2 M€ ».
export function formatMontantAxe(n) {
  const montant = n ?? 0
  const valeur = Math.abs(montant)
  if (valeur >= 1_000_000) return `${(montant / 1_000_000).toFixed(1).replace('.', ',')} M€`
  if (valeur >= 1_000) return `${Math.round(montant / 1_000)} k€`
  return `${Math.round(montant)} €`
}

// Tronque un libellé trop long (noms de clients) avec « … ».
export function tronquer(texte, max = 26) {
  const t = texte ?? ''
  return t.length > max ? `${t.slice(0, max - 1)}…` : t
}
