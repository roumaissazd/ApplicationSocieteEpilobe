using System.Net;
using EpilobeAI.Api.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class PrevisionServiceTests
{
    private sealed class HttpFactice : HttpMessageHandler
    {
        private readonly Queue<Func<HttpResponseMessage>> _reponses = new();

        public void Enfile(string jsonReponse) =>
            _reponses.Enqueue(() => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(jsonReponse, System.Text.Encoding.UTF8, "application/json"),
            });

        public void EnfileErreur(HttpStatusCode code) => _reponses.Enqueue(() => new HttpResponseMessage(code));
        public void EnfileExceptionReseau() => _reponses.Enqueue(() => throw new HttpRequestException("injoignable"));
        public void EnfileDelaiDepasse() => _reponses.Enqueue(() => throw new TaskCanceledException("timeout"));

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) =>
            Task.FromResult(_reponses.Dequeue()());
    }

    private static PrevisionService NouveauService(HttpFactice http) =>
        new(new HttpClient(http) { BaseAddress = new Uri("http://ai-service.test") }, NullLogger<PrevisionService>.Instance);

    private static List<PointHistoriqueDto> Historique() => new()
    {
        new PointHistoriqueDto(new DateOnly(2026, 1, 1), 5),
        new PointHistoriqueDto(new DateOnly(2026, 1, 2), 7),
    };

    [Fact]
    public async Task PrevoirAsync_ReponseSucces_RenvoieLaPrevision()
    {
        var http = new HttpFactice();
        http.Enfile("""
            {"validation":[{"date":"2026-01-01","reel":5,"base":4.5,"predit":5.1}],
             "previsions":[{"date":"2026-01-03","predit":6.2}],
             "maeModele":0.8,"maeBase":1.5,"precisionPourcentage":92.0,
             "comparaisonModeles":[{"nom":"RandomForest","mae":0.8}]}
            """);
        var service = NouveauService(http);

        var resultat = await service.PrevoirAsync(Historique(), 7);

        Assert.Equal(92.0, resultat.PrecisionPourcentage);
        Assert.Single(resultat.Previsions);
        Assert.Equal(6.2, resultat.Previsions[0].Predit);
        Assert.Single(resultat.ComparaisonModeles);
    }

    [Fact]
    public async Task PrevoirAsync_ReponseErreur_LevePrevisionIndisponibleException()
    {
        var http = new HttpFactice();
        http.EnfileErreur(HttpStatusCode.ServiceUnavailable);
        var service = NouveauService(http);

        await Assert.ThrowsAsync<PrevisionIndisponibleException>(() => service.PrevoirAsync(Historique(), 7));
    }

    [Fact]
    public async Task PrevoirAsync_ExceptionReseau_LevePrevisionIndisponibleException()
    {
        var http = new HttpFactice();
        http.EnfileExceptionReseau();
        var service = NouveauService(http);

        await Assert.ThrowsAsync<PrevisionIndisponibleException>(() => service.PrevoirAsync(Historique(), 7));
    }

    [Fact]
    public async Task PrevoirAsync_DelaiDepasse_LevePrevisionIndisponibleException()
    {
        var http = new HttpFactice();
        http.EnfileDelaiDepasse();
        var service = NouveauService(http);

        await Assert.ThrowsAsync<PrevisionIndisponibleException>(() => service.PrevoirAsync(Historique(), 7));
    }
}
