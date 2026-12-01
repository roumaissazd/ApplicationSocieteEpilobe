using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    [Table("db_contact", Schema = "public")]
    public class Contact
    {
        [Key]
        public int id_contact { get; set; }

        // Id de la ligne dans l'export source, utilisé pour ne pas réimporter deux fois la même personne.
        public required int source_id { get; set; }

        // Nom du client tel qu'exporté (texte brut, fiable) — id_client est une résolution
        // best-effort par correspondance de nom, peut rester null si aucun client ne correspond.
        public string nom_client { get; set; } = "";
        public int? id_client { get; set; }
        public virtual Client? Client { get; set; }

        public string civilite { get; set; } = "";
        public string langue { get; set; } = "";
        public string nom { get; set; } = "";
        public string prenom { get; set; } = "";
        public string fonction { get; set; } = "";
        public string email { get; set; } = "";
        public string telephone { get; set; } = "";
        public string mobile { get; set; } = "";
        public string fax { get; set; } = "";
        public string newsletter { get; set; } = "";
        public string commentaire { get; set; } = "";
        public string droit_tarif { get; set; } = "";
        public string droit_validation { get; set; } = "";
        public string droit_commandes { get; set; } = "";
        public string present_facture { get; set; } = "";
        public string lien_token { get; set; } = "";
    }
}
