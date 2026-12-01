using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // Historique de conversation avec la bulle d'assistant IA (voir AssistantController) : privé par
    // construction, chaque ligne appartient à un seul utilisateur — pas de filtre de visibilité à
    // gérer comme pour les Notes internes, puisque la table n'est jamais partagée entre utilisateurs.
    [Table("db_message_assistant", Schema = "public")]
    public class MessageAssistant
    {
        [Key]
        public int id_message { get; set; }

        public int id_utilisateur { get; set; }

        // "user" ou "assistant".
        public string role { get; set; } = "";

        public string contenu { get; set; } = "";

        public DateTime date_creation { get; set; }
    }
}
