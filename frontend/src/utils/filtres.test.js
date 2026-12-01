import { describe, expect, it } from 'vitest'
import { VALEUR_VIDE, appliquerFiltres, optionsDistinctes, valeursVides } from './filtres'

const lignes = [
  { id: 1, type: 'Prospect', categorie: 'Epilobe' },
  { id: 2, type: 'En compte', categorie: 'AIRPORT' },
  { id: 3, type: 'Prospect', categorie: '' },
  { id: 4, type: 'En compte', categorie: '  Epilobe ' },
]
const ids = (liste) => liste.map((l) => l.id)
const defs = [
  { cle: 'type', champ: 'type' },
  { cle: 'categorie', champ: 'categorie' },
]

describe('optionsDistinctes', () => {
  it('renvoie les valeurs distinctes non vides, triées, sans doublon dû aux espaces', () => {
    expect(optionsDistinctes(lignes, 'categorie')).toEqual([
      { value: 'AIRPORT', label: 'AIRPORT' },
      { value: 'Epilobe', label: 'Epilobe' },
    ])
  })

  it('ajoute « Non renseigné » seulement si demandé et s\'il y a des lignes vides', () => {
    expect(optionsDistinctes(lignes, 'categorie', { avecVide: true }).at(-1)).toEqual({
      value: VALEUR_VIDE,
      label: 'Non renseigné',
    })
    expect(optionsDistinctes(lignes, 'type', { avecVide: true })).toHaveLength(2)
  })
})

describe('appliquerFiltres', () => {
  it('ne filtre rien quand tout est vide', () => {
    expect(ids(appliquerFiltres(lignes, defs, valeursVides(defs)))).toEqual([1, 2, 3, 4])
  })

  it('filtre sur une valeur', () => {
    expect(ids(appliquerFiltres(lignes, defs, { type: 'Prospect', categorie: '' }))).toEqual([1, 3])
  })

  it('combine plusieurs filtres (ET), en ignorant les espaces autour des valeurs', () => {
    expect(ids(appliquerFiltres(lignes, defs, { type: 'En compte', categorie: 'Epilobe' }))).toEqual([4])
  })

  it('filtre les valeurs non renseignées', () => {
    expect(ids(appliquerFiltres(lignes, defs, { type: '', categorie: VALEUR_VIDE }))).toEqual([3])
  })
})

describe('valeursVides', () => {
  it('crée un objet de filtres vides', () => {
    expect(valeursVides(defs)).toEqual({ type: '', categorie: '' })
  })
})
