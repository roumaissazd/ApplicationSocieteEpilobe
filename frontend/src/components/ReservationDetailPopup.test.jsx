import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ReservationDetailPopup from './ReservationDetailPopup'

describe('ReservationDetailPopup', () => {
  it('affiche la section demandee et appelle onFermer au clic', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    const reservation = { dossier: 'M123', dateCourse: '2026-01-15', heureDebut: '14:30:00', nomClient: 'Dupont' }
    render(<ReservationDetailPopup reservation={reservation} section="date" onFermer={onFermer} />)

    expect(screen.getByText('Date et heure')).toBeInTheDocument()
    expect(screen.getByText('Dossier M123')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onFermer).toHaveBeenCalled()
  })

  it('affiche "-" quand la date et l heure sont absentes', () => {
    const reservation = { dossier: 'M1', dateCourse: null, heureDebut: null, nomClient: 'Dupont' }
    render(<ReservationDetailPopup reservation={reservation} section="date" onFermer={vi.fn()} />)

    expect(screen.getAllByText('-')).toHaveLength(2)
  })

  it('ferme au clic sur le fond mais pas au clic a l interieur du popup', async () => {
    const user = userEvent.setup()
    const onFermer = vi.fn()
    const reservation = { dossier: 'M1', dateCourse: '2026-01-15', heureDebut: '14:30:00', nomClient: 'Dupont' }
    render(<ReservationDetailPopup reservation={reservation} section="date" onFermer={onFermer} />)

    await user.click(screen.getByText('Dossier M1'))
    expect(onFermer).not.toHaveBeenCalled()

    await user.click(screen.getByRole('presentation'))
    expect(onFermer).toHaveBeenCalled()
  })

  it('affiche le client avec pictogramme PMR, passagers et coordonnees', () => {
    const reservation = {
      dossier: 'M2',
      nomClient: 'Martin',
      typeVehicule: 'Rampe',
      passagers: '2 personnes',
      telephone: '0600000000',
      email: 'martin@example.com',
    }
    render(<ReservationDetailPopup reservation={reservation} section="client" onFermer={vi.fn()} />)

    expect(screen.getByText('Martin')).toBeInTheDocument()
    expect(screen.getByLabelText('Passager à mobilité réduite (véhicule avec rampe)')).toBeInTheDocument()
    expect(screen.getByText('2 personnes')).toBeInTheDocument()
    expect(screen.getByText('0600000000 · martin@example.com')).toBeInTheDocument()
  })

  it('affiche les valeurs par defaut quand le client n a pas de coordonnees', () => {
    const reservation = { dossier: 'M3', nomClient: 'Petit' }
    render(<ReservationDetailPopup reservation={reservation} section="client" onFermer={vi.fn()} />)

    expect(screen.getByText('Nombre de passagers non renseigné')).toBeInTheDocument()
    expect(screen.queryByText('·')).not.toBeInTheDocument()
  })

  it('affiche le trajet avec adresses et vehicule demande', () => {
    const reservation = {
      dossier: 'M4',
      priseEnCharge: '1 rue A',
      destination: '2 rue B',
      typeVehicule: 'Berline',
    }
    render(<ReservationDetailPopup reservation={reservation} section="trajet" onFermer={vi.fn()} />)

    expect(screen.getByText('1 rue A')).toBeInTheDocument()
    expect(screen.getByText('2 rue B')).toBeInTheDocument()
    expect(screen.getByText('Berline')).toBeInTheDocument()
  })

  it('affiche des adresses non renseignees sans mention de vehicule', () => {
    const reservation = { dossier: 'M5' }
    render(<ReservationDetailPopup reservation={reservation} section="trajet" onFermer={vi.fn()} />)

    expect(screen.getAllByText('Adresse non renseignée')).toHaveLength(2)
    expect(screen.queryByText(/Véhicule demandé/)).not.toBeInTheDocument()
  })

  it('affiche la proposition de l IA avec chauffeur, raison, favoris et distance', () => {
    const reservation = {
      dossier: 'M6',
      chauffeurFinal: 'Luc',
      raisonIa: 'Chauffeur habituel',
      favorisHistorique: 'Luc Martin',
      distanceKmPrecedente: 3.456,
    }
    render(<ReservationDetailPopup reservation={reservation} section="proposition" onFermer={vi.fn()} />)

    expect(screen.getByText('Chauffeur : Luc')).toBeInTheDocument()
    expect(screen.getByText('Chauffeur habituel')).toBeInTheDocument()
    expect(screen.getByText('Favoris : Luc Martin')).toBeInTheDocument()
    expect(screen.getByText(/3.5 km depuis la course précédente/)).toBeInTheDocument()
  })

  it('utilise le chauffeur propose quand aucun chauffeur final n est fixe', () => {
    const reservation = { dossier: 'M7', chauffeurPropose: 'Sami' }
    render(<ReservationDetailPopup reservation={reservation} section="proposition" onFermer={vi.fn()} />)

    expect(screen.getByText('Chauffeur : Sami')).toBeInTheDocument()
  })

  it('signale une reservation pas encore traitee par l IA', () => {
    const reservation = { dossier: 'M8', statut: 'Importee' }
    render(<ReservationDetailPopup reservation={reservation} section="proposition" onFermer={vi.fn()} />)

    expect(screen.getByText("Pas encore traité par l'IA.")).toBeInTheDocument()
  })

  it('signale une reservation annulee sans chauffeur necessaire', () => {
    const reservation = { dossier: 'M9', statut: 'Annulé' }
    render(<ReservationDetailPopup reservation={reservation} section="proposition" onFermer={vi.fn()} />)

    expect(screen.getByText('Annulée — pas de chauffeur nécessaire.')).toBeInTheDocument()
  })

  it('affiche l absence d historique par defaut', () => {
    const reservation = { dossier: 'M10', statut: 'EnAttente' }
    render(<ReservationDetailPopup reservation={reservation} section="proposition" onFermer={vi.fn()} />)

    expect(screen.getByText('Aucun historique pour ce client.')).toBeInTheDocument()
  })
})
