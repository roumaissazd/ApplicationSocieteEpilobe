using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_note", Schema = "public")]
    public class Note
    {
        [Key]
        public int id_note { get; set; }

        public int? id_auteur { get; set; }
        public string nom_auteur { get; set; } = "";
        public string email_auteur { get; set; } = "";
        public string contenu { get; set; } = "";
        public DateTime date_creation { get; set; }
        public DateTime? date_modification { get; set; }

        public string? fichier_url { get; set; }
        public string? fichier_nom { get; set; }
        public long? fichier_taille { get; set; }

        public Utilisateur? Auteur { get; set; }
    }
}
