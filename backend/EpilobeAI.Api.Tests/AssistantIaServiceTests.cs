using System.Net;
using System.Net.Http.Json;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class AssistantIaServiceTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    // Simule l'ai-service (voir ai-service/app/assistant_engine.py) : renvoie en file les réponses
    // JSON demandées, ou l'exception/le code HTTP demandé, pour piloter DiscuterAsync sans réseau.
    private class HttpFactice : HttpMessageHandler
    {
        private readonly Queue<Func<HttpResponseMessage>> _reponses = new();
        private string? _derniereRequete;

        public void Enfile(string jsonReponse) =>
            _reponses.Enqueue(() => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(jsonReponse, System.Text.Encoding.UTF8, "application/json"),
            });

        public void EnfileErreur(HttpStatusCode code) => _reponses.Enqueue(() => new HttpResponseMessage(code));

        public void EnfileExceptionReseau() => _reponses.Enqueue(() => throw new HttpRequestException("injoignable"));

        // Contenu (déjà déséchappé) du dernier message "tool" envoyé à l'ai-service — c'est le JSON
        // renvoyé par ExecuterOutilAsync, sert à vérifier ce que l'outil a réellement trouvé.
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

    private static AssistantIaService NouveauService(AppDbContext contexte, HttpFactice? http = null) =>
        new(contexte, new HttpClient(http ?? new HttpFactice()) { BaseAddress = new Uri("http://ai-service.test") },
            NullLogger<AssistantIaService>.Instance);

    [Fact]
    public async Task Discuter_ReponseDirecte_RenvoieLeTexte()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.Enfile("""{"type":"reponse","texte":"Bonjour, comment puis-je aider ?"}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("Bonjour", Array.Empty<(string, string)>());

        Assert.Equal("Bonjour, comment puis-je aider ?", reponse);
    }

    [Fact]
    public async Task Discuter_ReponseVide_RenvoieMessageParDefaut()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.Enfile("""{"type":"reponse","texte":null}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("Bonjour", Array.Empty<(string, string)>());

        Assert.Equal("Je n'ai pas de réponse à donner.", reponse);
    }

    [Fact]
    public async Task Discuter_TypeInconnu_RenvoieMessageIncomprehension()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.Enfile("""{"type":"autre_chose"}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("???", Array.Empty<(string, string)>());

        Assert.Equal("Désolé, je n'ai pas compris la demande.", reponse);
    }

    [Fact]
    public async Task Discuter_AppelOutilObtenirContact_ExecuteLOutilPuisRepond()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Dupont SARL", email = "contact@dupont.fr", tel_fixe = "0100000000" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Dupont"}}""");
        http.Enfile("""{"type":"reponse","texte":"Voici le contact."}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("Qui est Dupont ?", Array.Empty<(string, string)>());

        Assert.Equal("Voici le contact.", reponse);
    }

    [Fact]
    public async Task Discuter_TropIterations_RenvoieMessageEchec()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        for (var i = 0; i < 4; i++)
        {
            http.Enfile("""{"type":"appel_outil","nomOutil":"outil_inconnu","idAppel":"1","arguments":{}}""");
        }
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("Boucle", Array.Empty<(string, string)>());

        Assert.Equal("Désolé, je n'ai pas réussi à répondre à cette question (trop d'étapes nécessaires).", reponse);
    }

    [Fact]
    public async Task Discuter_AiServiceInjoignable_LeveAssistantIndisponible()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.EnfileExceptionReseau();
        var service = NouveauService(contexte, http);

        await Assert.ThrowsAsync<AssistantIndisponibleException>(
            () => service.DiscuterAsync("Bonjour", Array.Empty<(string, string)>()));
    }

    [Fact]
    public async Task Discuter_AiServiceRepondErreur_LeveAssistantIndisponible()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.EnfileErreur(HttpStatusCode.InternalServerError);
        var service = NouveauService(contexte, http);

        await Assert.ThrowsAsync<AssistantIndisponibleException>(
            () => service.DiscuterAsync("Bonjour", Array.Empty<(string, string)>()));
    }

    // --- ObtenirContactAsync (via l'exécution d'outil) exercé indirectement à travers DiscuterAsync
    // pour les 3 sources (contact, client, chauffeur) et le cas "introuvable + suggestions". ---

    [Fact]
    public async Task ObtenirContact_TrouveParContact_RenvoieLesCoordonnees()
    {
        await using var contexte = NouveauContexte();
        contexte.Contacts.Add(new Contact { source_id = 1, nom_client = "ACME", nom = "Zidane", prenom = "Karim", email = "karim@acme.fr" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Zidane"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées de Zidane ?", Array.Empty<(string, string)>());

        // Le deuxième message envoyé à l'IA contient le résultat JSON de l'outil (role "tool").
        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("karim@acme.fr", requeteEnvoyee);
    }

    [Fact]
    public async Task ObtenirContact_NomVide_RenvoieErreurSansRequeteBase()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("?", Array.Empty<(string, string)>());

        Assert.Equal("ok", reponse);
    }

    [Fact]
    public async Task ObtenirContact_TrouveParClient_RenvoieLesCoordonnees()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Martin SARL", email = "contact@martin.fr", tel_fixe = "0200000000" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Martin"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées de Martin ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("contact@martin.fr", requeteEnvoyee);
        Assert.Contains("\"type\":\"client\"", requeteEnvoyee);
    }

    [Fact]
    public async Task ObtenirContact_TrouveParChauffeur_RenvoieLesCoordonneesEtLAdresse()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier
        {
            nom = "Zidane", prenom = "Karim", email = "karim@chauffeur.fr", telephone_mobile = "0600000000",
            adresse = "1 rue Test", code_postal = "75001", ville = "Paris",
        });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Zidane"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées de Zidane ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"type\":\"chauffeur\"", requeteEnvoyee);
        Assert.Contains("1 rue Test, 75001, Paris", requeteEnvoyee);
    }

    [Fact]
    public async Task ObtenirContact_AucuneCorrespondance_ProposeDesSuggestions()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Dupont", email = "x@x.fr" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"obtenir_contact","idAppel":"1","arguments":{"nom":"Dupnt"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Coordonnées de Dupnt ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"trouve\":false", requeteEnvoyee);
        Assert.Contains("Dupont", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_OperationCompter_CompteMissionsEtReservations()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "Dupont", date_mission = new DateOnly(2026, 1, 1) });
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "Dupont", date_course = new DateOnly(2026, 12, 10), statut = "Importee", date_import = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_client":"Dupont","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses pour Dupont ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"total\":2", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_AucunResultat_ProposeDesSuggestions()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "Dupont", date_mission = new DateOnly(2026, 1, 1) });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_client":"Dupnt","operation":"compter"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Combien de courses pour Dupnt ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("Dupont", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_OperationListerAvecLimite_RenvoieLesPlusRecentes()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "Dupont", date_course = new DateOnly(2026, 12, 1), statut = "Importee", date_import = DateTime.UtcNow });
        contexte.Reservations.Add(new Reservation { dossier = "d2", nom_client = "Dupont", date_course = new DateOnly(2026, 12, 20), statut = "Importee", date_import = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"nom_client":"Dupont","operation":"lister","limite":1}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Dernière course de Dupont ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("\"nombre\":1", requeteEnvoyee);
        Assert.Contains("d2", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_ChauffeurPlusFrequent_FusionneMissionsEtReservations()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission { source_id = "m1", statut = "Mission terminée", nom_client = "A", date_mission = new DateOnly(2026, 1, 1), nom_chauffeur = "Zidane", prenom_chauffeur = "Karim" });
        contexte.Missions.Add(new Mission { source_id = "m2", statut = "Mission terminée", nom_client = "B", date_mission = new DateOnly(2026, 1, 2), nom_chauffeur = "Zidane", prenom_chauffeur = "Karim" });
        contexte.Reservations.Add(new Reservation { dossier = "d1", nom_client = "C", date_course = new DateOnly(2026, 12, 1), statut = "Validee", date_import = DateTime.UtcNow, chauffeur_final = "Karim Zidane" });
        await contexte.SaveChangesAsync();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"interroger_courses","idAppel":"1","arguments":{"operation":"chauffeur_plus_frequent"}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        await service.DiscuterAsync("Qui conduit le plus ?", Array.Empty<(string, string)>());

        var requeteEnvoyee = await http.DerniereRequeteAsync();
        Assert.Contains("Karim Zidane", requeteEnvoyee);
    }

    [Fact]
    public async Task InterrogerCourses_OutilInconnu_RenvoieErreurJson()
    {
        await using var contexte = NouveauContexte();
        var http = new HttpFactice();
        http.Enfile("""{"type":"appel_outil","nomOutil":"outil_mystere","idAppel":"1","arguments":{}}""");
        http.Enfile("""{"type":"reponse","texte":"ok"}""");
        var service = NouveauService(contexte, http);

        var reponse = await service.DiscuterAsync("?", Array.Empty<(string, string)>());

        Assert.Equal("ok", reponse);
    }
}
