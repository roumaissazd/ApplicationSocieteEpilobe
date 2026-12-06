using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class AssistantControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    // ExecuteDeleteAsync (voir EffacerConversation) n'est pas traduisible par le fournisseur InMemory :
    // Sqlite en mémoire donne une vraie traduction SQL (même pattern que VisagesControllerTests).
    private sealed class ContexteTest : IAsyncDisposable
    {
        public AppDbContext Contexte { get; }
        private readonly SqliteConnection _connexion;

        private ContexteTest(AppDbContext contexte, SqliteConnection connexion)
        {
            Contexte = contexte;
            _connexion = connexion;
        }

        public static ContexteTest Creer()
        {
            var connexion = new SqliteConnection("DataSource=:memory:");
            connexion.Open();
            var contexte = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(connexion).Options);
            contexte.Database.EnsureCreated();
            return new ContexteTest(contexte, connexion);
        }

        public async ValueTask DisposeAsync()
        {
            await Contexte.DisposeAsync();
            await _connexion.DisposeAsync();
        }
    }

    private sealed class AssistantIaFactice : IAssistantIaService
    {
        public string Reponse { get; set; } = "Réponse IA";
        public IReadOnlyList<(string Role, string Contenu)>? DernierHistorique { get; private set; }
        public string? DernierMessage { get; private set; }
        public Exception? ExceptionALever { get; set; }

        public Task<string> DiscuterAsync(string messageUtilisateur, IReadOnlyList<(string Role, string Contenu)> historique)
        {
            DernierMessage = messageUtilisateur;
            DernierHistorique = historique;
            if (ExceptionALever != null) throw ExceptionALever;
            return Task.FromResult(Reponse);
        }
    }

    private static AssistantController NouveauControleur(AppDbContext contexte, AssistantIaFactice? assistant = null, int idUtilisateur = 1)
    {
        var controleur = new AssistantController(contexte, assistant ?? new AssistantIaFactice(), NullLogger<AssistantController>.Instance);
        controleur.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, idUtilisateur.ToString()) })),
            },
        };
        return controleur;
    }

    [Fact]
    public async Task GetConversation_RenvoieLesMessagesDeLUtilisateurTriesParDate()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 1, role = "assistant", contenu = "B", date_creation = maintenant.AddMinutes(1) });
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 1, role = "user", contenu = "A", date_creation = maintenant });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.GetConversation();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var messages = Assert.IsAssignableFrom<IEnumerable<MessageAssistantDto>>(ok.Value).ToList();
        Assert.Equal(new[] { "A", "B" }, messages.Select(m => m.Contenu));
    }

    [Fact]
    public async Task GetConversation_NeVoitPasLesMessagesDUnAutreUtilisateur()
    {
        await using var contexte = NouveauContexte();
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 2, role = "user", contenu = "Autre", date_creation = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.GetConversation();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        Assert.Empty(Assert.IsAssignableFrom<IEnumerable<MessageAssistantDto>>(ok.Value));
    }

    [Fact]
    public async Task Discuter_MessageVide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Discuter(new DiscuterRequest("   "));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Discuter_MessageTropLong_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Discuter(new DiscuterRequest(new string('a', 2001)));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Discuter_Valide_EnregistreLesDeuxMessagesEtRenvoieLaReponse()
    {
        await using var contexte = NouveauContexte();
        var assistant = new AssistantIaFactice { Reponse = "Voici la réponse" };
        var controleur = NouveauControleur(contexte, assistant, idUtilisateur: 1);

        var resultat = await controleur.Discuter(new DiscuterRequest("  Bonjour  "));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<DiscuterReponseDto>(ok.Value);
        Assert.Equal("Bonjour", dto.MessageUtilisateur.Contenu);
        Assert.Equal("Voici la réponse", dto.MessageAssistant.Contenu);
        Assert.Equal(2, await contexte.MessagesAssistant.CountAsync());
    }

    [Fact]
    public async Task Discuter_PasseLHistoriqueExistantAuService()
    {
        await using var contexte = NouveauContexte();
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 1, role = "user", contenu = "Premier message", date_creation = DateTime.UtcNow.AddMinutes(-5) });
        await contexte.SaveChangesAsync();
        var assistant = new AssistantIaFactice();
        var controleur = NouveauControleur(contexte, assistant, idUtilisateur: 1);

        await controleur.Discuter(new DiscuterRequest("Deuxième message"));

        Assert.NotNull(assistant.DernierHistorique);
        Assert.Single(assistant.DernierHistorique!);
        Assert.Equal("Premier message", assistant.DernierHistorique![0].Contenu);
        Assert.Equal("Deuxième message", assistant.DernierMessage);
    }

    [Fact]
    public async Task Discuter_ServiceIndisponible_Renvoie503EtGardeLeMessageUtilisateurEnregistreSansReponse()
    {
        await using var contexte = NouveauContexte();
        var assistant = new AssistantIaFactice { ExceptionALever = new AssistantIndisponibleException("indisponible") };
        var controleur = NouveauControleur(contexte, assistant, idUtilisateur: 1);

        var resultat = await controleur.Discuter(new DiscuterRequest("Bonjour"));

        var objet = Assert.IsType<ObjectResult>(resultat.Result);
        Assert.Equal(503, objet.StatusCode);
        var messages = await contexte.MessagesAssistant.ToListAsync();
        Assert.Single(messages);
        Assert.Equal("user", messages[0].role);
    }

    [Fact]
    public async Task EffacerConversation_SupprimeSeulementLesMessagesDeLUtilisateurCourant()
    {
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 1, role = "user", contenu = "A", date_creation = DateTime.UtcNow });
        contexte.MessagesAssistant.Add(new MessageAssistant { id_utilisateur = 2, role = "user", contenu = "B", date_creation = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.EffacerConversation();

        Assert.IsType<NoContentResult>(resultat);
        var restants = await contexte.MessagesAssistant.ToListAsync();
        Assert.Single(restants);
        Assert.Equal(2, restants[0].id_utilisateur);
    }
}
