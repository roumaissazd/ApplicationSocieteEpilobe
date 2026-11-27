using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // Photo de visage d'un utilisateur, enregistrée pour la future reconnaissance faciale (Face ID, service
    // Python). Donnée biométrique : jamais dans wwwroot (donc jamais servie publiquement), consentement
    // explicite horodaté, supprimable à tout moment par l'utilisateur.
    [Table("db_utilisateur_visage", Schema = "public")]
    public class VisageUtilisateur
    {
        [Key]
        public int id_visage { get; set; }

        public int id_utilisateur { get; set; }

        // Nom du fichier dans App_Data/visages/{id_utilisateur}/ (pas un chemin, pas une URL).
        public string fichier { get; set; } = "";
        public string content_type { get; set; } = "image/jpeg";

        // Empreinte faciale (512 nombres) chiffrée en AES-256-GCM — jamais en clair. Voir EmpreinteProtection.
        public byte[]? empreinte { get; set; }
        public string? modele_empreinte { get; set; }

        // Étape guidée pendant laquelle la photo a été prise (face, gauche, droite, haut, bas) ; null = ajout libre.
        // yaw / pitch : orientation mesurée par l'IA (voir PoseVisage) ; le pitch de la photo « face » sert de
        // référence pour juger les étapes haut / bas.
        public string? pose { get; set; }
        public float? yaw { get; set; }
        public float? pitch { get; set; }

        public DateTime date_creation { get; set; }
        public DateTime date_consentement { get; set; }

        public Utilisateur? Utilisateur { get; set; }
    }
}
