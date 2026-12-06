using System.Net;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

// Complète AssistantIaServiceTests : branches de ObtenirContactAsync (client, chauffeur) et de
// InterrogerCoursesAsync (filtres chauffeur/dossier/date/statut, suggestions côté chauffeur) pas
// encore exercées là-bas.
public class AssistantIaServiceAutresTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private class HttpFactice : HttpMessageHandler
    {
        private readonly Queue<Func<HttpResponseMessage>> _reponses = new();
        private string? _derniereRequete;

        public void Enfile(string jsonReponse) =>
            _reponses.Enqueue(() => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(jsonReponse, System.Text.Encoding.UTF8, "application/json"),
            });

        public Task<string> DerniereRequeteAsync()
        {
            using var doc = System.Text.Json.JsonDocument.Parse(_derniereRequete ?? "{\"messages\":[]}");
            var dernierOutil = doc.RootElement.GetProperty("messages").EnumerateArray()
                .Where(m => m.GetProperty("role").GetString() == "tool")
                .Select(m => m.GetProperty("contenu").GetString() ?? "")
                .LastOrDefault() ?? "";
            return Task.FromResult(dernierOutil);
        }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            _derniereRequete = request.Content is null ? "" : await request.Content.ReadAsStringAsync(token);
            return _reponses.Dequeue()();
        }
    }

    private static AssistantIaService NouveauService(AppDbContext contexte, HttpFactice http) =>
        new(contexte, new HttpClient(http) { BaseAddress = new Uri("http://ai-service.test") }, NullLogger<AssistantIaService>.Instance);

    [Fact]
    public async Task ObtenirContact_TrouveParClient_RenvoieLesCoordonnees()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Dupont SARL", email = "contact@dupont.fr", tel_fixe = "0100000000" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Dupont"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées de Dupont ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("contact@dupont.fr", requeteEnvoyee);
        Assert.Contains("\"type\":\"client\"", requeteEnvoyee);
    }

    [Fact]
    public async Task ObtenirContact_TrouveParChauffeur_RenvoieLesCoordonnees()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { source_id = 1, nom = "Zidane", prenom = "Karim", email = "karim@chauffeur.fr", ville = "Paris" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Zidane"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées du chauffeur Zidane ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("karim@chauffeur.fr", requeteEnvoyee);
        Assert.Contains("\"type\":\"chauffeur\"", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_FiltreParNomChauffeur_NeCompteQueSesCourses()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "A", nom_chauffeur = "Zidane", prenom_chauffeur = "Karim", date_mission = new DateOnly(2026, 1, 1) });
        contexte.Missions.Add(new Mission { source_id = "m2", statut = "Mission terminée", nom_client = "B", nom_chauffeur = "Martin", date_mission = new DateOnly(2026, 1, 2) });
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "A", date_course = new DateOnly(2026, 12, 1), chauffeur_final = "Zidane", statut = "Validee", date_import = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_chauffeur":"Zidane","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses pour Zidane ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"total\":2", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_FiltreParDossier_NeRenvoieQueCeDossier()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "A", dossier = "D1", date_mission = new DateOnly(2026, 1, 1) });
        contexte.Missions.Add(new Mission { source_id = "m2", statut = "Mission terminée", nom_client = "B", dossier = "D2", date_mission = new DateOnly(2026, 1, 2) });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"dossier":"D1","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses pour le dossier D1 ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"total\":1", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_FiltreParPlageDeDates_ExclutHorsPlage()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "A", date_mission = new DateOnly(2026, 1, 1) });
        contexte.Missions.Add(new Mission { source_id = "m2", statut = "Mission terminée", nom_client = "A", date_mission = new DateOnly(2026, 6, 1) });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"date_debut":"2026-05-01","date_fin":"2026-07-01","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses en mai-juillet ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"total\":1", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_FiltreParStatut_NeCompteQueCeStatut()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "A", date_course = new DateOnly(2026, 12, 1), statut = "Annulé", date_import = DateTime.UtcNow });
        contexte.Reservations.Add(new Reservation { dossier = "d2", nom_client = "A", date_course = new DateOnly(2026, 12, 2), statut = "Validee", date_import = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"statut":"Annulé","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses annulées ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"total\":1", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_ChauffeurPlusFrequent_AucunResultat_ProposeDesSuggestions()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "A", nom_chauffeur = "Durand", date_mission = new DateOnly(2026, 1, 1) });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_chauffeur":"Durandd","operation":"chauffeur_plus_frequent"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Qui conduit le plus souvent pour Durandd ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("Durand", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_OperationListerSansResultat_ProposeDesSuggestionsChauffeur()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "A", date_course = new DateOnly(2026, 12, 1), chauffeur_final = "Durand", statut = "Validee", date_import = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_chauffeur":"Durandd","operation":"lister"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Courses de Durandd ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"nombre\":0", requeteEnvoyee);
        Assert.Contains("Durand", requeteEnvoyee);
    }
}
