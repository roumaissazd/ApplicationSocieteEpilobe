import { describe, expect, it } from 'vitest'
import { formatMontant, formatMontantAxe, formatNombre, libellePeriode, libellePeriodeLong, tronquer } from './statistiques'

describe('libellePeriode', () => {
  it('formate un mois', () => {
    expect(libellePeriode('2023-01', 'mois')).toBe('janv. 2023')
    expect(libellePeriode('2026-08', 'mois')).toBe('août 2026')
  })

  it('formate un jour en jj/mm', () => {
    expect(libellePeriode('2026-07-05', 'jour')).toBe('05/07')
  })
})

describe('libellePeriodeLong', () => {
  it('écrit le mois ou la date en toutes lettres', () => {
    expect(libellePeriodeLong('2026-07', 'mois')).toBe('juillet 2026')
    expect(libellePeriodeLong('2026-07-05', 'jour')).toBe('5 juillet 2026')
  })
})

describe('formatMontantAxe', () => {
  it('compacte les montants', () => {
    expect(formatMontantAxe(950)).toBe('950 €')
    expect(formatMontantAxe(157661)).toBe('158 k€')
    expect(formatMontantAxe(1234567)).toBe('1,2 M€')
  })

  it('traite l absence de valeur comme 0', () => {
    expect(formatMontantAxe(undefined)).toBe(formatMontantAxe(0))
  })
})

describe('formatNombre', () => {
  it('traite l absence de valeur comme 0', () => {
    expect(formatNombre(undefined)).toBe(formatNombre(0))
  })
})

describe('formatMontant', () => {
  it('traite l absence de valeur comme 0', () => {
    expect(formatMontant(undefined)).toBe(formatMontant(0))
  })
})

describe('tronquer', () => {
  it('laisse les textes courts et coupe les longs', () => {
    expect(tronquer('NATIXIS', 10)).toBe('NATIXIS')
    expect(tronquer("Ministère de l'économie et des finances", 12)).toBe("Ministère d…")
    expect(tronquer(undefined)).toBe('')
  })
})
