using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_indisponibilite", Schema = "public")]
    public class Indisponibilite
    {
        [Key]
        public int id_indispo { get; set; }

        public DateOnly date_deb_indispo_chauff { get; set; }
        public DateOnly date_reprise { get; set; }
        public string? str_heure_deb_indispo_chauff { get; set; }
        public int num_deb_indispo_chauff { get; set; }
        public string? str_heure_reprise { get; set; }
        public int num_heure_reprise { get; set; }
        public string? motif_indispo_chauff { get; set; }
        public int id_chauff { get; set; }
        public string? nom_chauff { get; set; }
        public string? prenom_chauff { get; set; }
        public bool jour_complet { get; set; }

        public virtual Chauffeur? Chauffeur { get; set; }
    }
}
