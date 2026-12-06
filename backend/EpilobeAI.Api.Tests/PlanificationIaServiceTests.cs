using System.Net;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class PlanificationIaServiceTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    // Simule le service IA de séquencement (voir ai-service/app/sequencement_engine.py).
    private class HttpFactice : HttpMessageHandler
    {
        private readonly Queue<Func<HttpResponseMessage>> _reponses = new();

        public void Enfile(string jsonReponse) =>
            _reponses.Enqueue(() => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(jsonReponse, System.Text.Encoding.UTF8, "application/json"),
            });

        public void EnfileErreur(HttpStatusCode code) => _reponses.Enqueue(() => new HttpResponseMessage(code));

        public void EnfileExceptionReseau() => _reponses.Enqueue(() => throw new HttpRequestException("injoignable"));

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token) =>
            Task.FromResult(_reponses.Dequeue()());
    }

    private static PlanificationIaService NouveauService(AppDbContext contexte, HttpFactice? http = null) =>
        new(contexte, new HttpClient(http ?? new HttpFactice()) { BaseAddress = new Uri("http://ai-service.test") },
            NullLogger<PlanificationIaService>.Instance);

    private static Reservation NouvelleReservation(string client, string statut, DateTime dateImport, string? priseEnCharge = null, string? destination = null) => new()
    {
        dossier = Guid.NewGuid().ToString(),
        nom_client = client,
        passagers = client,
        date_course = new DateOnly(2026, 12, 10),
        heure_debut = new TimeOnly(9, 0),
        prise_en_charge = priseEnCharge,
        destination = destination,
        statut = statut,
        date_import = dateImport,
    };

    [Fact]
    public async Task AffecterAsync_AucuneReservationImportee_RenvoieResultatVideSansAppelHttp()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(0, resultat.Nombre);
        Assert.Equal(0, resultat.GainPourcentage);
    }

    [Fact]
    public async Task AffecterAsync_ReservationImportee_AppliqueLAffectationRenvoyeeParIa()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        var reservation = NouvelleReservation("Dupont", "Importee", maintenant, "12 rue de Paris", "5 rue de Lyon");
        contexte.Reservations.Add(reservation);
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "12 rue de Paris", latitude = 48.8, longitude = 2.3, trouve = true });
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "5 rue de Lyon", latitude = 45.7, longitude = 4.8, trouve = true });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile($$"""
            {"affectations":[{"idReservation":{{reservation.id_reservation}},"statut":"Proposee","idDossierPropose":7,"chauffeurPropose":"Karim Zidane","nombreCoursesHistorique":3,"favorisHistorique":"Karim Zidane","raisonIa":"Favori du client","distanceKmPrecedente":2.5}],
             "kmTotalOptimise":10.0,"kmTotalNaif":20.0,"gainPourcentage":50.0}
            """);
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(1, resultat.Nombre);
        Assert.Equal(50.0, resultat.GainPourcentage);
        var miseAJour = await contexte.Reservations.SingleAsync();
        Assert.Equal("Proposee", miseAJour.statut);
        Assert.Equal("Karim Zidane", miseAJour.chauffeur_propose);
        Assert.Equal("Karim Zidane", miseAJour.chauffeur_final);
        Assert.Equal(7, miseAJour.id_dossier_final);
    }

    [Fact]
    public async Task AffecterAsync_SeulementLeDernierLot_IgnoreLesAnciensImportee()
    {
        await using var contexte = NouveauContexte();
        var ancien = NouvelleReservation("Ancien", "Importee", DateTime.UtcNow.AddDays(-1));
        var recent = NouvelleReservation("Recent", "Importee", DateTime.UtcNow);
        contexte.Reservations.AddRange(ancien, recent);
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        await service.AffecterAsync();

        var ancienApres = await contexte.Reservations.SingleAsync(r => r.nom_client == "Ancien");
        Assert.Equal("Importee", ancienApres.statut);
    }

    [Fact]
    public async Task AffecterAsync_IdReservationInconnuDansLaReponse_EstIgnoreSansErreur()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", maintenant));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[{"idReservation":99999,"statut":"Proposee","raisonIa":"x"}],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(1, resultat.Nombre);
        var inchangee = await contexte.Reservations.SingleAsync();
        Assert.Equal("Importee", inchangee.statut);
    }

    [Fact]
    public async Task AffecterAsync_UtiliseLeCacheDeGeocodageExistant_SansAppelerDeGeocodage()
    {
        await using var contexte = NouveauContexte();
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "12 rue de Paris", latitude = 48.8, longitude = 2.3, trouve = true });
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow, "12 rue de Paris"));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(0, resultat.Nombre);
    }

    [Fact]
    public async Task AffecterAsync_ServiceIaInjoignable_LevePlanificationIaIndisponible()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.EnfileExceptionReseau();
        var service = NouveauService(contexte, http);

        await Assert.ThrowsAsync<PlanificationIaIndisponibleException>(() => service.AffecterAsync());
    }

    [Fact]
    public async Task AffecterAsync_ServiceIaRepondErreur_LevePlanificationIaIndisponible()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.EnfileErreur(HttpStatusCode.ServiceUnavailable);
        var service = NouveauService(contexte, http);

        await Assert.ThrowsAsync<PlanificationIaIndisponibleException>(() => service.AffecterAsync());
    }

    [Fact]
    public async Task AffecterAsync_DossierAvecAdresseEnCache_ConstruitLeCandidatSansGeocoderDeNouveau()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { nom = "Zidane", prenom = "Karim", adresse = "1 avenue Test", code_postal = "75001", ville = "Paris" });
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "1 avenue Test, 75001, Paris", latitude = 48.8, longitude = 2.3, trouve = true });
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "12 rue de Paris", latitude = 48.9, longitude = 2.4, trouve = true });
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow, "12 rue de Paris"));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(0, resultat.Nombre);
    }

    [Fact]
    public async Task AffecterAsync_DossierSansAdresse_EstIgnorePourLeGeocodage()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { nom = "Zidane", prenom = "Karim" });
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(0, resultat.Nombre);
    }

    [Fact]
    public async Task AffecterAsync_AdresseEnCacheNonTrouvee_NeRetenteJamaisLeGeocodage()
    {
        await using var contexte = NouveauContexte();
        contexte.GeocodeCaches.Add(new GeocodeCache { adresse_normalisee = "Adresse inconnue", trouve = false });
        contexte.Reservations.Add(NouvelleReservation("Dupont", "Importee", DateTime.UtcNow, "Adresse inconnue"));
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"affectations":[],"kmTotalOptimise":0,"kmTotalNaif":0,"gainPourcentage":0}""");
        var service = NouveauService(contexte, http);

        var resultat = await service.AffecterAsync();

        Assert.Equal(0, resultat.Nombre);
    }
}
