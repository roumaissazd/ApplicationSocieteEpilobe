using System.Net;
using EpilobeAI.Api.Services;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class FaceIdServiceTests
{
    private sealed class HttpFactice : HttpMessageHandler
    {
        private readonly Queue<Func<HttpResponseMessage>> _reponses = new();

        public void Enfile(HttpStatusCode code, string jsonReponse) =>
            _reponses.Enqueue(() => new HttpResponseMessage(code)
            {
                Content = new StringContent(jsonReponse, System.Text.Encoding.UTF8, "application/json"),
            });

        public void EnfileExceptionReseau() => _reponses.Enqueue(() => throw new HttpRequestException("injoignable"));
        public void EnfileDelaiDepasse() => _reponses.Enqueue(() => throw new TaskCanceledException("timeout"));

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) =>
            Task.FromResult(_reponses.Dequeue()());
    }

    private static FaceIdService NouveauService(HttpFactice http) =>
        new(new HttpClient(http) { BaseAddress = new Uri("http://ai-service.test") }, NullLogger<FaceIdService>.Instance);

    [Fact]
    public async Task CalculerEmpreinteAsync_ReponseSucces_RenvoieLEmpreinte()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.OK, """{"empreinte":[1,2,3],"modele":"m1","scoreDetection":0.95,"tailleVisage":120,"yaw":0.02,"pitch":0.6}""");
        var service = NouveauService(http);

        var resultat = await service.CalculerEmpreinteAsync(new byte[] { 1, 2, 3 });

        Assert.Equal(new float[] { 1, 2, 3 }, resultat.Empreinte);
        Assert.Equal("m1", resultat.Modele);
        Assert.Equal(120, resultat.TailleVisage);
    }

    [Fact]
    public async Task CalculerEmpreinteAsync_Erreur422_LeveFaceIdExceptionAvecCodeEtMessage()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.UnprocessableEntity, """{"code":"aucun_visage","message":"Aucun visage détecté."}""");
        var service = NouveauService(http);

        var ex = await Assert.ThrowsAsync<FaceIdException>(() => service.CalculerEmpreinteAsync(new byte[] { 1 }));

        Assert.Equal("aucun_visage", ex.Code);
        Assert.Equal("Aucun visage détecté.", ex.Message);
    }

    [Fact]
    public async Task CalculerEmpreinteAsync_Erreur400_LeveAussiFaceIdException()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.BadRequest, """{"code":"image_invalide","message":"Image illisible."}""");
        var service = NouveauService(http);

        await Assert.ThrowsAsync<FaceIdException>(() => service.CalculerEmpreinteAsync(new byte[] { 1 }));
    }

    [Fact]
    public async Task CalculerEmpreinteAsync_Erreur500_LeveFaceIdIndisponibleException()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.InternalServerError, "");
        var service = NouveauService(http);

        await Assert.ThrowsAsync<FaceIdIndisponibleException>(() => service.CalculerEmpreinteAsync(new byte[] { 1 }));
    }

    [Fact]
    public async Task CalculerEmpreinteAsync_ExceptionReseau_LeveFaceIdIndisponibleException()
    {
        var http = new HttpFactice();
        http.EnfileExceptionReseau();
        var service = NouveauService(http);

        await Assert.ThrowsAsync<FaceIdIndisponibleException>(() => service.CalculerEmpreinteAsync(new byte[] { 1 }));
    }

    [Fact]
    public async Task CalculerEmpreinteAsync_DelaiDepasse_LeveFaceIdIndisponibleException()
    {
        var http = new HttpFactice();
        http.EnfileDelaiDepasse();
        var service = NouveauService(http);

        await Assert.ThrowsAsync<FaceIdIndisponibleException>(() => service.CalculerEmpreinteAsync(new byte[] { 1 }));
    }

    [Fact]
    public async Task VerifierAsync_ReponseSucces_RenvoieLaVerification()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.OK, """{"correspond":true,"score":0.92,"seuil":0.5,"modele":"m1","yaw":0.01,"pitch":0.6}""");
        var service = NouveauService(http);

        var resultat = await service.VerifierAsync(new byte[] { 1 }, new List<float[]> { new float[] { 1, 0, 0 } });

        Assert.True(resultat.Correspond);
        Assert.Equal(0.92, resultat.Score);
    }

    [Fact]
    public async Task VerifierAsync_Erreur413_LeveFaceIdException()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.RequestEntityTooLarge, """{"code":"trop_grand","message":"Image trop grande."}""");
        var service = NouveauService(http);

        var ex = await Assert.ThrowsAsync<FaceIdException>(() => service.VerifierAsync(new byte[] { 1 }, new List<float[]>()));

        Assert.Equal("trop_grand", ex.Code);
    }

    [Fact]
    public async Task VerifierAsync_Erreur401_LeveFaceIdIndisponibleExceptionSansRelayerLeMessage()
    {
        var http = new HttpFactice();
        http.Enfile(HttpStatusCode.Unauthorized, "");
        var service = NouveauService(http);

        await Assert.ThrowsAsync<FaceIdIndisponibleException>(() => service.VerifierAsync(new byte[] { 1 }, new List<float[]>()));
    }
}
