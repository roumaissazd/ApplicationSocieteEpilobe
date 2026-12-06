import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useColonnesVisibles } from './useColonnesVisibles'

const COLONNES = [
  { key: 'nom', label: 'Nom' },
  { key: 'email', label: 'Email' },
  { key: 'tel', label: 'Téléphone', defaut: false },
]

describe('useColonnesVisibles', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('utilise les colonnes par defaut (defaut !== false) quand rien n est memorise', () => {
    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    expect(result.current.visibles).toEqual(['nom', 'email'])
  })

  it('restaure les colonnes memorisees valides', () => {
    localStorage.setItem('cle-test', JSON.stringify(['email', 'tel']))

    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    expect(result.current.visibles).toEqual(['email', 'tel'])
  })

  it('ignore les colonnes memorisees qui ne correspondent plus a aucune colonne connue', () => {
    localStorage.setItem('cle-test', JSON.stringify(['disparue']))

    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    expect(result.current.visibles).toEqual(['nom', 'email'])
  })

  it('ignore un contenu memorise invalide (JSON illisible)', () => {
    localStorage.setItem('cle-test', '{bad json')

    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    expect(result.current.visibles).toEqual(['nom', 'email'])
  })

  it('persiste le changement de colonnes visibles', () => {
    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    act(() => result.current.setVisibles(['nom']))

    expect(result.current.visibles).toEqual(['nom'])
    expect(JSON.parse(localStorage.getItem('cle-test'))).toEqual(['nom'])
  })

  it('reinitialiser revient aux colonnes par defaut', () => {
    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))
    act(() => result.current.setVisibles(['tel']))

    act(() => result.current.reinitialiser())

    expect(result.current.visibles).toEqual(['nom', 'email'])
  })

  it('ignore une erreur d ecriture dans le localStorage', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('indisponible')
    })
    const { result } = renderHook(() => useColonnesVisibles('cle-test', COLONNES))

    expect(() => act(() => result.current.setVisibles(['nom']))).not.toThrow()

    spy.mockRestore()
  })
})
