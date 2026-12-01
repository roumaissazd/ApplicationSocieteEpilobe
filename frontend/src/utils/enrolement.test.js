import { describe, expect, it } from 'vitest'
import { ETAPES, etapesFaites, peutPasser, prochaineEtape } from './enrolement'

describe('etapesFaites', () => {
  it('ne compte que les photos prises pendant une étape guidée', () => {
    const photos = [{ pose: 'face' }, { pose: null }, { pose: 'droite' }]
    expect(etapesFaites(photos)).toEqual(['face', 'droite'])
    expect(etapesFaites(undefined)).toEqual([])
  })
})

describe('prochaineEtape', () => {
  it('commence par « de face » puis suit l’ordre', () => {
    expect(prochaineEtape([]).cle).toBe('face')
    expect(prochaineEtape([{ pose: 'face' }]).cle).toBe('gauche')
    expect(prochaineEtape([{ pose: 'face' }, { pose: 'gauche' }]).cle).toBe('droite')
  })

  it('saute les étapes passées et finit à null', () => {
    expect(prochaineEtape([{ pose: 'face' }], ['gauche']).cle).toBe('droite')
    const toutes = ETAPES.map((e) => ({ pose: e.cle }))
    expect(prochaineEtape(toutes)).toBeNull()
  })
})

describe('peutPasser', () => {
  it('propose de passer après 2 échecs, sauf « de face »', () => {
    expect(peutPasser('gauche', 1)).toBe(false)
    expect(peutPasser('gauche', 2)).toBe(true)
    expect(peutPasser('face', 5)).toBe(false)
  })
})
