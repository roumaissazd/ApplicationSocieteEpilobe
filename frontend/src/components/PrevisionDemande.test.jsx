import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PrevisionDemande from './PrevisionDemande'
import { api } from '../api'
import { exporterElementEnPdf } from '../utils/exportPdf'

vi.mock('../api', () => ({ api: { getPrevisionDemande: vi.fn() } }))
vi.mock('../utils/exportPdf', () => ({ exporterElementEnPdf: vi.fn() }))

describe('PrevisionDemande', () => {
  it('affiche la prevision du jour par defaut une fois chargee', async () => {
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [{ date: '2026-01-10', predit: 8, reel: 9, base: 7 }],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)

    expect(await screen.findByText('Prédiction IA du nombre de courses')).toBeInTheDocument()
    expect(screen.getByText(/missions prédites/)).toBeInTheDocument()
  })

  it('affiche une erreur quand le chargement échoue', async () => {
    api.getPrevisionDemande.mockRejectedValueOnce(new Error('boom prevision'))
    render(<PrevisionDemande onFermer={() => {}} />)

    expect(await screen.findByText('boom prevision')).toBeInTheDocument()
  })

  it('ferme au clic sur le bouton Fermer', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    api.getPrevisionDemande.mockResolvedValueOnce({ previsions: [], validation: [], precisionPourcentage: 90 })
    render(<PrevisionDemande onFermer={onFermer} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByLabelText('Fermer'))

    expect(onFermer).toHaveBeenCalled()
  })

  it('ferme avec Échap quand aucun popup n est ouvert', async () => {
    const onFermer = vi.fn()
    api.getPrevisionDemande.mockResolvedValueOnce({ previsions: [], validation: [], precisionPourcentage: 90 })
    render(<PrevisionDemande onFermer={onFermer} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(onFermer).toHaveBeenCalled()
  })

  it('ouvre et ferme le popup de fiabilité du modèle', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByLabelText("Plus d'infos sur la fiabilité du modèle"))

    expect(await screen.findByText('87 %')).toBeInTheDocument()
    expect(screen.getByText('Fiabilité du modèle')).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByText('Fiabilité du modèle')).not.toBeInTheDocument()
  })

  it('exporte en PDF au clic', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByLabelText('Exporter en PDF'))

    expect(exporterElementEnPdf).toHaveBeenCalled()
  })

  it('affiche une erreur quand l export PDF échoue', async () => {
    const user = userEvent.setup()
    exporterElementEnPdf.mockRejectedValueOnce(new Error('echec export'))
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByLabelText('Exporter en PDF'))

    expect(await screen.findByText('echec export')).toBeInTheDocument()
  })

  it('navigue au mois suivant et précédent', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-02-05', predit: 4 }],
      validation: [{ date: '2026-01-10', predit: 8, reel: 9, base: 7 }],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    expect(screen.getByText('février')).toBeInTheDocument()
    expect(screen.getByLabelText('Mois suivant')).toBeDisabled()

    await user.click(screen.getByLabelText('Mois précédent'))

    expect(screen.getByText('janvier')).toBeInTheDocument()
    expect(screen.getByLabelText('Mois précédent')).toBeDisabled()

    await user.click(screen.getByLabelText('Mois suivant'))

    expect(screen.getByText('février')).toBeInTheDocument()
  })

  it('sélectionne un autre jour du calendrier', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [
        { date: '2026-01-20', predit: 12 },
        { date: '2026-01-21', predit: 20 },
      ],
      validation: [],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByRole('button', { name: '21', pressed: false }))

    expect(screen.getByText(/20 missions prédites/)).toBeInTheDocument()
  })

  it('affiche la barre Réel pour un jour déjà observé', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2026-01-20', predit: 12 }],
      validation: [{ date: '2026-01-10', predit: 8, reel: 9, base: 7 }],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByRole('button', { name: '10', pressed: false }))

    expect(screen.getByText('Réel')).toBeInTheDocument()
    expect(screen.getByText(/9 réellement observées/)).toBeInTheDocument()
  })

  it('n affiche pas de calendrier quand il n y a aucune donnée', async () => {
    api.getPrevisionDemande.mockResolvedValueOnce({ previsions: [], validation: [], precisionPourcentage: 90 })
    render(<PrevisionDemande onFermer={() => {}} />)

    await screen.findByText('Prédiction IA du nombre de courses')
    expect(screen.queryByText("Aujourd'hui")).not.toBeInTheDocument()
  })

  it('va au mois courant avec le bouton Aujourd hui', async () => {
    const user = userEvent.setup()
    api.getPrevisionDemande.mockResolvedValueOnce({
      previsions: [{ date: '2020-01-20', predit: 12 }],
      validation: [],
      precisionPourcentage: 87.4,
    })
    render(<PrevisionDemande onFermer={() => {}} />)
    await screen.findByText('Prédiction IA du nombre de courses')

    await user.click(screen.getByText("Aujourd'hui"))

    const moisCourant = new Date().toLocaleDateString('fr-FR', { month: 'long' })
    const anneeCourante = String(new Date().getFullYear())
    expect(screen.getByText(moisCourant)).toBeInTheDocument()
    expect(screen.getByText(anneeCourante)).toBeInTheDocument()
  })
})
