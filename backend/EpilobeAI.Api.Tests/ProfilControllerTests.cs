using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

namespace EpilobeAI.Api.Tests;

public class ProfilControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private sealed class EnvironnementFactice : IWebHostEnvironment
    {
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), $"profil-{Guid.NewGuid()}");
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private static ProfilController NouveauControleur(AppDbContext contexte, IWebHostEnvironment? environnement = null, int idUtilisateur = 1)
    {
        var controleur = new ProfilController(contexte, environnement ?? new EnvironnementFactice());
        controleur.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, idUtilisateur.ToString()) })),
            },
        };
        return controleur;
    }

    private static IFormFile CreerPhoto(byte[]? octets = null, long? longueurDeclaree = null, string nom = "photo.jpg")
    {
        octets ??= new byte[] { 1, 2, 3 };
        var flux = new MemoryStream(octets);
        return new FormFile(flux, 0, longueurDeclaree ?? octets.Length, "photo", nom);
    }

    private const string MotDePasseValide = "Abcdef1*";

    [Fact]
    public async Task GetMonProfil_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetMonProfil();

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetMonProfil_Valide_RenvoieLeProfil()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", role = "Admin" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetMonProfil();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<MonProfilDto>(ok.Value);
        Assert.Equal("Karim", dto.Nom);
        Assert.Equal("Admin", dto.Role);
    }

    [Theory]
    [InlineData("", "a@test.fr")]
    [InlineData("Karim", "")]
    public async Task UpdateMonProfil_ChampManquant_RenvoieBadRequest(string nom, string email)
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UpdateMonProfil(new UpdateProfilRequest(nom, email, null, null));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateMonProfil_EmailDejaPrisParAutreCompte_RenvoieConflict()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr" });
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "Autre", email = "autre@test.fr" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.UpdateMonProfil(new UpdateProfilRequest("Karim", "AUTRE@test.fr", null, null));

        Assert.IsType<ConflictObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateMonProfil_MemeEmailQueSoiMeme_EstAutorise()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.UpdateMonProfil(new UpdateProfilRequest("Karim Zidane", "KARIM@test.fr", null, null));

        Assert.IsType<OkObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateMonProfil_Valide_MetAJourLesChamps()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.UpdateMonProfil(new UpdateProfilRequest("  Karim Zidane  ", "Nouveau@Test.fr", "  12 rue X  ", "  0600000000  "));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<MonProfilDto>(ok.Value);
        Assert.Equal("Karim Zidane", dto.Nom);
        Assert.Equal("nouveau@test.fr", dto.Email);
        Assert.Equal("12 rue X", dto.Adresse);
        Assert.Equal("0600000000", dto.Telephone);
    }

    [Fact]
    public async Task UpdateMonProfil_AdresseEtTelephoneVides_DeviennentNull()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", adresse = "Ancienne", telephone = "0600000000" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.UpdateMonProfil(new UpdateProfilRequest("Karim", "karim@test.fr", "   ", ""));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<MonProfilDto>(ok.Value);
        Assert.Null(dto.Adresse);
        Assert.Null(dto.Telephone);
    }

    [Fact]
    public async Task ChangerMotDePasse_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ChangerMotDePasse(new ChangerMotDePasseRequest("x", MotDePasseValide));

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task ChangerMotDePasse_MotDePasseActuelIncorrect_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword("ActuelCorrect1*") });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.ChangerMotDePasse(new ChangerMotDePasseRequest("Mauvais1*", MotDePasseValide));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ChangerMotDePasse_NouveauMotDePasseInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword("ActuelCorrect1*") });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.ChangerMotDePasse(new ChangerMotDePasseRequest("ActuelCorrect1*", "faible"));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ChangerMotDePasse_Valide_MetAJourLeHash()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword("ActuelCorrect1*") });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.ChangerMotDePasse(new ChangerMotDePasseRequest("ActuelCorrect1*", MotDePasseValide));

        Assert.IsType<OkObjectResult>(resultat);
        var utilisateur = await contexte.Utilisateurs.SingleAsync();
        Assert.True(BCrypt.Net.BCrypt.Verify(MotDePasseValide, utilisateur.mot_de_passe_hash));
    }

    [Fact]
    public async Task UploadPhoto_SansPhoto_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UploadPhoto(null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UploadPhoto_PhotoTropGrande_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UploadPhoto(CreerPhoto(longueurDeclaree: 4 * 1024 * 1024));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UploadPhoto_ExtensionNonAutorisee_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UploadPhoto(CreerPhoto(nom: "photo.gif"));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UploadPhoto_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UploadPhoto(CreerPhoto());

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task UploadPhoto_Valide_EcritLeFichierEtMetAJourPhotoUrl()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr" });
        await contexte.SaveChangesAsync();
        var environnement = new EnvironnementFactice();
        var controleur = NouveauControleur(contexte, environnement, idUtilisateur: 1);

        var resultat = await controleur.UploadPhoto(CreerPhoto(nom: "avatar.png"));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<MonProfilDto>(ok.Value);
        Assert.NotNull(dto.PhotoUrl);
        Assert.StartsWith("/uploads/avatars/", dto.PhotoUrl);
        var cheminAttendu = Path.Combine(environnement.ContentRootPath, "wwwroot", "uploads", "avatars", dto.PhotoUrl!.Replace("/uploads/avatars/", ""));
        Assert.True(File.Exists(cheminAttendu));
    }
}
