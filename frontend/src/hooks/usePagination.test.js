import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { usePagination } from './usePagination'

describe('usePagination', () => {
  it('pagine les donnees et calcule le nombre total de pages', () => {
    const data = Array.from({ length: 55 }, (_, i) => i)
    const { result } = renderHook(() => usePagination(data, 25))

    expect(result.current.total).toBe(55)
    expect(result.current.totalPages).toBe(3)
    expect(result.current.page).toBe(1)
    expect(result.current.pageData).toHaveLength(25)
    expect(result.current.pageData[0]).toBe(0)
  })

  it('setPage change la page affichee', () => {
    const data = Array.from({ length: 55 }, (_, i) => i)
    const { result } = renderHook(() => usePagination(data, 25))

    act(() => result.current.setPage(2))

    expect(result.current.page).toBe(2)
    expect(result.current.pageData[0]).toBe(25)
  })

  it('revient a la page 1 si la taille des donnees change', () => {
    const { result, rerender } = renderHook(({ data }) => usePagination(data, 25), {
      initialProps: { data: Array.from({ length: 55 }, (_, i) => i) },
    })
    act(() => result.current.setPage(2))
    expect(result.current.page).toBe(2)

    rerender({ data: Array.from({ length: 10 }, (_, i) => i) })

    expect(result.current.page).toBe(1)
  })

  it('setPageSize change la taille de page et revient a la page 1', () => {
    const data = Array.from({ length: 55 }, (_, i) => i)
    const { result } = renderHook(() => usePagination(data, 25))
    act(() => result.current.setPage(2))

    act(() => result.current.setPageSize(10))

    expect(result.current.pageSize).toBe(10)
    expect(result.current.page).toBe(1)
  })

  it('la page courante ne depasse jamais le nombre total de pages', () => {
    const data = Array.from({ length: 5 }, (_, i) => i)
    const { result } = renderHook(() => usePagination(data, 25))

    expect(result.current.totalPages).toBe(1)
    expect(result.current.page).toBe(1)
  })
})
