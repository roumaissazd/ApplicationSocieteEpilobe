using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_courses_historique", Schema = "public")]
    public class CourseHistorique
    {
        [Key]
        public int id_historique { get; set; }

        public string source_file { get; set; } = "";
        public string source_key { get; set; } = "";
        public DateTime imported_at { get; set; }
        public DateOnly date_course { get; set; }
        public string nom_passagers { get; set; } = "";
        public int heur_deb_course { get; set; }
        public int heur_fin_course { get; set; }
        public string adr_depart { get; set; } = "";
        public string adr_arrivee { get; set; } = "";
        public string adr_depart_key { get; set; } = "";
        public string adr_arrivee_key { get; set; } = "";
        public string route_key { get; set; } = "";
        public decimal prix_vente_ht { get; set; }
        public decimal mt_tva { get; set; }
        public decimal prix_vente_ttc { get; set; }
        public string no_dossier { get; set; } = "";
        public string statut_mission { get; set; } = "";
        public decimal km_inclus { get; set; }
        public decimal prix_achat_ht { get; set; }
        public string prenom_chauff { get; set; } = "";
        public string nom_chauff { get; set; } = "";
        public string tel_chauff { get; set; } = "";
        public int id_chauff { get; set; }
        public string nom_client { get; set; } = "";
        public string immat { get; set; } = "";
        public string partenaire { get; set; } = "";
        public string model_vehic { get; set; } = "";
        public decimal no_mission { get; set; }
        public decimal km_deb { get; set; }
        public decimal km_fin { get; set; }
        public string ref_client_dossier { get; set; } = "";
        public string type_service { get; set; } = "";
        public int h_deb_service { get; set; }
        public int h_fin_service { get; set; }
        public string type_vehicule { get; set; } = "";
    }
}
