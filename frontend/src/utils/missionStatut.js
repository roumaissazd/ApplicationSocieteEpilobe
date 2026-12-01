// Regroupe les nombreux statuts bruts exportés (ex: "Devis envoyé", "Chauffeur OK",
// "Facture générée"...) en 5 grandes catégories lisibles pour le dashboard.
// Un statut inconnu/nouveau retombe sur "autre" plutôt que de planter l'affichage.
const GROUPES = {
  en_attente: {
    label: 'En attente',
    badge: 'badge-warning',
    couleur: 'var(--warning)',
    statuts: ['Devis en cours', 'Devis envoyé', "En attente d'attribution", 'Vérification'],
  },
  en_cours: {
    label: 'En cours',
    badge: 'badge-info',
    couleur: 'var(--info)',
    statuts: ['Envoyé au chauffeur', 'Chauffeur OK', 'Mission démarrée', 'En place (POB)'],
  },
  terminee: {
    label: 'Terminées',
    badge: 'badge-success',
    couleur: 'var(--success)',
    statuts: ['Mission terminée', 'Traitement retour'],
  },
  facturation: {
    label: 'Facturation',
    badge: 'badge-purple',
    couleur: 'var(--purple)',
    statuts: ['Facturable', 'Facture générée'],
  },
  annulee: {
    label: 'Annulées',
    badge: 'badge-danger',
    couleur: 'var(--danger)',
    statuts: ['Annulé'],
  },
}

export const ORDRE_CATEGORIES = ['en_attente', 'en_cours', 'terminee', 'facturation', 'annulee', 'autre']

const STATUT_VERS_GROUPE = new Map()
for (const [cle, groupe] of Object.entries(GROUPES)) {
  for (const statut of groupe.statuts) {
    STATUT_VERS_GROUPE.set(statut, cle)
  }
}

export function groupeDeStatut(statut) {
  return STATUT_VERS_GROUPE.get(statut) ?? 'autre'
}

// Statuts bruts d'une catégorie (pour interroger l'API de statistiques) ; [] = pas de filtre.
export function statutsDuGroupe(cle) {
  return GROUPES[cle]?.statuts ?? []
}

export function infosGroupe(cle) {
  return GROUPES[cle] ?? { label: 'Autre', badge: 'badge-secondary', couleur: 'var(--secondary)' }
}

export function badgeDuStatut(statut) {
  return infosGroupe(groupeDeStatut(statut)).badge
}

// Additionne les compteurs par statut brut (venant de l'API) dans les 5 catégories.
export function regrouperParCategorie(parStatut) {
  const totaux = { en_attente: 0, en_cours: 0, terminee: 0, facturation: 0, annulee: 0, autre: 0 }
  for (const { statut, nombre } of parStatut ?? []) {
    const cle = groupeDeStatut(statut)
    totaux[cle] = (totaux[cle] ?? 0) + nombre
  }
  return totaux
}
