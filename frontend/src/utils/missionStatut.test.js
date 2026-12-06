import { describe, expect, it } from 'vitest'
import {
  ORDRE_CATEGORIES,
  badgeDuStatut,
  groupeDeStatut,
  infosGroupe,
  regrouperParCategorie,
  statutsDuGroupe,
} from './missionStatut'

describe('missionStatut', () => {
  it('ORDRE_CATEGORIES liste les 6 categories dans l ordre d affichage', () => {
    expect(ORDRE_CATEGORIES).toEqual(['en_attente', 'en_cours', 'terminee', 'facturation', 'annulee', 'autre'])
  })

  it('groupeDeStatut retrouve la categorie de chaque statut brut connu', () => {
    expect(groupeDeStatut('Devis envoyé')).toBe('en_attente')
    expect(groupeDeStatut('Chauffeur OK')).toBe('en_cours')
    expect(groupeDeStatut('Mission terminée')).toBe('terminee')
    expect(groupeDeStatut('Facture générée')).toBe('facturation')
    expect(groupeDeStatut('Annulé')).toBe('annulee')
  })

  it('groupeDeStatut retombe sur autre pour un statut inconnu', () => {
    expect(groupeDeStatut('Statut jamais vu')).toBe('autre')
  })

  it('statutsDuGroupe renvoie les statuts bruts d une categorie et [] pour autre', () => {
    expect(statutsDuGroupe('annulee')).toEqual(['Annulé'])
    expect(statutsDuGroupe('autre')).toEqual([])
    expect(statutsDuGroupe('inexistante')).toEqual([])
  })

  it('infosGroupe renvoie le libelle/badge/couleur d une categorie connue', () => {
    expect(infosGroupe('facturation')).toMatchObject({ label: 'Facturation', badge: 'badge-purple' })
  })

  it('infosGroupe retombe sur Autre pour une categorie inconnue', () => {
    expect(infosGroupe('inexistante')).toMatchObject({ label: 'Autre', badge: 'badge-secondary' })
  })

  it('badgeDuStatut enchaine groupeDeStatut et infosGroupe', () => {
    expect(badgeDuStatut('Facturable')).toBe('badge-purple')
    expect(badgeDuStatut('Statut jamais vu')).toBe('badge-secondary')
  })

  it('regrouperParCategorie additionne les compteurs par categorie', () => {
    const totaux = regrouperParCategorie([
      { statut: 'Devis envoyé', nombre: 2 },
      { statut: "En attente d'attribution", nombre: 3 },
      { statut: 'Mission terminée', nombre: 1 },
      { statut: 'Statut inconnu', nombre: 4 },
    ])

    expect(totaux).toEqual({ en_attente: 5, en_cours: 0, terminee: 1, facturation: 0, annulee: 0, autre: 4 })
  })

  it('regrouperParCategorie accepte undefined/vide sans planter', () => {
    expect(regrouperParCategorie(undefined)).toEqual({
      en_attente: 0,
      en_cours: 0,
      terminee: 0,
      facturation: 0,
      annulee: 0,
      autre: 0,
    })
    expect(regrouperParCategorie([])).toEqual({
      en_attente: 0,
      en_cours: 0,
      terminee: 0,
      facturation: 0,
      annulee: 0,
      autre: 0,
    })
  })
})
