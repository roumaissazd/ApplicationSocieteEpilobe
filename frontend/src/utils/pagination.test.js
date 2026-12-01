import { describe, expect, it } from 'vitest'
import { pagesVisibles, plageAffichee } from './pagination'

describe('pagesVisibles', () => {
  it('affiche toutes les pages quand il y en a peu', () => {
    expect(pagesVisibles(1, 1)).toEqual([1])
    expect(pagesVisibles(3, 5)).toEqual([1, 2, 3, 4, 5])
    expect(pagesVisibles(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('met une ellipse après les premières pages', () => {
    expect(pagesVisibles(1, 40)).toEqual([1, 2, 3, 4, '…', 40])
    expect(pagesVisibles(3, 40)).toEqual([1, 2, 3, 4, '…', 40])
  })

  it('met une ellipse de chaque côté au milieu', () => {
    expect(pagesVisibles(10, 40)).toEqual([1, '…', 9, 10, 11, '…', 40])
  })

  it('met une ellipse avant les dernières pages', () => {
    expect(pagesVisibles(40, 40)).toEqual([1, '…', 37, 38, 39, 40])
    expect(pagesVisibles(38, 40)).toEqual([1, '…', 37, 38, 39, 40])
  })

  it("n'insère pas d'ellipse pour un seul numéro manquant", () => {
    expect(pagesVisibles(4, 9)).toEqual([1, 2, 3, 4, 5, '…', 9])
    expect(pagesVisibles(6, 40)).toEqual([1, '…', 5, 6, 7, '…', 40])
  })
})

describe('plageAffichee', () => {
  it('calcule la plage de lignes de la page courante', () => {
    expect(plageAffichee(1, 25, 60)).toEqual({ debut: 1, fin: 25 })
    expect(plageAffichee(3, 25, 60)).toEqual({ debut: 51, fin: 60 })
  })

  it('gère le cas sans résultat', () => {
    expect(plageAffichee(1, 25, 0)).toEqual({ debut: 0, fin: 0 })
  })
})
