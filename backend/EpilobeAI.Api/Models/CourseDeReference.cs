using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_courses_references", Schema = "public")]
    public class CourseDeReference
    {
        [Key]
        public int id_course_ref { get; set; }

        public string? nom_passagers_ref { get; set; }
        public required int heur_deb_course_ref { get; set; }
        public required int heur_fin_course_ref { get; set; }
        public string? adr_depart_ref { get; set; }
        public string? adr_arrivee_ref { get; set; }
        public required decimal moy_km_course_ref { get; set; }
        public required decimal prix_vente_ht_ref { get; set; }
        public string? adr_dep_long_ref { get; set; }
        public string? adr_dep_lat_ref { get; set; }
        public string? adr_arr_long_ref { get; set; }
        public string? adr_arr_lat_ref { get; set; }
        public required int moy_h_deb_service_ref { get; set; }
        public required int moy_h_fin_service_ref { get; set; }

        public required int id_chauff_1_ref { get; set; }
        public string? nom_chauff_1_ref { get; set; }
        public string? prenom_chauff_1_ref { get; set; }

        public required int id_chauff_2_ref { get; set; }
        public string? nom_chauff_2_ref { get; set; }
        public string? prenom_chauff_2_ref { get; set; }

        public required int id_chauff_3_ref { get; set; }
        public string? nom_chauff_3_ref { get; set; }
        public string? prenom_chauff_3_ref { get; set; }
    }
}
