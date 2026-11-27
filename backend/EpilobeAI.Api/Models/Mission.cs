using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // Demandes de courses exportées depuis Wayplan (outil externe utilisé par le
    // planificateur aujourd'hui). Sert à la fois de dataset historique (analyse de
    // motifs récurrents) et de source des courses "En attente d'attribution" à
    // affecter automatiquement. Aucune info chauffeur ici — l'affectation se fait
    // à part (futur module IA/OR-Tools), pas dans ce fichier.
    [Table("db_mission", Schema = "public")]
    public class Mission
    {
        [Key]
        public int id_mission { get; set; }

        public string source_id { get; set; } = "";

        public string statut { get; set; } = "";
        public string nom_client { get; set; } = "";
        public DateOnly date_mission { get; set; }
        public string passagers { get; set; } = "";
        public TimeOnly? heure_debut { get; set; }
        public string? prise_en_charge { get; set; }
        public string? destination { get; set; }
        public decimal? prix_vente_ttc { get; set; }
        public decimal? prix_vente_ht { get; set; }
        public string? libelle { get; set; }
        public string dossier { get; set; } = "";
        public string? facture_numero { get; set; }
        public string? reference_client_dossier { get; set; }

        // Colonnes présentes uniquement dans certains formats d'export Wayplan
        // (le planificateur choisit les colonnes à l'export, donc ça varie).
        public string? numero_mission { get; set; }
        public string? version { get; set; }
        public string? type_service { get; set; }
        public TimeOnly? heure_fin { get; set; }
        public TimeOnly? debut_service { get; set; }
        public TimeOnly? fin_service { get; set; }
        public int? pax { get; set; }
        public string? itineraire { get; set; }
        public int? km_debut { get; set; }
        public int? km_fin { get; set; }
        public string? note_chauffeur { get; set; }
        public string? type_vehicule { get; set; }

        // Présents uniquement dans l'export "fusionné" complet (le plus riche) :
        // qui a réellement effectué la course, précieux pour l'historique et pour
        // la future logique "chauffeur habituel" (courses récurrentes).
        public string? prenom_chauffeur { get; set; }
        public string? nom_chauffeur { get; set; }
        public string? voiture { get; set; }
        public string? partenaire { get; set; }
    }
}
