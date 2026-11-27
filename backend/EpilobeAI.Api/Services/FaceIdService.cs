using System.Net.Http.Headers;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace EpilobeAI.Api.Services
{
    // Yaw > 0 : tête tournée vers SA gauche ; Pitch : rapport nez/bouche (baisse quand on lève la tête). Voir ai-service.
    public record EmpreinteCalculee(float[] Empreinte, string Modele, double ScoreDetection, int TailleVisage, double Yaw, double Pitch);

    public record VerificationVisage(bool Correspond, double Score, double Seuil, string Modele, double Yaw, double Pitch);

    // Photo inexploitable (aucun visage, plusieurs visages, trop flou...) : message destiné à l'utilisateur.
    public class FaceIdException : Exception
    {
        public string Code { get; }

        public FaceIdException(string code, string message) : base(message)
        {
            Code = code;
        }
    }

    // Le service Python est arrêté, injoignable ou mal configuré.
    public class FaceIdIndisponibleException : Exception
    {
        public FaceIdIndisponibleException(string message, Exception? inner = null) : base(message, inner) { }
    }

    public interface IFaceIdService
    {
        Task<EmpreinteCalculee> CalculerEmpreinteAsync(byte[] image, CancellationToken ct = default);

        Task<VerificationVisage> VerifierAsync(byte[] image, IReadOnlyList<float[]> references, CancellationToken ct = default);
    }

    // Client du service IA Python (dossier ai-service/). Il ne stocke rien : il calcule et compare.
    public class FaceIdService : IFaceIdService
    {
        private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

        private readonly HttpClient _http;
        private readonly ILogger<FaceIdService> _log;

        public FaceIdService(HttpClient http, ILogger<FaceIdService> log)
        {
            _http = http;
            _log = log;
        }

        public async Task<EmpreinteCalculee> CalculerEmpreinteAsync(byte[] image, CancellationToken ct = default)
        {
            using var contenu = new MultipartFormDataContent { { Fichier(image), "image", "visage.jpg" } };
            var r = await EnvoyerAsync("/v1/face/embed", contenu, ct);
            return new EmpreinteCalculee(r.Empreinte, r.Modele, r.ScoreDetection, r.TailleVisage, r.Yaw, r.Pitch);
        }

        public async Task<VerificationVisage> VerifierAsync(
            byte[] image, IReadOnlyList<float[]> references, CancellationToken ct = default)
        {
            using var contenu = new MultipartFormDataContent
            {
                { Fichier(image), "image", "visage.jpg" },
                { new StringContent(JsonSerializer.Serialize(references, OptionsJson)), "references" },
            };
            var r = await EnvoyerAsync<ReponseVerification>("/v1/face/verify", contenu, ct);
            return new VerificationVisage(r.Correspond, r.Score, r.Seuil, r.Modele, r.Yaw, r.Pitch);
        }

        private static ByteArrayContent Fichier(byte[] image)
        {
            var c = new ByteArrayContent(image);
            c.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
            return c;
        }

        private Task<ReponseEmpreinte> EnvoyerAsync(string chemin, HttpContent contenu, CancellationToken ct) =>
            EnvoyerAsync<ReponseEmpreinte>(chemin, contenu, ct);

        private async Task<T> EnvoyerAsync<T>(string chemin, HttpContent contenu, CancellationToken ct)
        {
            HttpResponseMessage reponse;
            try
            {
                reponse = await _http.PostAsync(chemin, contenu, ct);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _log.LogError(ex, "Service IA injoignable ({Chemin}).", chemin);
                throw new FaceIdIndisponibleException("Le service de reconnaissance faciale est indisponible.", ex);
            }

            using (reponse)
            {
                if (reponse.IsSuccessStatusCode)
                {
                    return (await reponse.Content.ReadFromJsonAsync<T>(OptionsJson, ct))!;
                }

                // 4xx métier (422 « aucun visage »…) : on relaie le message. Le reste est une panne ou une
                // mauvaise configuration (clé invalide = 401) : on la journalise sans la montrer à l'utilisateur.
                if ((int)reponse.StatusCode is 400 or 413 or 422)
                {
                    var erreur = await reponse.Content.ReadFromJsonAsync<ReponseErreur>(OptionsJson, ct);
                    throw new FaceIdException(erreur?.Code ?? "erreur", erreur?.Message ?? "Photo inexploitable.");
                }

                _log.LogError("Service IA : réponse {Statut} sur {Chemin}.", (int)reponse.StatusCode, chemin);
                throw new FaceIdIndisponibleException("Le service de reconnaissance faciale est indisponible.");
            }
        }

        private record ReponseEmpreinte(
            float[] Empreinte, string Modele, double ScoreDetection, int TailleVisage, double Yaw, double Pitch);

        private record ReponseVerification(bool Correspond, double Score, double Seuil, string Modele, double Yaw, double Pitch);

        private record ReponseErreur(string Code, string Message);
    }
}
