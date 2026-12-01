import { describe, expect, it } from 'vitest'
import { estMotDePasseValide } from './passwordPolicy'

describe('estMotDePasseValide', () => {
  it.each([
    'Test1234*',
    'Azerty1@',
    'MotDePa9-',
    'Abcdef1*',
  ])('accepte %s (conforme à la politique)', (motDePasse) => {
    expect(estMotDePasseValide(motDePasse)).toBe(true)
  })

  it.each([
    [undefined, 'valeur non definie'],
    ['', 'chaine vide'],
    ['Ab1*xy', 'trop court'],
    ['aaaaaaaa1*', 'pas de majuscule'],
    ['AAAAAAAA1*', 'pas de minuscule'],
    ['Abcdefgh*', 'pas de chiffre'],
    ['Abcdefgh1', 'pas de caractere special'],
  ])('rejette %s (%s)', (motDePasse) => {
    expect(estMotDePasseValide(motDePasse)).toBe(false)
  })
})
