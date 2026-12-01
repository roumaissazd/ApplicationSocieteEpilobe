using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_chauffeur", Schema = "public")]
    public class Chauffeur
    {
        [Key]
        public int id_chauff { get; set; }

        public string? nom_chauff { get; set; }
        public string? prenom_chauff { get; set; }
        public string? adr_chauff { get; set; }
        public string? adr_chauff_long { get; set; }
        public string? adr_chauff_lat { get; set; }
        public required int cp_chauff { get; set; }
        public string? ville_chauff { get; set; }
        public string? pays_chauff { get; set; }
        public required int nbh_chauff { get; set; }
        public required int hdispo_chauff { get; set; }
        public string? position_chauff { get; set; }
        public string? pos_chauff_long { get; set; }
        public string? pos_chauff_lat { get; set; }
        public string? type_voiture_chauff { get; set; }
        public required decimal ca_ht_chauff { get; set; }
        public string? etat_chauff { get; set; }

        public virtual ICollection<Preplanif> Preplanifs { get; set; } = new List<Preplanif>();
        public virtual ICollection<Indisponibilite> Indisponibilites { get; set; } = new List<Indisponibilite>();
    }
}
