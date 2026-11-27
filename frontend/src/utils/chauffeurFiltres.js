import { VALEUR_VIDE } from './filtres'

export const FILTRES_VIDES = {
  statut: '',
  partenaire: '',
  contrat: '',
  visualimo: '',
  embaucheDu: '',
  embaucheAu: '',
}

export const CONTRAT_NON_RENSEIGNE = VALEUR_VIDE

// 'jj/mm/aaaa' → 'aaaa-mm-jj' (comparable comme texte), ou null si le format ne correspond pas.
export function dateFrVersIso(texte) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec((texte ?? '').trim())
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null
}

export function filtrerChauffeurs(dossiers, filtres) {
  return dossiers.filter((d) => {
    if (filtres.statut && (d.collaboration_en_cours ?? '').trim() !== filtres.statut) return false
    if (filtres.partenaire && (d.partenaire ?? '').trim() !== filtres.partenaire) return false
    if (filtres.visualimo && (d.present_visualimo ?? '').trim() !== filtres.visualimo) return false

    if (filtres.contrat) {
      const contrat = (d.type_contrat ?? '').trim()
      const attendu = filtres.contrat === CONTRAT_NON_RENSEIGNE ? '' : filtres.contrat
      if (contrat !== attendu) return false
    }

    if (filtres.embaucheDu || filtres.embaucheAu) {
      const embauche = dateFrVersIso(d.date_embauche)
      if (!embauche) return false
      if (filtres.embaucheDu && embauche < filtres.embaucheDu) return false
      if (filtres.embaucheAu && embauche > filtres.embaucheAu) return false
    }

    return true
  })
}

// Le couple « du / au » compte pour un seul filtre.
export function nombreFiltresActifs(filtres) {
  const { embaucheDu, embaucheAu, ...autres } = filtres
  return Object.values(autres).filter(Boolean).length + (embaucheDu || embaucheAu ? 1 : 0)
}

export function valeursDistinctes(dossiers, champ) {
  return [...new Set(dossiers.map((d) => (d[champ] ?? '').trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'fr', { sensitivity: 'base' }),
  )
}
