using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_preplanif", Schema = "public")]
    public class Preplanif
    {
        [Key]
        public int id_preplanif { get; set; }

        public int id_course { get; set; }
        public DateOnly date_course { get; set; }
        public int hnum_deb_course { get; set; }
        public int hnum_fin_course { get; set; }
        public string? adr_dep_long { get; set; }
        public string? adr_dep_lat { get; set; }
        public string? adr_arr_long { get; set; }
        public string? adr_arr_lat { get; set; }

        public int id_chauff { get; set; }
        public virtual Chauffeur? Chauffeur { get; set; }
        public virtual Course? Lacourse { get; set; }
    }
}
