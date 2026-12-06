using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace EpilobeAI.Api.Tests;

public class AuthControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private sealed class JwtFactice : IJwtTokenService
    {
        public string Jeton { get; set; } = "jeton-test";
        public Utilisateur? DernierUtilisateur { get; private set; }

        public string GenerateToken(Utilisateur utilisateur)
        {
            DernierUtilisateur = utilisateur;
            return Jeton;
        }
    }

    private sealed class CookieFactice : IAuthCookieService
    {
        public string? DernierTokenDefini { get; private set; }
        public bool Efface { get; private set; }

        public void Definir(HttpResponse response, string token) => DernierTokenDefini = token;
        public void Effacer(HttpResponse response) => Efface = true;
    }

    private sealed class EmailFactice : IEmailService
    {
        public List<(string Destinataire, string Sujet, string Corps)> Envoyes { get; } = new();

        public Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml)
        {
            Envoyes.Add((destinataire, sujet, corpsHtml));
            return Task.CompletedTask;
        }
    }

    private static AuthController NouveauControleur(
        AppDbContext contexte, JwtFactice? jwt = null, CookieFactice? cookie = null, EmailFactice? email = null,
        string? nom = null, string? emailClaim = null, string? role = null)
    {
        var controleur = new AuthController(
            contexte, jwt ?? new JwtFactice(), cookie ?? new CookieFactice(), email ?? new EmailFactice(),
            new ConfigurationBuilder().Build());
        var httpContext = new DefaultHttpContext();
        var claims = new List<Claim>();
        if (nom != null) claims.Add(new Claim(ClaimTypes.Name, nom));
        if (emailClaim != null) claims.Add(new Claim(ClaimTypes.Email, emailClaim));
        if (role != null) claims.Add(new Claim(ClaimTypes.Role, role));
        httpContext.User = new ClaimsPrincipal(new ClaimsIdentity(claims, claims.Count > 0 ? "TestAuth" : null));
        controleur.ControllerContext = new ControllerContext { HttpContext = httpContext };
        return controleur;
    }

    private const string MotDePasseValide = "Abcdef1*";

    [Fact]
    public void Me_RenvoieLesClaimsDeLUtilisateurConnecte()
    {
        using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, nom: "Karim", emailClaim: "karim@test.fr", role: "Admin");

        var resultat = controleur.Me();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<AuthResponse>(ok.Value);
        Assert.Equal("Karim", dto.Nom);
        Assert.Equal("karim@test.fr", dto.Email);
        Assert.Equal("Admin", dto.Role);
    }

    [Fact]
    public void Logout_EffaceLeCookieEtRenvoieNoContent()
    {
        using var contexte = NouveauContexte();
        var cookie = new CookieFactice();
        var controleur = NouveauControleur(contexte, cookie: cookie);

        var resultat = controleur.Logout();

        Assert.IsType<NoContentResult>(resultat);
        Assert.True(cookie.Efface);
    }

    [Theory]
    [InlineData("", "a@test.fr", MotDePasseValide)]
    [InlineData("Karim", "", MotDePasseValide)]
    [InlineData("Karim", "a@test.fr", "")]
    public async Task Register_ChampManquant_RenvoieBadRequest(string nom, string email, string motDePasse)
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Register(new RegisterRequest(nom, email, motDePasse));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Register_MotDePasseNeRespectePasLaPolitique_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Register(new RegisterRequest("Karim", "a@test.fr", "faible"));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Register_EmailDejaUtilise_RenvoieConflict()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Existant", email = "a@test.fr", mot_de_passe_hash = "x" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Register(new RegisterRequest("Karim", "A@Test.fr", MotDePasseValide));

        Assert.IsType<ConflictObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Register_PremierUtilisateurDuSysteme_DevientAdmin()
    {
        await using var contexte = NouveauContexte();
        var jwt = new JwtFactice();
        var cookie = new CookieFactice();
        var controleur = NouveauControleur(contexte, jwt: jwt, cookie: cookie);

        var resultat = await controleur.Register(new RegisterRequest("Karim", "a@test.fr", MotDePasseValide));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<AuthResponse>(ok.Value);
        Assert.Equal("Admin", dto.Role);
        Assert.Equal(jwt.Jeton, cookie.DernierTokenDefini);
    }

    [Fact]
    public async Task Register_UtilisateurSuivant_DevientEnAttente()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Premier", email = "premier@test.fr", mot_de_passe_hash = "x", role = "Admin" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Register(new RegisterRequest("Karim", "karim@test.fr", MotDePasseValide));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<AuthResponse>(ok.Value);
        Assert.Equal("EnAttente", dto.Role);
    }

    [Fact]
    public async Task Register_StockeLeMotDePasseHacheJamaisEnClair()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        await controleur.Register(new RegisterRequest("Karim", "karim@test.fr", MotDePasseValide));

        var utilisateur = await contexte.Utilisateurs.SingleAsync();
        Assert.NotEqual(MotDePasseValide, utilisateur.mot_de_passe_hash);
        Assert.True(BCrypt.Net.BCrypt.Verify(MotDePasseValide, utilisateur.mot_de_passe_hash));
    }

    [Fact]
    public async Task Login_EmailInconnu_RenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Login(new LoginRequest("inconnu@test.fr", MotDePasseValide));

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Login_MotDePasseIncorrect_RenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(MotDePasseValide) });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Login(new LoginRequest("karim@test.fr", "MauvaisMotDePasse1*"));

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Login_Valide_RenvoieAuthResponseEtDefinitLeCookie()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(MotDePasseValide), role = "Planificateur" });
        await contexte.SaveChangesAsync();
        var jwt = new JwtFactice();
        var cookie = new CookieFactice();
        var controleur = NouveauControleur(contexte, jwt: jwt, cookie: cookie);

        var resultat = await controleur.Login(new LoginRequest("KARIM@test.fr", MotDePasseValide));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<AuthResponse>(ok.Value);
        Assert.Equal("Planificateur", dto.Role);
        Assert.Equal(jwt.Jeton, cookie.DernierTokenDefini);
    }

    [Fact]
    public async Task MotDePasseOublie_EmailInconnu_RenvoieMessageGeneriqueSansEnvoyerEmail()
    {
        await using var contexte = NouveauContexte();
        var email = new EmailFactice();
        var controleur = NouveauControleur(contexte, email: email);

        var resultat = await controleur.MotDePasseOublie(new MotDePasseOublieRequest("inconnu@test.fr"));

        Assert.IsType<OkObjectResult>(resultat);
        Assert.Empty(email.Envoyes);
    }

    [Fact]
    public async Task MotDePasseOublie_EmailConnu_GenereUnTokenEtEnvoieUnEmail()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = "x" });
        await contexte.SaveChangesAsync();
        var email = new EmailFactice();
        var controleur = NouveauControleur(contexte, email: email);

        var resultat = await controleur.MotDePasseOublie(new MotDePasseOublieRequest("karim@test.fr"));

        Assert.IsType<OkObjectResult>(resultat);
        var utilisateur = await contexte.Utilisateurs.SingleAsync();
        Assert.NotNull(utilisateur.reset_token);
        Assert.NotNull(utilisateur.reset_token_expiration);
        Assert.Single(email.Envoyes);
        Assert.Equal("karim@test.fr", email.Envoyes[0].Destinataire);
    }

    [Fact]
    public async Task ReinitialiserMotDePasse_TokenVide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ReinitialiserMotDePasse(new ReinitialiserMotDePasseRequest("", MotDePasseValide));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ReinitialiserMotDePasse_TokenInconnu_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ReinitialiserMotDePasse(new ReinitialiserMotDePasseRequest("abc", MotDePasseValide));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ReinitialiserMotDePasse_TokenExpire_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = "x", reset_token = "abc", reset_token_expiration = DateTime.UtcNow.AddHours(-1) });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ReinitialiserMotDePasse(new ReinitialiserMotDePasseRequest("abc", MotDePasseValide));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ReinitialiserMotDePasse_NouveauMotDePasseInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = "x", reset_token = "abc", reset_token_expiration = DateTime.UtcNow.AddHours(1) });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ReinitialiserMotDePasse(new ReinitialiserMotDePasseRequest("abc", "faible"));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ReinitialiserMotDePasse_Valide_MetAJourLeHashEtInvalideLeToken()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = "ancien", reset_token = "abc", reset_token_expiration = DateTime.UtcNow.AddHours(1) });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ReinitialiserMotDePasse(new ReinitialiserMotDePasseRequest("abc", MotDePasseValide));

        Assert.IsType<OkObjectResult>(resultat);
        var utilisateur = await contexte.Utilisateurs.SingleAsync();
        Assert.Null(utilisateur.reset_token);
        Assert.Null(utilisateur.reset_token_expiration);
        Assert.True(BCrypt.Net.BCrypt.Verify(MotDePasseValide, utilisateur.mot_de_passe_hash));
    }
}
