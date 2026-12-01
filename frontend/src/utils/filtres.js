// Valeur spéciale d'un filtre : « champ vide / non renseigné ».
export const VALEUR_VIDE = '__vide__'

const texte = (valeur) => (valeur ?? '').toString().trim()

// Options d'une liste déroulante : valeurs distinctes non vides (triées), plus « Non renseigné »
// si `avecVide` et qu'au moins une ligne n'a pas de valeur.
export function optionsDistinctes(lignes, champ, { avecVide = false } = {}) {
  const valeurs = [...new Set(lignes.map((l) => texte(l[champ])).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'fr', { sensitivity: 'base' }),
  )
  const options = valeurs.map((v) => ({ value: v, label: v }))
  if (avecVide && lignes.some((l) => !texte(l[champ]))) {
    options.push({ value: VALEUR_VIDE, label: 'Non renseigné' })
  }
  return options
}

// `definitions` : [{ cle, champ }] ; `valeurs` : { [cle]: '' | valeur | VALEUR_VIDE }.
// Un filtre vide ('') ne restreint rien ; les filtres posés se combinent (ET).
export function appliquerFiltres(lignes, definitions, valeurs) {
  const poses = definitions.filter((d) => valeurs[d.cle])
  if (poses.length === 0) return lignes

  return lignes.filter((ligne) =>
    poses.every((d) => {
      const valeur = texte(ligne[d.champ])
      return valeurs[d.cle] === VALEUR_VIDE ? valeur === '' : valeur === valeurs[d.cle]
    }),
  )
}

export function valeursVides(definitions) {
  return Object.fromEntries(definitions.map((d) => [d.cle, '']))
}
