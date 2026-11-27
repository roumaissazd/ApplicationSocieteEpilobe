using System.Net.Http.Json;
using System.Text.Json;

namespace EpilobeAI.Api.Services
{
    public interface IPrevisionService
    {
        Task<PrevisionReponseDto> PrevoirAsync(List<PointHistoriqueDto> historique, int horizonJours);
    }

    // Le service IA est injoignable, arrêté ou mal configuré (voir ai-service/).
    public class PrevisionIndisponibleException : Exception
    {
        public PrevisionIndisponibleException(string message, Exception? inner = null) : base(message, inner) { }
    }

    // Prévision du nombre de missions à venir — un vrai modèle de Machine Learning (scikit-learn),
    // entraîné côté service IA Python sur l'historique réel (db_mission), en complément de
    // l'optimisation OR-Tools utilisée pour le séquencement (voir PlanificationIaService). Ce
    // service .NET se contente de transmettre la série quotidienne et de relayer le résultat.
    public class PrevisionService : IPrevisionService
    {
        private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

        private readonly HttpClient _http;
        private readonly ILogger<PrevisionService> _log;

        public PrevisionService(HttpClient http, ILogger<PrevisionService> log)
        {
            _http = http;
            _log = log;
        }

        public async Task<PrevisionReponseDto> PrevoirAsync(List<PointHistoriqueDto> historique, int horizonJours)
        {
            HttpResponseMessage reponse;
            try
            {
                reponse = await _http.PostAsJsonAsync(
                    "/v1/prevision/demande",
                    new PrevisionRequeteDto(historique, horizonJours),
                    OptionsJson);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _log.LogError(ex, "Service IA (prévision) injoignable.");
                throw new PrevisionIndisponibleException("Le service IA de prévision est indisponible.", ex);
            }

            using (reponse)
            {
                if (!reponse.IsSuccessStatusCode)
                {
                    _log.LogError("Service IA (prévision) : réponse {Statut}.", (int)reponse.StatusCode);
                    throw new PrevisionIndisponibleException("Le service IA de prévision est indisponible.");
                }

                return (await reponse.Content.ReadFromJsonAsync<PrevisionReponseDto>(OptionsJson))!;
            }
        }
    }

    public record PointHistoriqueDto(DateOnly Date, int Nombre);

    public record PrevisionRequeteDto(List<PointHistoriqueDto> Historique, int HorizonJours);

    public record PointValidationDto(DateOnly Date, int Reel, double Base, double Predit);

    public record PointPrevisionDto(DateOnly Date, double Predit);

    public record ComparaisonModeleDto(string Nom, double Mae);

    public record PrevisionReponseDto(
        List<PointValidationDto> Validation,
        List<PointPrevisionDto> Previsions,
        double MaeModele,
        double MaeBase,
        double PrecisionPourcentage,
        List<ComparaisonModeleDto> ComparaisonModeles);
}
