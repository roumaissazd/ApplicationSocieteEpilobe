// Réseau partenaire affiché sur le Tableau de bord — liste statique pour l'instant (pas encore
// géré depuis l'app, voir DashboardPage.jsx). Ajoute un objet par partenaire avec cette forme :
//
// {
//   nom: "Nom de la société",
//   contact: "Prénom Nom",
//   telephone: "06 00 00 00 00",
//   email: "contact@exemple.fr",
//   ville: "Ville, code postal",
//   logoUrl: "/partenaires/nom-fichier.png", // optionnel — image dans public/partenaires/
// }
export const PARTENAIRES = [
  {
    nom: 'AGENCE VIP CAR',
    contact: 'M. Maxim Kogan',
    telephone: '+33 6 11 92 21 04',
    email: 'agencevipcar@orange.fr',
    ville: 'Levallois-Perret, 92300',
  },
  {
    nom: 'UCP — Un Chauffeur Privé',
    contact: 'M. Eric Duez',
    telephone: '06 76 28 78 58',
    email: 'info@un-chauffeur-prive.fr',
    ville: 'Plaimpied-Givaudins - Bourges, 18340',
  },
]
