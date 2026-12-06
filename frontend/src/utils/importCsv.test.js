import { describe, expect, it } from 'vitest'
import { estFichierCsv, formaterTaille } from './importCsv'

describe('estFichierCsv', () => {
  it('accepte .csv quelle que soit la casse, refuse le reste', () => {
    expect(estFichierCsv('export.csv')).toBe(true)
    expect(estFichierCsv('EXPORT.CSV')).toBe(true)
    expect(estFichierCsv('export.xlsx')).toBe(false)
    expect(estFichierCsv('csv')).toBe(false)
    expect(estFichierCsv(undefined)).toBe(false)
  })
})

describe('formaterTaille', () => {
  it('choisit une unité lisible', () => {
    expect(formaterTaille(500)).toBe('500 o')
    expect(formaterTaille(1536)).toBe('1,5 Ko')
    expect(formaterTaille(70 * 1024 * 1024)).toBe('70,0 Mo')
  })

  it('renvoie une chaine vide pour une taille invalide', () => {
    expect(formaterTaille(NaN)).toBe('')
    expect(formaterTaille(Infinity)).toBe('')
    expect(formaterTaille(-5)).toBe('')
  })
})
