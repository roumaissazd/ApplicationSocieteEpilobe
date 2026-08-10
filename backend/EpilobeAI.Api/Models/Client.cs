using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_client", Schema = "public")]
    public class Client
    {
        [Key]
        public int id_client { get; set; }

        public string nom_client { get; set; } = "";
        public string type_compte { get; set; } = "";
        public string groupe { get; set; } = "";
        public string tel_fixe { get; set; } = "";
        public string email { get; set; } = "";
        public string fonction { get; set; } = "";
        public string exporte_comptabilite { get; set; } = "";
        public string partenaire { get; set; } = "";
        public string categorie { get; set; } = "";
    }
}
