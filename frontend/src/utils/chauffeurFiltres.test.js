import { describe, expect, it } from 'vitest'
import {
  CONTRAT_NON_RENSEIGNE,
  FILTRES_VIDES,
  dateFrVersIso,
  filtrerChauffeurs,
  nombreFiltresActifs,
  valeursDistinctes,
} from './chauffeurFiltres'

const dossiers = [
  { id: 1, collaboration_en_cours: 'Activé', partenaire: 'INTERNE', type_contrat: 'CDI', present_visualimo: 'Oui', date_embauche: '06/07/2017' },
  { id: 2, collaboration_en_cours: 'Désactivé', partenaire: 'INTERNE', type_contrat: 'CDD', present_visualimo: 'Non', date_embauche: '05/09/2014' },
  { id: 3, collaboration_en_cours: 'Désactivé', partenaire: 'UBER PARIS', type_contrat: '', present_visualimo: 'Non', date_embauche: '' },
]

const ids = (liste) => liste.map((d) => d.id)

describe('dateFrVersIso', () => {
  it('convertit jj/mm/aaaa en aaaa-mm-jj', () => {
    expect(dateFrVersIso('06/07/2017')).toBe('2017-07-06')
  })

  it('renvoie null pour un format inattendu ou vide', () => {
    expect(dateFrVersIso('')).toBeNull()
    expect(dateFrVersIso(undefined)).toBeNull()
    expect(dateFrVersIso('2017-07-06')).toBeNull()
  })
})

describe('filtrerChauffeurs', () => {
  it('ne filtre rien avec les filtres vides', () => {
    expect(ids(filtrerChauffeurs(dossiers, FILTRES_VIDES))).toEqual([1, 2, 3])
  })

  it('filtre par statut', () => {
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, statut: 'Activé' }))).toEqual([1])
  })

  it('filtre par partenaire et par visualimo', () => {
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, partenaire: 'INTERNE', visualimo: 'Non' }))).toEqual([2])
  })

  it('filtre les contrats non renseignés', () => {
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, contrat: CONTRAT_NON_RENSEIGNE }))).toEqual([3])
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, contrat: 'CDD' }))).toEqual([2])
  })

  it("filtre par période d'embauche (bornes incluses) et exclut les dates absentes", () => {
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, embaucheDu: '2015-01-01' }))).toEqual([1])
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, embaucheAu: '2014-09-05' }))).toEqual([2])
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, embaucheDu: '2014-01-01', embaucheAu: '2017-12-31' }))).toEqual([1, 2])
  })

  it('combine plusieurs filtres (ET)', () => {
    expect(ids(filtrerChauffeurs(dossiers, { ...FILTRES_VIDES, statut: 'Désactivé', partenaire: 'UBER PARIS' }))).toEqual([3])
  })

  it('traite les champs manquants comme vides', () => {
    const incomplet = [{ id: 4 }]
    expect(ids(filtrerChauffeurs(incomplet, { ...FILTRES_VIDES, statut: 'Activé' }))).toEqual([])
    expect(ids(filtrerChauffeurs(incomplet, { ...FILTRES_VIDES, partenaire: 'INTERNE' }))).toEqual([])
    expect(ids(filtrerChauffeurs(incomplet, { ...FILTRES_VIDES, visualimo: 'Oui' }))).toEqual([])
    expect(ids(filtrerChauffeurs(incomplet, { ...FILTRES_VIDES, contrat: CONTRAT_NON_RENSEIGNE }))).toEqual([4])
  })
})

describe('nombreFiltresActifs', () => {
  it('compte les filtres posés, le couple du/au valant pour un seul', () => {
    expect(nombreFiltresActifs(FILTRES_VIDES)).toBe(0)
    expect(nombreFiltresActifs({ ...FILTRES_VIDES, statut: 'Activé', embaucheDu: '2020-01-01', embaucheAu: '2021-01-01' })).toBe(2)
  })
})

describe('valeursDistinctes', () => {
  it('renvoie les valeurs non vides, uniques et triées', () => {
    expect(valeursDistinctes(dossiers, 'partenaire')).toEqual(['INTERNE', 'UBER PARIS'])
    expect(valeursDistinctes(dossiers, 'type_contrat')).toEqual(['CDD', 'CDI'])
  })

  it('ignore les champs manquants', () => {
    expect(valeursDistinctes([{ id: 5 }, { id: 6, partenaire: 'INTERNE' }], 'partenaire')).toEqual(['INTERNE'])
  })
})
