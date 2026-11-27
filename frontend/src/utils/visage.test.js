import { describe, expect, it } from 'vitest'
import { dimensionsCapture, messageErreurCamera } from './visage'

describe('dimensionsCapture', () => {
  it('réduit en gardant les proportions', () => {
    expect(dimensionsCapture(1920, 1080)).toEqual({ largeur: 720, hauteur: 405 })
    expect(dimensionsCapture(1080, 1920)).toEqual({ largeur: 405, hauteur: 720 })
  })

  it("n'agrandit jamais une petite image", () => {
    expect(dimensionsCapture(400, 300)).toEqual({ largeur: 400, hauteur: 300 })
  })

  it('gère une vidéo pas encore prête', () => {
    expect(dimensionsCapture(0, 0)).toEqual({ largeur: 0, hauteur: 0 })
  })
})

describe('messageErreurCamera', () => {
  it('explique le refus, l\'absence de caméra et le cas général', () => {
    expect(messageErreurCamera({ name: 'NotAllowedError' })).toMatch(/refusé/)
    expect(messageErreurCamera({ name: 'NotFoundError' })).toMatch(/Aucune caméra/)
    expect(messageErreurCamera({ name: 'NotReadableError' })).toMatch(/autre application/)
    expect(messageErreurCamera(new Error('x'))).toMatch(/Impossible/)
  })
})
