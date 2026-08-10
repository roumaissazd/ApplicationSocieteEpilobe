using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // Dossier administratif/RH du chauffeur (export EPILOBE) : identité, pièces
    // justificatives, contrat... Distinct de `Chauffeur`/`db_chauffeur` (table
    // opérationnelle partagée avec EpitTrack, utilisée pour le dispatch).
    [Table("db_chauffeur_dossier", Schema = "public")]
    public class ChauffeurDossier
    {
        [Key]
        public int id_dossier { get; set; }

        public int source_id { get; set; }

        public int? id_chauff { get; set; }
        public virtual Chauffeur? Chauffeur { get; set; }

        public string partenaire { get; set; } = "";
        public string matricule { get; set; } = "";
        public string email { get; set; } = "";
        public string civilite { get; set; } = "";
        public string nom { get; set; } = "";
        public string prenom { get; set; } = "";
        public string adresse { get; set; } = "";
        public string code_postal { get; set; } = "";
        public string ville { get; set; } = "";
        public string telephone_fixe { get; set; } = "";
        public string telephone_mobile { get; set; } = "";
        public string telephone_mobile2 { get; set; } = "";
        public string date_naissance { get; set; } = "";
        public string cp_naissance { get; set; } = "";
        public string ville_naissance { get; set; } = "";
        public string pays_naissance { get; set; } = "";
        public string nationalite { get; set; } = "";
        public string photo { get; set; } = "";
        public string langue { get; set; } = "";
        public string num_secu_sociale { get; set; } = "";
        public string num_carte_verte { get; set; } = "";
        public string validite_carte_verte { get; set; } = "";
        public string derniere_visite_medicale { get; set; } = "";
        public string validite_visite_medicale { get; set; } = "";
        public string carte_sejour { get; set; } = "";
        public string validite_carte_sejour { get; set; } = "";
        public string num_permis { get; set; } = "";
        public string validite_permis { get; set; } = "";
        public string num_carte_identite { get; set; } = "";
        public string validite_carte_identite { get; set; } = "";
        public string num_carte_professionnelle { get; set; } = "";
        public string validite_carte_professionnelle { get; set; } = "";
        public string num_carte_qualification { get; set; } = "";
        public string validite_carte_qualification { get; set; } = "";
        public string num_chronotachygraphe { get; set; } = "";
        public string validite_chronotachygraphe { get; set; } = "";
        public string formation_secouriste { get; set; } = "";
        public string validite_formation_secouriste { get; set; } = "";
        public string num_carte_carburant { get; set; } = "";
        public string validite_carte_carburant { get; set; } = "";
        public string validite_carte_bancaire_pro { get; set; } = "";
        public string interne_societe { get; set; } = "";
        public string type_contrat { get; set; } = "";
        public string coefficient { get; set; } = "";
        public string date_debut_contrat { get; set; } = "";
        public string date_fin_contrat { get; set; } = "";
        public string date_embauche { get; set; } = "";
        public string saisie_le { get; set; } = "";
        public string commentaire { get; set; } = "";
        public string pieces_scannees { get; set; } = "";
        public string voiture { get; set; } = "";
        public string present_visualimo { get; set; } = "";
        public string langues_pratiquees { get; set; } = "";
        public string collaboration_en_cours { get; set; } = "";
        public string ordre_affichage { get; set; } = "";
        public string reference_waynium { get; set; } = "";
        public string pointage_sms { get; set; } = "";
        public string present_visualstaff { get; set; } = "";
    }
}
