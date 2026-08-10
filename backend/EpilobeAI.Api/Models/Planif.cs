using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_planif", Schema = "public")]
    public class Planif
    {
        [Key]
        public int id_planif { get; set; }

        public DateOnly date_planif { get; set; }
        public DateOnly date_courses { get; set; }
        public decimal ca_ht_planif { get; set; }
        public int nb_chauff { get; set; }
        public int nb_courses { get; set; }
        public int nb_courses_planifiees { get; set; }
        public int nb_km_courses { get; set; }
        public int nb_km_vide { get; set; }
        public int nb_km_charge { get; set; }
        public int nb_h_courses { get; set; }
        public int val_compt { get; set; }
        public int max_compt { get; set; }
        public decimal pourcent_compt { get; set; }
        public string? lib_planif { get; set; }
        public int tps_attente { get; set; }
        public string statut { get; set; } = "en attente";
        public DateTime? date_lancement_planifier { get; set; }
    }
}
