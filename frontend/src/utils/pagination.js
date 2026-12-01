// Numéros de pages à afficher : toujours la première, la dernière et la page courante
// avec ses voisines ; les trous sont remplacés par une ellipse ('…').
// Ex. page 10 sur 40 → [1, '…', 9, 10, 11, '…', 40]
export function pagesVisibles(page, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1)
  }

  const gardees = new Set([1, totalPages, page - 1, page, page + 1])
  if (page <= 3) [2, 3, 4].forEach((n) => gardees.add(n))
  if (page >= totalPages - 2) [totalPages - 3, totalPages - 2, totalPages - 1].forEach((n) => gardees.add(n))

  const numeros = [...gardees].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b)

  const resultat = []
  let precedent = 0
  for (const n of numeros) {
    if (n - precedent === 2) resultat.push(precedent + 1)
    else if (n - precedent > 2) resultat.push('…')
    resultat.push(n)
    precedent = n
  }
  return resultat
}

// Plage de lignes affichée sur la page courante (1-indexée), ex. page 2 à 25/page sur 60 → { debut: 26, fin: 50 }
export function plageAffichee(page, pageSize, total) {
  if (total === 0) return { debut: 0, fin: 0 }
  return { debut: (page - 1) * pageSize + 1, fin: Math.min(page * pageSize, total) }
}
