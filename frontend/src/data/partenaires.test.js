import { describe, expect, it } from 'vitest'
import { PARTENAIRES } from './partenaires'

describe('PARTENAIRES', () => {
  it('liste au moins un partenaire avec les champs attendus', () => {
    expect(PARTENAIRES.length).toBeGreaterThan(0)
    for (const partenaire of PARTENAIRES) {
      expect(partenaire.nom).toBeTruthy()
      expect(partenaire.contact).toBeTruthy()
      expect(partenaire.telephone).toBeTruthy()
      expect(partenaire.email).toBeTruthy()
      expect(partenaire.ville).toBeTruthy()
    }
  })
})
