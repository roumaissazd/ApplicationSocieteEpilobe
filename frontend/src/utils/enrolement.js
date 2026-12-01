// Étapes de l'enregistrement guidé du Face ID (même clés que le backend : PoseVisage.cs). La caméra est affichée
// en miroir : « à ta gauche » = vers la gauche de l'écran, la flèche suit donc l'écran.
export const ETAPES = [
  { cle: 'face', titre: 'De face', consigne: 'Regarde droit vers la caméra', astuce: 'Visage détendu, yeux ouverts.', fleche: null },
  { cle: 'gauche', titre: 'À gauche', consigne: 'Tourne lentement la tête vers ta gauche', astuce: 'Garde les deux yeux visibles.', fleche: 'gauche' },
  { cle: 'droite', titre: 'À droite', consigne: 'Tourne lentement la tête vers ta droite', astuce: 'Garde les deux yeux visibles.', fleche: 'droite' },
  { cle: 'haut', titre: 'En haut', consigne: 'Lève légèrement le menton', astuce: 'Reste de face, bouge seulement le menton.', fleche: 'haut' },
  { cle: 'bas', titre: 'En bas', consigne: 'Baisse légèrement le menton', astuce: 'Reste de face, bouge seulement le menton.', fleche: 'bas' },
]

// Étapes déjà réussies d'après les photos enregistrées (`pose` renvoyée par l'API ; null = ajout libre).
export function etapesFaites(photos) {
  const poses = new Set((photos ?? []).map((p) => p.pose).filter(Boolean))
  return ETAPES.filter((e) => poses.has(e.cle)).map((e) => e.cle)
}

// Première étape pas encore faite et pas passée, dans l'ordre ; null quand tout est traité.
export function prochaineEtape(photos, passees = []) {
  const faites = new Set(etapesFaites(photos))
  const ignorees = new Set(passees)
  return ETAPES.find((e) => !faites.has(e.cle) && !ignorees.has(e.cle)) ?? null
}

// Nombre d'échecs à partir duquel on propose de passer une étape (jamais « de face », indispensable).
export const ECHECS_AVANT_PASSER = 2
export function peutPasser(cle, echecs) {
  return cle !== 'face' && echecs >= ECHECS_AVANT_PASSER
}
