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
        private readonly IWebHostEnvironment _environnement;

        public ReservationsController(
            AppDbContext context,
            IReservationImportService importService,
            IPlanificationIaService planificationIaService,
            IWebHostEnvironment environnement)
        {
            _context = context;
            _importService = importService;
            _planificationIaService = planificationIaService;
            _environnement = environnement;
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
                parStatut.GetValueOrDefault("Annulé"),
                dateMin,
                dateMax);
        }

        // Horodatage exact du dernier import (toutes les lignes d'un même fichier reçoivent la
        // même valeur) : sert à ne montrer/traiter que les réservations de ce fichier-là.
        private Task<DateTime?> DernierLotAsync() =>
            _context.Reservations.MaxAsync(r => (DateTime?)r.date_import);

        // GET /api/Reservations/trace?date=AAAA-MM-JJ : itinéraire réel de chaque chauffeur ce
        // jour-là (voir TraceChauffeursPopup.jsx — aide le planificateur à juger si l'enchaînement
        // proposé par l'IA est cohérent). "A un chauffeur" est le seul critère : peu importe le
        // statut exact (Proposee, Validee...), du moment qu'un nom est renseigné. Pas de carte ni de
        // coordonnées ici (retiré après retour utilisateur) : uniquement l'ordre chronologique.
        [HttpGet("trace")]
        public async Task<ActionResult<List<TraceChauffeurDto>>> GetTrace([FromQuery] DateOnly date)
        {
            var dernierLot = await DernierLotAsync();
            var reservations = await _context.Reservations
                .Where(r => r.date_import == dernierLot && r.date_course == date && r.chauffeur_final != null && r.chauffeur_final != "")
                .OrderBy(r => r.heure_debut)
                .ToListAsync();

            var groupes = reservations
                .GroupBy(r => r.chauffeur_final!)
                .Select(g => new TraceChauffeurDto(
                    g.Key,
                    g.OrderBy(r => r.heure_debut)
                        .Select(r => new ArretDto(r.id_reservation, r.nom_client, r.heure_debut, r.prise_en_charge, r.destination))
                        .ToList()))
                .OrderBy(t => t.Chauffeur)
                .ToList();

            return Ok(groupes);
        }

        // POST /api/Reservations/valider-jour?date=AAAA-MM-JJ : valide en une fois toutes les
        // réservations de ce jour qui ont déjà un chauffeur (proposé par l'IA ou choisi à la main) —
        // évite de cliquer "Valider" une par une. Celles sans chauffeur ne sont jamais touchées
        // (même règle que la validation individuelle, voir MettreAJour) : juste comptées à part pour
        // que le planificateur sache combien il lui reste à traiter manuellement.
        [HttpPost("valider-jour")]
        public async Task<ActionResult<object>> ValiderJour([FromQuery] DateOnly date)
        {
            var dernierLot = await DernierLotAsync();
            var reservations = await _context.Reservations
                .Where(r => r.date_import == dernierLot && r.date_course == date && r.statut != "Validee" && r.statut != "Annulé")
                .ToListAsync();

            var avecChauffeur = reservations.Where(r => !string.IsNullOrWhiteSpace(r.chauffeur_final)).ToList();
            foreach (var reservation in avecChauffeur)
            {
                reservation.statut = "Validee";
            }
            await _context.SaveChangesAsync();

            return Ok(new { validees = avecChauffeur.Count, sansChauffeur = reservations.Count - avecChauffeur.Count });
        }

        [HttpPost("import")]
        public async Task<ActionResult<ReservationImportResult>> ImporterCsv(IFormFile fichier)
        {
            if (fichier == null || fichier.Length == 0)
            {
                return BadRequest(new { message = "Aucun fichier reçu." });
            }

            await ImportArchiveService.ArchiverAsync(_environnement, "reservations", fichier.FileName, fichier.OpenReadStream());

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

        // Ajout manuel d'une réservation (hors import CSV) : rejoint le lot en cours (même
        // date_import que les réservations déjà affichées) pour apparaître tout de suite dans la
        // file du jour, plutôt que de former son propre lot invisible. "Importee" : passe par le
        // circuit normal (proposition IA puis validation), comme une ligne venue d'un CSV.
        [HttpPost]
        public async Task<ActionResult<ReservationDto>> Creer([FromBody] CreerReservationRequest requete)
        {
            if (string.IsNullOrWhiteSpace(requete.NomClient))
            {
                return BadRequest(new { message = "Le nom du client est obligatoire." });
            }

            var dernierLot = await DernierLotAsync();
            var reservation = new Models.Reservation
            {
                nom_client = requete.NomClient.Trim(),
                telephone = string.IsNullOrWhiteSpace(requete.Telephone) ? null : requete.Telephone.Trim(),
                email = string.IsNullOrWhiteSpace(requete.Email) ? null : requete.Email.Trim(),
                passagers = string.IsNullOrWhiteSpace(requete.Passagers) ? requete.NomClient.Trim() : requete.Passagers.Trim(),
                date_course = requete.DateCourse,
                heure_debut = TimeOnly.TryParse(requete.HeureDebut, out var heure) ? heure : null,
                prise_en_charge = string.IsNullOrWhiteSpace(requete.PriseEnCharge) ? null : requete.PriseEnCharge.Trim(),
                destination = string.IsNullOrWhiteSpace(requete.Destination) ? null : requete.Destination.Trim(),
                type_service = requete.TypeService,
                type_vehicule = string.IsNullOrWhiteSpace(requete.TypeVehicule) ? null : requete.TypeVehicule.Trim(),
                statut = "Importee",
                date_import = dernierLot ?? DateTime.UtcNow,
            };

            _context.Reservations.Add(reservation);
            await _context.SaveChangesAsync();

            // "M" + id : distingue d'un dossier Wayplan (toujours numérique) un ajout manuel, connu
            // seulement une fois l'id attribué par la base — d'où le second SaveChanges.
            reservation.dossier = $"M{reservation.id_reservation}";

            // Même nom (insensible à la casse) déjà dans db_client : on met à jour plutôt que
            // dupliquer, et seulement les champs renseignés cette fois (on n'efface jamais un
            // téléphone/email déjà connu avec une case laissée vide).
            var nomNormalise = requete.NomClient.Trim().ToLower();
            var client = await _context.Clients.FirstOrDefaultAsync(c => c.nom_client.ToLower() == nomNormalise);
            if (client == null)
            {
                client = new Models.Client { nom_client = requete.NomClient.Trim() };
                _context.Clients.Add(client);
            }
            if (!string.IsNullOrWhiteSpace(requete.Telephone)) client.tel_fixe = requete.Telephone.Trim();
            if (!string.IsNullOrWhiteSpace(requete.Email)) client.email = requete.Email.Trim();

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
            r.telephone,
            r.email,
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
            r.distance_km_precedente,
            r.type_service);
    }

    public record MajReservationRequest(string? ChauffeurFinal, int? IdDossierFinal, bool Valider);

    public record CreerReservationRequest(
        string NomClient,
        DateOnly DateCourse,
        // string, pas TimeOnly : le convertisseur JSON intégré de TimeOnly exige un format strict
        // ("HH:mm:ss") et rejette le "HH:mm" (sans secondes) qu'envoie <input type="time">. Parsé à
        // la main ci-dessous avec TimeOnly.TryParse, plus tolérant.
        string? HeureDebut,
        string? Telephone,
        string? Email,
        string? Passagers,
        string? PriseEnCharge,
        string? Destination,
        string? TypeService,
        string? TypeVehicule);

    public record ReservationsPageDto(List<ReservationDto> Items, int Total);

    public record ReservationStatsDto(
        int Importee, int Proposee, int NouveauClient, int Validee, int Annulee, DateOnly? DateMin, DateOnly? DateMax);

    public record ReservationDto(
        int IdReservation,
        string Dossier,
        string NomClient,
        string? Telephone,
        string? Email,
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
        double? DistanceKmPrecedente,
        string? TypeService);

    public record TraceChauffeurDto(string Chauffeur, List<ArretDto> Arrets);

    public record ArretDto(
        int IdReservation,
        string NomClient,
        TimeOnly? HeureDebut,
        string? PriseEnCharge,
        string? Destination);
}
