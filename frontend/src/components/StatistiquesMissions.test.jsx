import { beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import StatistiquesMissions from './StatistiquesMissions'
import { api } from '../api'
import { exporterElementEnPdf } from '../utils/exportPdf'

vi.mock('../api', () => ({ api: { getMissionsStatistiques: vi.fn() } }))
vi.mock('../utils/exportPdf', () => ({ exporterElementEnPdf: vi.fn() }))

function statsDeBase(overrides = {}) {
  return {
    granularite: 'mois',
    total: 1,
    annulees: 0,
    tauxAnnulation: 0,
    caTtc: 0,
    panierMoyen: 0,
    totalPeriode: 1,
    evolution: [],
    parJourSemaine: [],
    parHeure: [],
    topClients: [],
    topChauffeurs: [],
    parStatut: [],
    ...overrides,
  }
}

beforeAll(() => {
  global.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

describe('StatistiquesMissions', () => {
  it('affiche le titre et les KPIs une fois les statistiques chargees', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce({
      granularite: 'mois',
      total: 120,
      annulees: 5,
      tauxAnnulation: 4.2,
      caTtc: 15000,
      panierMoyen: 125,
      totalPeriode: 120,
      evolution: [{ periode: '2026-01', missions: 10, annulees: 1, caTtc: 1000 }],
      parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
      parHeure: [{ heure: 8, missions: 3 }],
      topClients: [{ nom: 'Client A', missions: 4, caTtc: 500 }],
      topChauffeurs: [{ nom: 'Chauffeur A', missions: 6 }],
      parStatut: [],
    })
    render(<StatistiquesMissions onFermer={() => {}} />)

    expect(await screen.findByText('Statistiques et courbes')).toBeInTheDocument()
    expect(screen.getByText('Panier moyen')).toBeInTheDocument()
  })

  it('affiche une erreur quand le chargement échoue', async () => {
    api.getMissionsStatistiques.mockRejectedValueOnce(new Error('boom stats'))
    render(<StatistiquesMissions onFermer={() => {}} />)

    expect(await screen.findByText('boom stats')).toBeInTheDocument()
  })

  it('affiche un message quand il n y a aucune mission', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(statsDeBase({ total: 0, totalPeriode: 0 }))
    render(<StatistiquesMissions onFermer={() => {}} />)

    expect(await screen.findByText('Aucune mission sur cette période.')).toBeInTheDocument()
  })

  it('affiche le taux d annulation pour la vue générale', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(
      statsDeBase({
        total: 100,
        annulees: 7,
        tauxAnnulation: 7,
        caTtc: 100,
        panierMoyen: 10,
        totalPeriode: 100,
        evolution: [{ periode: '2026-01', missions: 100, annulees: 7, caTtc: 100 }],
        parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
        parHeure: [{ heure: 8, missions: 5 }],
      }),
    )
    render(<StatistiquesMissions onFermer={() => {}} />)

    expect(await screen.findByText('7 % du total')).toBeInTheDocument()
  })

  it('affiche la vue par catégorie avec la répartition par statut', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(
      statsDeBase({
        total: 30,
        annulees: 2,
        tauxAnnulation: 6.7,
        caTtc: 4000,
        panierMoyen: 133,
        totalPeriode: 120,
        evolution: [{ periode: '2026-01', missions: 10, annulees: 1, caTtc: 1000 }],
        parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
        parHeure: [{ heure: 8, missions: 3 }],
        topClients: [{ nom: 'Client A', missions: 4, caTtc: 500 }],
        topChauffeurs: [{ nom: 'Chauffeur A', missions: 6 }],
        parStatut: [
          { statut: 'Urgent', nombre: 20 },
          { statut: 'Tres urgent', nombre: 10 },
        ],
      }),
    )
    render(
      <StatistiquesMissions
        categorie={{ label: 'Urgentes', couleur: '#111', statuts: ['Urgent', 'Tres urgent'] }}
        onFermer={() => {}}
      />,
    )

    expect(await screen.findByText('Statistiques — Urgentes')).toBeInTheDocument()
    expect(screen.getByText('Missions dont le statut est : Urgent, Tres urgent.')).toBeInTheDocument()
    expect(screen.getByText('25,0 % des 120 missions')).toBeInTheDocument()
    expect(screen.getByText('Répartition par statut')).toBeInTheDocument()
  })

  it('affiche aucune mission sur la période pour une catégorie sans historique', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(
      statsDeBase({
        total: 0,
        totalPeriode: 0,
        evolution: [],
        parJourSemaine: [],
        parHeure: [],
      }),
    )
    render(
      <StatistiquesMissions
        categorie={{ label: 'Urgentes', couleur: '#111', statuts: ['Urgent', 'Tres urgent'] }}
        onFermer={() => {}}
      />,
    )

    expect(await screen.findByText('aucune mission sur la période')).toBeInTheDocument()
  })

  it('masque le chiffre d affaires pour une catégorie sans CA', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(
      statsDeBase({
        total: 5,
        totalPeriode: 5,
        evolution: [{ periode: '2026-01', missions: 5, annulees: 0, caTtc: 0 }],
        parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
        parHeure: [{ heure: 8, missions: 5 }],
      }),
    )
    render(
      <StatistiquesMissions categorie={{ label: 'Gratuites', couleur: '#111', statuts: ['Gratuite'] }} onFermer={() => {}} />,
    )

    await screen.findByText('Statistiques — Gratuites')
    expect(screen.queryByText("Chiffre d'affaires TTC")).not.toBeInTheDocument()
    expect(screen.queryByText('Panier moyen')).not.toBeInTheDocument()
  })

  it('affiche le titre Chiffre d affaires pour la vue ca', async () => {
    api.getMissionsStatistiques.mockResolvedValueOnce(
      statsDeBase({
        total: 10,
        annulees: 1,
        tauxAnnulation: 10,
        caTtc: 500,
        panierMoyen: 50,
        totalPeriode: 10,
        evolution: [{ periode: '2026-01', missions: 10, annulees: 1, caTtc: 500 }],
        parJourSemaine: [{ libelle: 'Lundi', missions: 5 }],
        parHeure: [{ heure: 8, missions: 5 }],
      }),
    )
    render(<StatistiquesMissions vue="ca" onFermer={() => {}} />)

    expect(await screen.findByRole('heading', { level: 2, name: "Chiffre d'affaires TTC" })).toBeInTheDocument()
  })

  it('signale une période invalide et bloque Générer', async () => {
    api.getMissionsStatistiques.mockResolvedValue(statsDeBase())
    render(<StatistiquesMissions onFermer={() => {}} />)
    await screen.findByText('Statistiques et courbes')

    fireEvent.change(document.getElementById('stats-du'), { target: { value: '2026-02-10' } })
    fireEvent.change(document.getElementById('stats-au'), { target: { value: '2026-02-01' } })

    expect(screen.getByText('La date de début doit précéder la date de fin.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Générer' })).toBeDisabled()
  })

  it('relance la génération avec les dates choisies', async () => {
    const user = userEvent.setup()
    api.getMissionsStatistiques.mockResolvedValue(statsDeBase())
    render(<StatistiquesMissions onFermer={() => {}} />)
    await screen.findByText('Statistiques et courbes')

    fireEvent.change(document.getElementById('stats-du'), { target: { value: '2026-01-01' } })
    fireEvent.change(document.getElementById('stats-au'), { target: { value: '2026-01-31' } })
    await user.click(screen.getByRole('button', { name: 'Générer' }))

    expect(api.getMissionsStatistiques).toHaveBeenLastCalledWith({
      dateDebut: '2026-01-01',
      dateFin: '2026-01-31',
      granularite: 'mois',
      statuts: undefined,
    })
  })

  it('bascule le regroupement par jour', async () => {
    const user = userEvent.setup()
    api.getMissionsStatistiques.mockResolvedValue(statsDeBase())
    render(<StatistiquesMissions onFermer={() => {}} />)
    await screen.findByText('Statistiques et courbes')

    await user.click(screen.getByRole('button', { name: 'Par jour' }))

    expect(screen.getByRole('button', { name: 'Par jour' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('agrandit puis réduit le panneau', async () => {
    const user = userEvent.setup()
    api.getMissionsStatistiques.mockResolvedValue(statsDeBase())
    render(<StatistiquesMissions onFermer={() => {}} />)
    await screen.findByText('Statistiques et courbes')

    await user.click(screen.getByLabelText('Agrandir'))
    expect(screen.getByLabelText('Réduire')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Réduire'))
    expect(screen.getByLabelText('Agrandir')).toBeInTheDocument()
  })

  it('exporte en PDF et affiche une erreur en cas d échec', async () => {
    const user = userEvent.setup()
    exporterElementEnPdf.mockRejectedValueOnce(new Error('echec export stats'))
    api.getMissionsStatistiques.mockResolvedValueOnce(statsDeBase())
    render(<StatistiquesMissions onFermer={() => {}} />)
    await screen.findByText('Statistiques et courbes')

    await user.click(screen.getByRole('button', { name: /Exporter en PDF/ }))

    expect(await screen.findByText('echec export stats')).toBeInTheDocument()
  })

  it('ferme au clic et avec Échap', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    api.getMissionsStatistiques.mockResolvedValueOnce(statsDeBase())
    render(<StatistiquesMissions onFermer={onFermer} />)
    await screen.findByText('Statistiques et courbes')

    await user.click(screen.getByLabelText('Fermer les statistiques'))
    expect(onFermer).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onFermer).toHaveBeenCalledTimes(2)
  })
})
