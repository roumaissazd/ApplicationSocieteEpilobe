using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_utilisateur", Schema = "public")]
    public class Utilisateur
    {
        [Key]
        public int id_utilisateur { get; set; }

        public string nom { get; set; } = "";
        public string email { get; set; } = "";
        public string mot_de_passe_hash { get; set; } = "";
        public string role { get; set; } = "Admin";
        public DateTime date_creation { get; set; }
        public string? adresse { get; set; }
        public string? telephone { get; set; }
        public string? photo_url { get; set; }
        public string? reset_token { get; set; }
        public DateTime? reset_token_expiration { get; set; }
        public DateTime? notes_dernier_vu { get; set; }
    }
}
