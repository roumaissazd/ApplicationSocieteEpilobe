using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class ResumeJourneeControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private sealed class ResumeFactice : IResumeJourneeService
    {
        public ResumeJourneeDto? AResoudre;
        public Task<ResumeJourneeDto> GenererAsync(DateOnly date) => Task.FromResult(AResoudre!);
        public string ConstruireEmailHtml(ResumeJourneeDto resume) => "<p>resume</p>";
    }

    private sealed class EmailFactice : IEmailService
    {
        public bool Echoue;
        public string? Destinataire;

        public Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml)
        {
            Destinataire = destinataire;
            if (Echoue) throw new InvalidOperationException("smtp down");
            return Task.CompletedTask;
        }
    }

    private static ResumeJourneeDto ResumeDeBase(DateOnly date) =>
        new(date, "lundi 1 décembre", 5, new List<IndicateurJourneeDto>(), new List<string>(), "Texte résumé", true);

    private static ResumeJourneeController NouveauControleur(
        AppDbContext contexte, ResumeFactice resume, EmailFactice email, int idUtilisateur = 1)
    {
        var controleur = new ResumeJourneeController(contexte, resume, email, NullLogger<ResumeJourneeController>.Instance);
        var claims = new[] { new Claim(ClaimTypes.NameIdentifier, idUtilisateur.ToString()) };
        controleur.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth")) },
        };
        return controleur;
    }

    [Fact]
    public async Task Generer_RenvoieLeResumeDuService()
    {
        await using var contexte = NouveauContexte();
        var resume = new ResumeFactice { AResoudre = ResumeDeBase(new DateOnly(2026, 12, 3)) };
        var controleur = NouveauControleur(contexte, resume, new EmailFactice());

        var reponse = await controleur.Generer(new DateOnly(2026, 12, 3));

        Assert.Equal(resume.AResoudre, reponse.Value);
    }

    [Fact]
    public async Task Envoyer_UtilisateurSansEmail_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Jean", email = "" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, new ResumeFactice(), new EmailFactice());

        var reponse = await controleur.Envoyer(new DateOnly(2026, 12, 3));

        Assert.IsType<BadRequestObjectResult>(reponse.Result);
    }

    [Fact]
    public async Task Envoyer_UtilisateurInconnu_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, new ResumeFactice(), new EmailFactice(), idUtilisateur: 999);

        var reponse = await controleur.Envoyer(new DateOnly(2026, 12, 3));

        Assert.IsType<BadRequestObjectResult>(reponse.Result);
    }

    [Fact]
    public async Task Envoyer_Reussit_RenvoieLeDestinataireEtLeResume()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Jean", email = "jean@test.fr" });
        await contexte.SaveChangesAsync();
        var resume = new ResumeFactice { AResoudre = ResumeDeBase(new DateOnly(2026, 12, 3)) };
        var email = new EmailFactice();
        var controleur = NouveauControleur(contexte, resume, email, idUtilisateur: 1);

        var reponse = await controleur.Envoyer(new DateOnly(2026, 12, 3));

        Assert.IsType<OkObjectResult>(reponse.Result);
        Assert.Equal("jean@test.fr", email.Destinataire);
    }

    [Fact]
    public async Task Envoyer_EchecEnvoiEmail_Renvoie502()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Jean", email = "jean@test.fr" });
        await contexte.SaveChangesAsync();
        var resume = new ResumeFactice { AResoudre = ResumeDeBase(new DateOnly(2026, 12, 3)) };
        var controleur = NouveauControleur(contexte, resume, new EmailFactice { Echoue = true }, idUtilisateur: 1);

        var reponse = await controleur.Envoyer(new DateOnly(2026, 12, 3));

        var statut = Assert.IsType<ObjectResult>(reponse.Result);
        Assert.Equal(502, statut.StatusCode);
    }
}
