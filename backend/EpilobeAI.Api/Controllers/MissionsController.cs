using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Historique de planification (demandes de courses importées depuis Wayplan,
    // voir Services/MissionImportService.cs) — dataset réel utilisé aussi comme
    // base pour le futur module d'affectation IA/OR-Tools.
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur,Visiteur")]
    public class MissionsController : ControllerBase
    {
        // Taille maximale d'un fichier envoyé (les exports Wayplan complets font ~70 Mo).
        private const long TailleMaxImport = 150L * 1024 * 1024;

        private readonly AppDbContext _context;
        private readonly IMissionImportService _import;
        private readonly IPrevisionService _prevision;
        private readonly IWebHostEnvironment _environnement;

        public MissionsController(
            AppDbContext context,
            IMissionImportService import,
            IPrevisionService prevision,
            IWebHostEnvironment environnement)
        {
            _context = context;
            _import = import;
            _prevision = prevision;
            _environnement = environnement;
        }

        // POST /api/Missions/import  (multipart/form-data, champ « fichier »)
        // Envoie un export Wayplan (.csv, séparateur « ; ») : les nouvelles missions sont ajoutées à la
        // base, celles déjà présentes sont ignorées (ré-envoyer le même fichier est sans danger).
        [HttpPost("import")]
        [Authorize(Roles = "Admin,Planificateur")]
        [RequestSizeLimit(TailleMaxImport)]
        [RequestFormLimits(MultipartBodyLengthLimit = TailleMaxImport)]
        public async Task<ActionResult<MissionImportResult>> ImporterCsv(IFormFile? fichier)
        {
            if (fichier is null || fichier.Length == 0)
            {
                return BadRequest(new { message = "Aucun fichier reçu." });
            }

            if (!Path.GetExtension(fichier.FileName).Equals(".csv", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "Seuls les fichiers .csv sont acceptés." });
            }

            await ImportArchiveService.ArchiverAsync(_environnement, "missions", fichier.FileName, fichier.OpenReadStream());

            try
            {
                await using var flux = fichier.OpenReadStream();
                return await _import.ImportStreamAsync(flux);
            }
            catch (InvalidDataException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        // GET /api/Missions?search=dupont&dateDebut=2026-07-01&dateFin=2026-07-31&page=1&pageSize=50
        // Pagination côté serveur : la table peut contenir 100k+ lignes, impossible de
        // tout renvoyer d'un coup. Le total renvoyé (sur l'ensemble des pages, pas
        // seulement celle-ci) permet au frontend d'afficher "page 1/2621" etc.
        [HttpGet]
        public async Task<ActionResult<MissionsPageDto>> GetMissions(
            [FromQuery] string? search,
            [FromQuery] DateOnly? dateDebut,
            [FromQuery] DateOnly? dateFin,
            [FromQuery] int page = 1,
            [FromQuery] int pageSize = 50)
        {
            page = Math.Max(1, page);
            pageSize = Math.Clamp(pageSize, 1, 500);

            var query = _context.Missions.AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var terme = search.Trim().ToLower();
                query = query.Where(m =>
                    m.nom_client.ToLower().Contains(terme) ||
                    m.passagers.ToLower().Contains(terme) ||
                    (m.nom_chauffeur ?? "").ToLower().Contains(terme) ||
                    (m.prenom_chauffeur ?? "").ToLower().Contains(terme) ||
                    (m.prise_en_charge ?? "").ToLower().Contains(terme) ||
                    (m.destination ?? "").ToLower().Contains(terme));
            }

            if (dateDebut is not null)
            {
                query = query.Where(m => m.date_mission >= dateDebut);
            }

            if (dateFin is not null)
            {
                query = query.Where(m => m.date_mission <= dateFin);
            }

            var total = await query.CountAsync();

            var items = await query
                .OrderBy(m => m.date_mission)
                .ThenBy(m => m.heure_debut)
                .Skip((page - 1) * pageSize)
                .Take(pageSize)
                .ToListAsync();

            return new MissionsPageDto(items, total);
        }

        // GET /api/Missions/jour?date=2026-09-30 : toutes les courses d'une journée, sans pagination.
        [HttpGet("jour")]
        public async Task<ActionResult<IEnumerable<Mission>>> GetMissionsDuJour([FromQuery] DateOnly date)
        {
            return await _context.Missions
                .Where(m => m.date_mission == date)
                .OrderBy(m => m.heure_debut)
                .ToListAsync();
        }

        // GET /api/Missions/stats?dateDebut=2026-07-01&dateFin=2026-07-31
        // Chiffres pour le dashboard d'historique : total, CA, répartition par statut.
        [HttpGet("stats")]
        public async Task<ActionResult<MissionStatsDto>> GetStats(
            [FromQuery] DateOnly? dateDebut,
            [FromQuery] DateOnly? dateFin)
        {
            var query = _context.Missions.AsQueryable();

            if (dateDebut is not null)
            {
                query = query.Where(m => m.date_mission >= dateDebut);
            }

            if (dateFin is not null)
            {
                query = query.Where(m => m.date_mission <= dateFin);
            }

            // MinAsync/MaxAsync se traduisent en agrégats SQL (quasi instantanés avec un index) —
            // charger les 131k lignes en mémoire juste pour prendre la première et la dernière
            // après tri était inutilement coûteux.
            var dateMin = await _context.Missions.MinAsync(m => (DateOnly?)m.date_mission);
            var dateMax = await _context.Missions.MaxAsync(m => (DateOnly?)m.date_mission);

            var parStatut = await query
                .GroupBy(m => m.statut)
                .Select(g => new MissionStatutCompteDto(g.Key, g.Count()))
                .ToListAsync();

            var total = parStatut.Sum(s => s.Nombre);
            var caTtc = await query.SumAsync(m => (decimal?)m.prix_vente_ttc) ?? 0m;

            return new MissionStatsDto(
                total,
                caTtc,
                parStatut.OrderByDescending(s => s.Nombre).ToList(),
                dateMin,
                dateMax);
        }

        // GET /api/Missions/statistiques?dateDebut=2026-01-01&dateFin=2026-08-31&granularite=mois
        // Statistiques pour les courbes : évolution dans le temps (par mois ou par jour), répartition par
        // jour de la semaine et par heure de départ, meilleurs clients et chauffeurs. Les missions annulées
        // sont comptées à part et exclues des répartitions de charge (jour, heure, classements).
        // Avec `statuts` (ex: ?statuts=Annulé ou ?statuts=Mission terminée&statuts=Traitement retour), tout est
        // calculé sur ces seuls statuts (y compris « Annulé », qui n'est alors plus exclu des répartitions) et
        // `totalPeriode` donne le nombre de missions de la période, tous statuts confondus, pour la part en %.
        [HttpGet("statistiques")]
        public async Task<ActionResult<MissionStatistiquesDto>> GetStatistiques(
            [FromQuery] DateOnly? dateDebut,
            [FromQuery] DateOnly? dateFin,
            [FromQuery] string[]? statuts,
            [FromQuery] string granularite = "mois")
        {
            var parJour = granularite.Equals("jour", StringComparison.OrdinalIgnoreCase);
            if (!parJour && !granularite.Equals("mois", StringComparison.OrdinalIgnoreCase))
            {
                return BadRequest(new { message = "granularite doit valoir 'mois' ou 'jour'." });
            }

            if (dateDebut is not null && dateFin is not null && dateDebut > dateFin)
            {
                return BadRequest(new { message = "dateDebut doit être antérieure ou égale à dateFin." });
            }

            const string statutAnnule = "Annulé";

            var query = _context.Missions.AsQueryable();
            if (dateDebut is not null) query = query.Where(m => m.date_mission >= dateDebut);
            if (dateFin is not null) query = query.Where(m => m.date_mission <= dateFin);

            var filtreStatuts = statuts is { Length: > 0 };
            var totalPeriode = filtreStatuts ? await query.CountAsync() : 0;
            if (filtreStatuts)
            {
                var liste = statuts!;
                query = query.Where(m => liste.Contains(m.statut));
            }

            // Charge = missions réellement à servir : sans filtre de statut on écarte les annulées ;
            // avec un filtre explicite on garde exactement les statuts demandés.
            var nonAnnulees = filtreStatuts ? query : query.Where(m => m.statut != statutAnnule);

            // Une seule requête agrégée par jour ; les regroupements par mois / jour de la semaine
            // se font ensuite en mémoire (au plus ~1 300 lignes pour 3,5 ans).
            var jours = await query
                .GroupBy(m => m.date_mission)
                .Select(g => new
                {
                    Date = g.Key,
                    Missions = g.Count(),
                    Annulees = g.Count(m => m.statut == statutAnnule),
                    CaTtc = g.Sum(m => m.prix_vente_ttc ?? 0m),
                })
                .OrderBy(j => j.Date)
                .ToListAsync();

            var total = jours.Sum(j => j.Missions);
            if (!filtreStatuts) totalPeriode = total;
            var annulees = jours.Sum(j => j.Annulees);
            var caTtc = jours.Sum(j => j.CaTtc);
            var avecPrix = await nonAnnulees.CountAsync(m => m.prix_vente_ttc > 0);

            var evolution = parJour
                ? jours.Select(j => new MissionPointEvolutionDto(
                        j.Date.ToString("yyyy-MM-dd"), j.Missions, j.Annulees, j.CaTtc))
                    .ToList()
                : jours.GroupBy(j => new { j.Date.Year, j.Date.Month })
                    .Select(g => new MissionPointEvolutionDto(
                        $"{g.Key.Year:0000}-{g.Key.Month:00}",
                        g.Sum(j => j.Missions),
                        g.Sum(j => j.Annulees),
                        g.Sum(j => j.CaTtc)))
                    .ToList();

            string[] nomsJours = { "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche" };
            var parJourSemaine = Enumerable.Range(1, 7)
                .Select(iso => new MissionPointJourSemaineDto(
                    iso,
                    nomsJours[iso - 1],
                    jours.Where(j => (((int)j.Date.DayOfWeek + 6) % 7) + 1 == iso)
                        .Sum(j => filtreStatuts ? j.Missions : j.Missions - j.Annulees)))
                .ToList();

            var parStatut = (await query
                    .GroupBy(m => m.statut)
                    .Select(g => new { Statut = g.Key, Nombre = g.Count() })
                    .ToListAsync())
                .OrderByDescending(s => s.Nombre)
                .Select(s => new MissionStatutCompteDto(s.Statut, s.Nombre))
                .ToList();

            var heures = await nonAnnulees
                .Where(m => m.heure_debut != null)
                .GroupBy(m => m.heure_debut)
                .Select(g => new { Heure = g.Key, Missions = g.Count() })
                .ToListAsync();
            var parHeure = Enumerable.Range(0, 24)
                .Select(h => new MissionPointHeureDto(h, heures.Where(x => x.Heure!.Value.Hour == h).Sum(x => x.Missions)))
                .ToList();

            var topClients = await nonAnnulees
                .GroupBy(m => m.nom_client)
                .Select(g => new { Nom = g.Key, Missions = g.Count(), CaTtc = g.Sum(m => m.prix_vente_ttc ?? 0m) })
                .OrderByDescending(x => x.Missions)
                .Take(10)
                .ToListAsync();

            var topChauffeurs = await nonAnnulees
                .Where(m => m.nom_chauffeur != null && m.nom_chauffeur != "")
                .GroupBy(m => new { m.prenom_chauffeur, m.nom_chauffeur })
                .Select(g => new { g.Key.prenom_chauffeur, g.Key.nom_chauffeur, Missions = g.Count(), CaTtc = g.Sum(m => m.prix_vente_ttc ?? 0m) })
                .OrderByDescending(x => x.Missions)
                .Take(10)
                .ToListAsync();

            return new MissionStatistiquesDto(
                total,
                annulees,
                total > 0 ? Math.Round(annulees * 100.0 / total, 1) : 0,
                caTtc,
                avecPrix > 0 ? Math.Round(caTtc / avecPrix, 2) : 0,
                parJour ? "jour" : "mois",
                evolution,
                parJourSemaine,
                parHeure,
                topClients.Select(c => new MissionClassementDto(c.Nom, c.Missions, c.CaTtc)).ToList(),
                topChauffeurs.Select(c => new MissionClassementDto(
                    $"{c.prenom_chauffeur} {c.nom_chauffeur}".Trim(), c.Missions, c.CaTtc)).ToList(),
                totalPeriode,
                parStatut);
        }

        // GET /api/Missions/prevision?horizonJours=14
        // Prévision du nombre de missions à venir (vrai Machine Learning, voir ai-service/app/prevision_engine.py),
        // en complément de l'optimisation OR-Tools utilisée pour le séquencement (Planification IA).
        [HttpGet("prevision")]
        public async Task<ActionResult<PrevisionReponseDto>> GetPrevision([FromQuery] int horizonJours = 14)
        {
            horizonJours = Math.Clamp(horizonJours, 1, 90);

            // EF Core ne sait pas traduire une projection directe vers un record après un GroupBy :
            // on passe par un type anonyme (traductible en SQL), comme dans GetStatistiques ci-dessus,
            // puis on construit les records une fois les données chargées en mémoire.
            var jours = await _context.Missions
                .GroupBy(m => m.date_mission)
                .Select(g => new { Date = g.Key, Nombre = g.Count() })
                .OrderBy(j => j.Date)
                .ToListAsync();

            var historique = jours.Select(j => new PointHistoriqueDto(j.Date, j.Nombre)).ToList();

            try
            {
                return await _prevision.PrevoirAsync(historique, horizonJours);
            }
            catch (PrevisionIndisponibleException)
            {
                return StatusCode(503, new { message = "Le service IA de prévision est indisponible, réessaie plus tard." });
            }
        }
    }

    public record MissionsPageDto(List<Mission> Items, int Total);

    public record MissionStatutCompteDto(string Statut, int Nombre);

    public record MissionPointEvolutionDto(string Periode, int Missions, int Annulees, decimal CaTtc);

    public record MissionPointJourSemaineDto(int Jour, string Libelle, int Missions);

    public record MissionPointHeureDto(int Heure, int Missions);

    public record MissionClassementDto(string Nom, int Missions, decimal CaTtc);

    public record MissionStatistiquesDto(
        int Total,
        int Annulees,
        double TauxAnnulation,
        decimal CaTtc,
        decimal PanierMoyen,
        string Granularite,
        List<MissionPointEvolutionDto> Evolution,
        List<MissionPointJourSemaineDto> ParJourSemaine,
        List<MissionPointHeureDto> ParHeure,
        List<MissionClassementDto> TopClients,
        List<MissionClassementDto> TopChauffeurs,
        int TotalPeriode,
        List<MissionStatutCompteDto> ParStatut);

    public record MissionStatsDto(
        int Total,
        decimal CaTtc,
        List<MissionStatutCompteDto> ParStatut,
        DateOnly? DateMin,
        DateOnly? DateMax);
}
