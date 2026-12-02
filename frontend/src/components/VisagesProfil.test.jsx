import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import VisagesProfil from './VisagesProfil'
import { api } from '../api'

vi.mock('../api', () => ({ api: { getVisages: vi.fn() } }))
vi.mock('../hooks/useCamera', () => ({
  useCamera: () => ({
    videoRef: { current: null },
    ouverte: false,
    erreur: null,
    ouvrir: vi.fn(),
    arreter: vi.fn(),
    capturer: vi.fn(),
  }),
}))

describe('VisagesProfil', () => {
  it('affiche le statut Face ID une fois les photos chargees', async () => {
    api.getVisages.mockResolvedValueOnce({ photos: [], maximum: 5, minimum: 3, faceIdActif: false })
    render(<VisagesProfil />)

    expect(await screen.findByText('Face ID non activé.')).toBeInTheDocument()
  })
})
