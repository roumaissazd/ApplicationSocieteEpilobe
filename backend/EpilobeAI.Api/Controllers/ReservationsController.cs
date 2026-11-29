using EpilobeAI.Api.Data;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Planification automatique : file de réservations à affecter à un chauffeur,
    // avec proposition IA basée sur l'historique (voir PlanificationIaService) et
    // intervention humaine possible à tout moment avant validation.
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur")]
    public class ReservationsController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IReservationImportService _importService;
        private readonly IPlanificationIaService _planificationIaService;

        public ReservationsController(
            AppDbContext context,
            IReservationImportService importService,
            IPlanificationIaService planificationIaService)
        {
            _context = context;
            _importService = importService;
            _planificationIaService = planificationIaService;
        }

        // GET /api/Reservations?page=1&pageSize=50&statut=Proposee&search=dupont&dateDebut=...&dateFin=...
        // Pagination côté serveur : un import peut contenir des milliers de lignes
        // (vu en pratique), impossible de tout renvoyer d'un coup sans rendre la page lente.
        // Ne montre que le dernier fichier importé (voir DernierLotAsync) : les anciens imports
        // restent en base (pour ne rien perdre) mais ne polluent plus la file affichée.
        [HttpGet]
        public async Task<ActionResult<ReservationsPageDto>> GetReservations(
            [FromQuery] string? statut,
            [FromQuery] string? search,
            [FromQuery] DateOnly? dateDebut,
            [FromQuery] DateOnly? dateFin,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 200);

            var dernierLot = await DernierLotAsync();
            var query = _context.Reservations.Where(r => r.date_import == dernierLot);
            if (!string.IsNullOrWhiteSpace(statut))
            {
                query = query.Where(r => r.statut == statut);
            }

            // Même logique que MissionsController.GetMissions (comparaison insensible à la casse).
            if (!string.IsNullOrWhiteSpace(search))
            {
                var terme = search.Trim().ToLower();
                query = query.Where(r => r.nom_client.ToLower().Contains(terme) || r.dossier.ToLower().Contains(terme));
            }

            if (dateDebut is not null)
            {
                query = query.Where(r => r.date_course >= dateDebut);
            }

            if (dateFin is not null)
            {
                query = query.Where(r => r.date_course <= dateFin);
            }

            var total = await query.CountAsync();

            var items = await query
                .OrderBy(r => r.date_course)
                .ThenBy(r => r.heure_debut)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return new ReservationsPageDto(items.Select(VersDto).ToList(), total);
        }

        // GET /api/Reservations/stats : compteurs par statut sur le dernier fichier importé
        // (pas seulement la page affichée) — sert aux cartes KPI, et DateMin/DateMax bornent la
        // navigation jour par jour du tableau.
        [HttpGet("stats")]
        public async Task<ActionResult<ReservationStatsDto>> GetStats()
        {
            var dernierLot = await DernierLotAsync();
            var lot = _context.Reservations.Where(r => r.date_import == dernierLot);

            var parStatut = await lot
                .GroupBy(r => r.statut)
                .Select(g => new { Statut = g.Key, Nombre = g.Count() })
                .ToDictionaryAsync(x => x.Statut, x => x.Nombre);

            var dateMin = await lot.MinAsync(r => (DateOnly?)r.date_course);
            var dateMax = await lot.MaxAsync(r => (DateOnly?)r.date_course);

            return new ReservationStatsDto(
                parStatut.GetValueOrDefault("Importee"),
                parStatut.GetValueOrDefault("Proposee"),
                parStatut.GetValueOrDefault("NouveauClient"),
                parStatut.GetValueOrDefault("Validee"),
                dateMin,
                dateMax);
        }

        // Horodatage exact du dernier import (toutes les lignes d'un même fichier reçoivent la
        // même valeur) : sert à ne montrer/traiter que les réservations de ce fichier-là.
        private Task<DateTime?> DernierLotAsync() =>
            _context.Reservations.MaxAsync(r => (DateTime?)r.date_import);

        [HttpPost("import")]
        public async Task<ActionResult<ReservationImportResult>> ImporterCsv(IFormFile fichier)
        {
            if (fichier == null || fichier.Length == 0)
            {
                return BadRequest(new { message = "Aucun fichier reçu." });
            }

            using var flux = fichier.OpenReadStream();
            var resultat = await _importService.ImporterAsync(flux);
            return resultat;
        }

        // Lance la proposition IA sur toutes les réservations pas encore traitées
        // (statut "Importee"). Rejouable : n'affecte jamais celles déjà proposées/validées.
        [HttpPost("affecter-ia")]
        public async Task<ActionResult<object>> AffecterAvecIa()
        {
            try
            {
                var resultat = await _planificationIaService.AffecterAsync();
                return new
                {
                    traitees = resultat.Nombre,
                    kmTotalOptimise = resultat.KmTotalOptimise,
                    kmTotalNaif = resultat.KmTotalNaif,
                    gainPourcentage = resultat.GainPourcentage,
                };
            }
            catch (PlanificationIaIndisponibleException)
            {
                return StatusCode(503, new { message = "Le service IA de planification est indisponible, réessaie plus tard." });
            }
        }

        // Intervention humaine : change et/ou valide le chauffeur final d'une réservation.
        [HttpPut("{id:int}")]
        public async Task<IActionResult> MettreAJour(int id, [FromBody] MajReservationRequest requete)
        {
            var reservation = await _context.Reservations.FindAsync(id);
            if (reservation == null) return NotFound();

            reservation.chauffeur_final = requete.ChauffeurFinal;
            reservation.id_dossier_final = requete.IdDossierFinal;

            if (requete.Valider)
            {
                if (string.IsNullOrWhiteSpace(reservation.chauffeur_final))
                {
                    return BadRequest(new { message = "Choisis un chauffeur avant de valider." });
                }
                reservation.statut = "Validee";
            }
            else if (reservation.statut == "Validee")
            {
                // Le planificateur rouvre une réservation déjà validée pour la modifier :
                // elle redevient éditable (et devra être revalidée) au lieu de rester figée.
                reservation.statut = string.IsNullOrWhiteSpace(reservation.chauffeur_final) ? "Importee" : "Proposee";
            }

            await _context.SaveChangesAsync();
            return Ok(VersDto(reservation));
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Supprimer(int id)
        {
            var reservation = await _context.Reservations.FindAsync(id);
            if (reservation == null) return NotFound();

            _context.Reservations.Remove(reservation);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        private static ReservationDto VersDto(Models.Reservation r) => new(
            r.id_reservation,
            r.dossier,
            r.nom_client,
            r.passagers,
            r.date_course,
            r.heure_debut,
            r.prise_en_charge,
            r.destination,
            r.statut,
            r.chauffeur_propose,
            r.id_dossier_propose,
            r.nombre_courses_historique,
            r.raison_ia,
            r.favoris_historique,
            r.chauffeur_final,
            r.id_dossier_final,
            r.type_vehicule,
            r.distance_km_precedente);
    }

    public record MajReservationRequest(string? ChauffeurFinal, int? IdDossierFinal, bool Valider);

    public record ReservationsPageDto(List<ReservationDto> Items, int Total);

    public record ReservationStatsDto(
        int Importee, int Proposee, int NouveauClient, int Validee, DateOnly? DateMin, DateOnly? DateMax);

    public record ReservationDto(
        int IdReservation,
        string Dossier,
        string NomClient,
        string Passagers,
        DateOnly DateCourse,
        TimeOnly? HeureDebut,
        string? PriseEnCharge,
        string? Destination,
        string Statut,
        string? ChauffeurPropose,
        int? IdDossierPropose,
        int? NombreCoursesHistorique,
        string? RaisonIa,
        string? FavorisHistorique,
        string? ChauffeurFinal,
        int? IdDossierFinal,
        string? TypeVehicule,
        double? DistanceKmPrecedente);
}
