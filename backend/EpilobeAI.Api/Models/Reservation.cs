using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // File d'attente des réservations clients à affecter à un chauffeur.
    // Distincte de `Mission`/`db_mission` (l'historique, qui ne doit jamais être
    // modifié par ce flux) : une Reservation est importée depuis un CSV de
    // demandes, proposée par l'IA à partir de l'historique, puis validée (ou
    // corrigée) par le planificateur avant de devenir une vraie affectation.
    [Table("db_reservation", Schema = "public")]
    public class Reservation
    {
        [Key]
        public int id_reservation { get; set; }

        public string dossier { get; set; } = "";
        public string nom_client { get; set; } = "";

        // Coordonnées du client : jamais fournies par l'import CSV Wayplan (qui ne les contient pas),
        // uniquement saisies à la main pour une réservation ajoutée manuellement (voir ReservationsController.Creer).
        public string? telephone { get; set; }
        public string? email { get; set; }

        public string passagers { get; set; } = "";
        public DateOnly date_course { get; set; }
        public TimeOnly? heure_debut { get; set; }
        public string? prise_en_charge { get; set; }
        public string? destination { get; set; }

        // Nature de la mission (colonne CSV "Type de service") : "S" Service, "T" Transfert,
        // "M" Mise à disposition, "V" Transport — purement informatif (affichage), aucun impact sur
        // l'affectation IA.
        public string? type_service { get; set; }

        // Type de véhicule demandé par le client (ex: "PMR"), colonne CSV "Tout type de véhicule" —
        // contrainte stricte côté IA : jamais de proposition automatique si aucun chauffeur connu
        // n'a déjà conduit ce type (voir PlanificationIaService/ai-service sequencement_engine).
        public string? type_vehicule { get; set; }

        // Importée : vient d'arriver, pas encore passée par l'IA.
        // Proposee : l'IA a trouvé un chauffeur habituel dans l'historique.
        // NouveauClient : aucun historique pour ce client, affectation 100% manuelle.
        // Validee : le planificateur a confirmé (ou choisi) le chauffeur final.
        public string statut { get; set; } = "Importee";

        // Proposition de l'IA, basée sur l'historique (db_mission) — jamais modifiée après coup,
        // pour pouvoir comparer plus tard la proposition à ce que le planificateur a réellement choisi.
        public string? chauffeur_propose { get; set; }
        public int? id_dossier_propose { get; set; }
        public virtual ChauffeurDossier? ChauffeurPropose { get; set; }
        public int? nombre_courses_historique { get; set; }
        public string? raison_ia { get; set; }
        public string? favoris_historique { get; set; }

        // Distance (km, à vol d'oiseau) depuis la fin de la course précédente du même chauffeur
        // ce jour-là — purement informatif (affichage), calculée par le séquenceur OR-Tools.
        public double? distance_km_precedente { get; set; }

        // Choix définitif, modifiable librement par le planificateur (intervention humaine).
        public string? chauffeur_final { get; set; }
        public int? id_dossier_final { get; set; }
        public virtual ChauffeurDossier? ChauffeurFinal { get; set; }

        public DateTime date_import { get; set; }
    }
}
