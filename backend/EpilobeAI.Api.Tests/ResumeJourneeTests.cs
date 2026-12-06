using System.Net;
using System.Security.Claims;
using System.Text;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class ResumeJourneeTests
{
    private static readonly DateOnly Jour = new(2026, 12, 3);

    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private class FauxGroq : HttpMessageHandler
    {
        public string? DernierCorps { get; private set; }
        private readonly HttpStatusCode _statut;
        public FauxGroq(HttpStatusCode statut = HttpStatusCode.OK) => _statut = statut;

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage requete, CancellationToken jeton)
        {
            DernierCorps = await requete.Content!.ReadAsStringAsync(jeton);
            return new HttpResponseMessage(_statut)
            {
                Content = new StringContent("{\"texte\":\"Texte rédigé par l'IA.\"}", Encoding.UTF8, "application/json"),
            };
        }
    }

    private class EmailFactice : IEmailService
    {
        public List<(string Destinataire, string Sujet, string Corps)> Envoyes { get; } = new();
        public Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml)
        {
            Envoyes.Add((destinataire, sujet, corpsHtml));
            return Task.CompletedTask;
        }
    }

    private static async Task<AppDbContext> ContexteAvecJournee()
    {
        var contexte = NouveauContexte();
        Mission M(string statut, string client, string? chauffeur, string? vehicule = "B", int heure = 8, decimal prix = 50) => new()
        {
            source_id = Guid.NewGuid().ToString(),
            statut = statut,
            nom_client = client,
            date_mission = Jour,
            passagers = "",
            dossier = "D1",
            prenom_chauffeur = chauffeur,
            nom_chauffeur = chauffeur is null ? null : "MARTIN",
            type_vehicule = vehicule,
            heure_debut = new TimeOnly(heure, 0),
            prix_vente_ttc = prix,
        };
        contexte.Missions.AddRange(
            M("Mission terminée", "IME Lognes", "Paul", heure: 7),
            M("Facture générée", "IME Lognes", "Paul"),
            M("Chauffeur OK", "ESAT Moulin", "Ali", vehicule: "RAMPE", heure: 17),
            M("En attente d'attribution", "ESAT Moulin", null),
            M("Annulé", "SESSAD", "Ali", prix: 999),
            new Mission { source_id = "autre-jour", statut = "Mission terminée", nom_client = "X", passagers = "", dossier = "D2", date_mission = Jour.AddDays(1) });
        await contexte.SaveChangesAsync();
        return contexte;
    }

    private static string Valeur(ResumeJourneeDto r, string libelle) => r.Indicateurs.Single(i => i.Libelle == libelle).Valeur;

    [Fact]
    public async Task Generer_CalculeLesVraisChiffresEtUtiliseLeTexteIa()
    {
        await using var contexte = await ContexteAvecJournee();
        var groq = new FauxGroq();
        var service = new ResumeJourneeService(contexte, new HttpClient(groq) { BaseAddress = new Uri("http://ia") },
            NullLogger<ResumeJourneeService>.Instance);

        var resume = await service.GenererAsync(Jour);

        Assert.Equal(5, resume.TotalCourses);
        Assert.Equal("Jeudi 3 décembre 2026", resume.Jour);
        Assert.Equal("4", Valeur(resume, "Courses maintenues (hors annulées)"));
        Assert.Equal("1 (20 %)", Valeur(resume, "Annulées"));
        Assert.Equal("1", Valeur(resume, "Sans chauffeur (hors annulées)"));
        Assert.Equal("2", Valeur(resume, "Chauffeurs mobilisés"));
        Assert.Equal("1", Valeur(resume, "Courses en véhicule à rampe (fauteuil)"));
        Assert.Equal("07h00", Valeur(resume, "Première prise en charge"));
        Assert.Equal("17h00", Valeur(resume, "Dernière prise en charge"));
        Assert.Equal("Paul MARTIN (2 courses)", Valeur(resume, "Chauffeur le plus sollicité"));
        Assert.Contains("200", Valeur(resume, "Chiffre d'affaires TTC (hors annulées)"));
        Assert.Contains(resume.PointsAttention, p => p.Contains("aucun chauffeur"));
        Assert.True(resume.TexteIa);
        Assert.Equal("Texte rédigé par l'IA.", resume.Texte);
        using var envoye = System.Text.Json.JsonDocument.Parse(groq.DernierCorps!);
        Assert.Equal("Jeudi 3 décembre 2026", envoye.RootElement.GetProperty("jour").GetString());
        Assert.Equal(2, envoye.RootElement.GetProperty("pointsAttention").GetArrayLength());
    }

    [Fact]
    public async Task Generer_IaIndisponible_RenvoieUnResumeAutomatique()
    {
        await using var contexte = await ContexteAvecJournee();
        var service = new ResumeJourneeService(contexte,
            new HttpClient(new FauxGroq(HttpStatusCode.ServiceUnavailable)) { BaseAddress = new Uri("http://ia") },
            NullLogger<ResumeJourneeService>.Instance);

        var resume = await service.GenererAsync(Jour);

        Assert.False(resume.TexteIa);
        Assert.Contains("5 courses", resume.Texte);
    }

    [Fact]
    public async Task Generer_JourSansCourse_NAppellePasIa()
    {
        await using var contexte = NouveauContexte();
        var groq = new FauxGroq();
        var service = new ResumeJourneeService(contexte, new HttpClient(groq) { BaseAddress = new Uri("http://ia") },
            NullLogger<ResumeJourneeService>.Instance);

        var resume = await service.GenererAsync(Jour);

        Assert.Equal(0, resume.TotalCourses);
        Assert.Null(groq.DernierCorps);
        Assert.Contains("Aucune course", resume.Texte);
    }

    [Fact]
    public async Task Envoyer_EnvoieAuCompteConnecteUniquement()
    {
        await using var contexte = await ContexteAvecJournee();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 6, nom = "Plan", email = "planif@epilobe.test", role = "Planificateur" });
        await contexte.SaveChangesAsync();
        var email = new EmailFactice();
        var service = new ResumeJourneeService(contexte, new HttpClient(new FauxGroq()) { BaseAddress = new Uri("http://ia") },
            NullLogger<ResumeJourneeService>.Instance);
        var controleur = new ResumeJourneeController(contexte, service, email, NullLogger<ResumeJourneeController>.Instance)
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, "6") }, "test")),
                },
            },
        };

        var resultat = await controleur.Envoyer(Jour);

        Assert.IsType<OkObjectResult>(resultat.Result);
        var envoi = Assert.Single(email.Envoyes);
        Assert.Equal("planif@epilobe.test", envoi.Destinataire);
        Assert.Equal("Résumé IA — Jeudi 3 décembre 2026", envoi.Sujet);
        Assert.Contains("Texte rédigé par l'IA.", envoi.Corps);
        Assert.Contains("Sans chauffeur (hors annulées)", envoi.Corps);
    }
}
