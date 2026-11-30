using System.Net.Http.Json;
using System.Text.Json;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public interface IPlanificationIaService
    {
        Task<ResultatAffectationIaDto> AffecterAsync();
    }

    // km_total_optimise / km_total_naif : km de trajets à vide (entre deux courses d'un même
    // chauffeur) avec l'affectation proposée par l'IA, contre une affectation "à la main" sans
    // réflexion géographique — voir ai-service/app/sequencement_engine.py. gain_pourcentage en
    // dérive (0 si aucune réservation traitée).
    public record ResultatAffectationIaDto(int Nombre, double KmTotalOptimise, double KmTotalNaif, double GainPourcentage);

    // Le service IA est injoignable, arrêté ou mal configuré (voir ai-service/).
    public class PlanificationIaIndisponibleException : Exception
    {
        public PlanificationIaIndisponibleException(string message, Exception? inner = null) : base(message, inner) { }
    }

    // Les propositions de chauffeur viennent du service IA Python (ai-service/) : un vrai solveur
    // OR-Tools (VRPTW) qui affecte chaque réservation d'une même journée à un chauffeur en tenant
    // compte du favori historique du client, de l'enchaînement géographique des courses d'un même
    // chauffeur ce jour-là, du temps de trajet entre deux courses, et du type de véhicule demandé
    // (contrainte stricte). Ce service .NET prépare les données (géocodage via cache + service IA,
    // historique, dossiers chauffeur candidats), appelle le service IA, et applique son résultat.
    public class PlanificationIaService : IPlanificationIaService
    {
        private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

        private readonly AppDbContext _context;
        private readonly HttpClient _http;
        private readonly ILogger<PlanificationIaService> _log;

        public PlanificationIaService(AppDbContext context, HttpClient http, ILogger<PlanificationIaService> log)
        {
            _context = context;
            _http = http;
            _log = log;
        }

        public async Task<ResultatAffectationIaDto> AffecterAsync()
        {
            // Ne traite que le dernier fichier importé, cohérent avec ce que la page affiche
            // (voir ReservationsController.DernierLotAsync) — un ancien lot resté sur
            // "Importee" ne sera pas traité en silence.
            var dernierLot = await _context.Reservations.MaxAsync(r => (DateTime?)r.date_import);
            var reservations = await _context.Reservations
                .Where(r => r.statut == "Importee" && r.date_import == dernierLot)
                .ToListAsync();

            if (reservations.Count == 0) return new ResultatAffectationIaDto(0, 0, 0, 0);

            // L'historique complet par client tient en mémoire (quelques dizaines de milliers
            // de lignes avec chauffeur) : plus simple et pas plus lent que refaire une requête
            // groupée par client pour chaque réservation.
            var historique = await _context.Missions
                .Where(m => m.statut != "Annulé" && m.nom_chauffeur != null)
                .Select(m => new { m.nom_client, m.prenom_chauffeur, m.nom_chauffeur, m.type_vehicule, m.heure_debut })
                .ToListAsync();

            var dossiers = await _context.ChauffeurDossiers.ToListAsync();

            var coordsParAdresse = await ResoudreCoordonneesAsync(ListerAdressesAGeocoder(reservations, dossiers));

            (double? Latitude, double? Longitude) CoordsPour(string? adresse)
            {
                if (string.IsNullOrWhiteSpace(adresse)) return (null, null);
                return coordsParAdresse.TryGetValue(adresse.Trim(), out var c) ? ((double?)c.Latitude, (double?)c.Longitude) : (null, null);
            }

            var chauffeursCandidats = dossiers.Select(d =>
            {
                var (lat, lon) = CoordsPour(AdresseDossier(d));
                return new ChauffeurCandidatDto(d.id_dossier, $"{d.prenom} {d.nom}".Trim(), lat, lon);
            }).ToList();

            var reservationsDto = reservations.Select(r =>
            {
                var (latP, lonP) = CoordsPour(r.prise_en_charge);
                var (latD, lonD) = CoordsPour(r.destination);
                return new ReservationSequencageDto(
                    r.id_reservation, r.nom_client, r.date_course, r.heure_debut, latP, lonP, latD, lonD, r.type_vehicule);
            }).ToList();

            var historiqueDto = historique
                .Select(h => new CourseHistoriqueDto(
                    h.nom_client, $"{h.prenom_chauffeur} {h.nom_chauffeur}".Trim(), h.type_vehicule, h.heure_debut))
                .ToList();

            var reponse = await AppelerSequenceurAsync(new SequencementRequeteDto(reservationsDto, historiqueDto, chauffeursCandidats));

            var parId = reservations.ToDictionary(r => r.id_reservation);
            foreach (var affectation in reponse.Affectations)
            {
                if (!parId.TryGetValue(affectation.IdReservation, out var reservation)) continue;

                reservation.statut = affectation.Statut;
                reservation.chauffeur_propose = affectation.ChauffeurPropose;
                reservation.id_dossier_propose = affectation.IdDossierPropose;
                reservation.nombre_courses_historique = affectation.NombreCoursesHistorique;
                reservation.favoris_historique = affectation.FavorisHistorique;
                reservation.raison_ia = affectation.RaisonIa;
                reservation.distance_km_precedente = affectation.DistanceKmPrecedente;

                // Par défaut, le choix final reprend la proposition de l'IA ; le planificateur
                // peut le changer librement avant de valider (intervention humaine).
                reservation.chauffeur_final = reservation.chauffeur_propose;
                reservation.id_dossier_final = reservation.id_dossier_propose;
            }

            await _context.SaveChangesAsync();
            return new ResultatAffectationIaDto(
                reponse.Affectations.Count, reponse.KmTotalOptimise, reponse.KmTotalNaif, reponse.GainPourcentage);
        }

        private static List<string> ListerAdressesAGeocoder(List<Reservation> reservations, List<ChauffeurDossier> dossiers)
        {
            var adresses = reservations
                .SelectMany(r => new[] { r.prise_en_charge, r.destination })
                .Concat(dossiers.Select(AdresseDossier))
                .Where(a => !string.IsNullOrWhiteSpace(a))
                .Select(a => a!.Trim())
                .Distinct()
                .ToList();
            return adresses;
        }

        private static string? AdresseDossier(ChauffeurDossier d)
        {
            var morceaux = new[] { d.adresse, d.code_postal, d.ville }.Where(s => !string.IsNullOrWhiteSpace(s));
            var adresse = string.Join(", ", morceaux).Trim();
            return string.IsNullOrWhiteSpace(adresse) ? null : adresse;
        }

        // Ne géocode jamais deux fois la même adresse : vérifie d'abord le cache (succès ET
        // échecs mémorisés), n'appelle le service IA/Nominatim que pour les adresses manquantes.
        private async Task<Dictionary<string, (double Latitude, double Longitude)>> ResoudreCoordonneesAsync(List<string> adresses)
        {
            var resultat = new Dictionary<string, (double Latitude, double Longitude)>();
            if (adresses.Count == 0) return resultat;

            var enCache = await _context.GeocodeCaches
                .Where(g => adresses.Contains(g.adresse_normalisee))
                .ToListAsync();

            foreach (var g in enCache)
            {
                if (g.trouve && g.latitude.HasValue && g.longitude.HasValue)
                {
                    resultat[g.adresse_normalisee] = (g.latitude.Value, g.longitude.Value);
                }
            }

            var dejaConnues = enCache.Select(g => g.adresse_normalisee).ToHashSet();
            var manquantes = adresses.Where(a => !dejaConnues.Contains(a)).ToList();
            if (manquantes.Count == 0) return resultat;

            // Nominatim impose ~1 requête/seconde : avec plusieurs centaines d'adresses (gros
            // import), tout géocoder en un seul appel HTTP dépasserait largement le délai
            // d'attente. On découpe en petits lots, et on sauvegarde chaque lot immédiatement
            // (plutôt qu'à la toute fin) : si un appel échoue ou dépasse le délai, le travail déjà
            // fait n'est pas perdu — un nouvel essai repart seulement des adresses encore manquantes.
            const int TailleLotGeocodage = 30;
            foreach (var lot in manquantes.Chunk(TailleLotGeocodage))
            {
                var reponse = await AppelerGeocodageAsync(lot.ToList());
                foreach (var r in reponse.Resultats)
                {
                    // "ON CONFLICT DO NOTHING" plutôt qu'un simple AddRange+SaveChanges : si un
                    // autre appel concurrent (double clic, nouvel essai après une longue attente)
                    // a déjà mis cette adresse en cache entre-temps, on ne plante pas — on utilise
                    // simplement ce qui existe déjà, sans jamais violer la contrainte d'unicité.
                    await _context.Database.ExecuteSqlInterpolatedAsync($@"
                        INSERT INTO public.db_geocode_cache (adresse_normalisee, latitude, longitude, trouve, date_maj)
                        VALUES ({r.Adresse}, {r.Latitude}, {r.Longitude}, {r.Trouve}, {DateTime.UtcNow})
                        ON CONFLICT (adresse_normalisee) DO NOTHING");

                    if (r.Trouve && r.Latitude.HasValue && r.Longitude.HasValue)
                    {
                        resultat[r.Adresse] = (r.Latitude.Value, r.Longitude.Value);
                    }
                }
            }

            return resultat;
        }

        private Task<GeocodageReponseDto> AppelerGeocodageAsync(List<string> adresses) =>
            EnvoyerAsync<GeocodageReponseDto>("/v1/geocodage/resoudre", new GeocodageRequeteDto(adresses));

        private Task<SequencementReponseDto> AppelerSequenceurAsync(SequencementRequeteDto requete) =>
            EnvoyerAsync<SequencementReponseDto>("/v1/planification/sequencer", requete);

        private async Task<T> EnvoyerAsync<T>(string chemin, object requete)
        {
            HttpResponseMessage reponse;
            try
            {
                reponse = await _http.PostAsJsonAsync(chemin, requete, OptionsJson);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _log.LogError(ex, "Service IA (planification) injoignable ({Chemin}).", chemin);
                throw new PlanificationIaIndisponibleException("Le service IA de planification est indisponible.", ex);
            }

            using (reponse)
            {
                if (!reponse.IsSuccessStatusCode)
                {
                    _log.LogError("Service IA (planification) : réponse {Statut} sur {Chemin}.", (int)reponse.StatusCode, chemin);
                    throw new PlanificationIaIndisponibleException("Le service IA de planification est indisponible.");
                }

                return (await reponse.Content.ReadFromJsonAsync<T>(OptionsJson))!;
            }
        }

        private record GeocodageRequeteDto(List<string> Adresses);

        private record ResultatGeocodageDto(string Adresse, double? Latitude, double? Longitude, bool Trouve);

        private record GeocodageReponseDto(List<ResultatGeocodageDto> Resultats);

        private record CourseHistoriqueDto(string NomClient, string Chauffeur, string? TypeVehicule, TimeOnly? HeureDebut);

        private record ChauffeurCandidatDto(int IdDossier, string Nom, double? Latitude, double? Longitude);

        private record ReservationSequencageDto(
            int IdReservation,
            string NomClient,
            DateOnly DateCourse,
            TimeOnly? HeureDebut,
            double? LatitudePriseEnCharge,
            double? LongitudePriseEnCharge,
            double? LatitudeDestination,
            double? LongitudeDestination,
            string? TypeVehiculeDemande);

        private record SequencementRequeteDto(
            List<ReservationSequencageDto> Reservations, List<CourseHistoriqueDto> Historique, List<ChauffeurCandidatDto> Chauffeurs);

        private record AffectationDto(
            int IdReservation,
            string Statut,
            int? IdDossierPropose,
            string? ChauffeurPropose,
            int? NombreCoursesHistorique,
            string? FavorisHistorique,
            string RaisonIa,
            double? DistanceKmPrecedente);

        private record SequencementReponseDto(
            List<AffectationDto> Affectations, double KmTotalOptimise, double KmTotalNaif, double GainPourcentage);
    }
}
