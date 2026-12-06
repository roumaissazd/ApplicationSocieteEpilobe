import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import ChargementIa from './ChargementIa'

describe('ChargementIa', () => {
  afterEach(() => vi.useRealTimers())

  it("affiche une fenêtre de chargement dont le message change pendant l'attente", () => {
    vi.useFakeTimers()
    render(<ChargementIa />)

    expect(screen.getByRole('dialog', { name: "L'IA affecte les chauffeurs" })).toBeTruthy()
    expect(screen.getByText('Géolocalisation des adresses…')).toBeTruthy()

    act(() => vi.advanceTimersByTime(2800))

    expect(screen.getByText("Analyse de l'historique des chauffeurs…")).toBeTruthy()
  })
})
