using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EpilobeAI.Api.Models
{
    // Cache des coordonnées GPS résolues par le service IA (Nominatim/OpenStreetMap) à partir
    // d'une adresse texte (prise en charge/destination d'une réservation, adresse d'un dossier
    // chauffeur). Une même adresse ("Gare de Lyon"...) revient des centaines de fois : on ne
    // la géocode qu'une fois, et on mémorise aussi les échecs pour ne pas les retenter sans arrêt
    // (Nominatim impose ~1 requête/seconde, pas question de la réinterroger pour rien).
    [Table("db_geocode_cache", Schema = "public")]
    public class GeocodeCache
    {
        [Key]
        [MaxLength(500)]
        public string adresse_normalisee { get; set; } = "";

        public double? latitude { get; set; }
        public double? longitude { get; set; }
        public bool trouve { get; set; }
        public DateTime date_maj { get; set; }
    }
}
