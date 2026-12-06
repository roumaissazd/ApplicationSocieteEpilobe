import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ResumeJourneeIa from './ResumeJourneeIa'
import { api } from '../api'

vi.mock('../api', () => ({ api: { genererResumeJournee: vi.fn(), envoyerResumeJournee: vi.fn() } }))

const resume = {
  date: '2026-12-03',
  jour: 'Jeudi 3 décembre 2026',
  totalCourses: 210,
  indicateurs: [{ libelle: 'Courses au total', valeur: '210' }],
  pointsAttention: ['12 course(s) maintenue(s) n’ont aucun chauffeur affecté.'],
  texte: '210 courses étaient prévues ce jeudi.',
  texteIa: true,
}

describe('ResumeJourneeIa', () => {
  beforeEach(() => vi.clearAllMocks())

  it('génère le résumé de la date choisie puis l’envoie par e-mail', async () => {
    const user = userEvent.setup()
    api.genererResumeJournee.mockResolvedValueOnce(resume)
    api.envoyerResumeJournee.mockResolvedValueOnce({ destinataire: 'planif@epilobe.test' })
    render(<ResumeJourneeIa dateMin="2023-01-01" dateMax="2026-12-03" />)

    expect(screen.queryByRole('button', { name: /Envoyer par e-mail/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: /Générer le résumé/ }))

    expect(api.genererResumeJournee).toHaveBeenCalledWith('2026-12-03')
    expect(screen.getByText('210 courses étaient prévues ce jeudi.')).toBeTruthy()
    expect(screen.getByText(/aucun chauffeur affecté/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: /Envoyer par e-mail/ }))

    expect(api.envoyerResumeJournee).toHaveBeenCalledWith('2026-12-03')
    expect(screen.getByText('Résumé envoyé à planif@epilobe.test.')).toBeTruthy()
  })

  it('affiche l’erreur si la génération échoue', async () => {
    const user = userEvent.setup()
    api.genererResumeJournee.mockRejectedValueOnce(new Error('Service indisponible'))
    render(<ResumeJourneeIa dateMin="" dateMax="2026-12-03" />)

    await user.click(screen.getByRole('button', { name: /Générer le résumé/ }))

    expect(screen.getByText('Service indisponible')).toBeTruthy()
  })
})
