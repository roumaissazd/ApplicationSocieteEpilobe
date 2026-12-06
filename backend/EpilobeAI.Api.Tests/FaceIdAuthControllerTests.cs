using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class FaceIdAuthControllerTests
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
        public string GenerateToken(Utilisateur utilisateur) => Jeton;
    }

    private sealed class CookieFactice : IAuthCookieService
    {
        public string? DernierTokenDefini { get; private set; }
        public void Definir(HttpResponse response, string token) => DernierTokenDefini = token;
        public void Effacer(HttpResponse response) { }
    }

    private sealed class ProtectionFactice : IEmpreinteProtection
    {
        public byte[] Proteger(float[] empreinte, int idUtilisateur)
        {
            var octets = new byte[empreinte.Length * sizeof(float)];
            Buffer.BlockCopy(empreinte, 0, octets, 0, octets.Length);
            return octets;
        }

        public float[] Reveler(byte[] protege, int idUtilisateur)
        {
            var empreinte = new float[protege.Length / sizeof(float)];
            Buffer.BlockCopy(protege, 0, empreinte, 0, protege.Length);
            return empreinte;
        }
    }

    private sealed class FaceIdFactice : IFaceIdService
    {
        public bool CalculerAppele { get; private set; }
        public bool VerifierAppele { get; private set; }
        private Func<EmpreinteCalculee> _calculer = () => new EmpreinteCalculee(new float[] { 1 }, "m", 0.9, 100, 0, 0);
        private Func<VerificationVisage> _verifier = () => new VerificationVisage(true, 0.9, 0.5, "m", 0, 0);

        public void DefinirCalculer(Func<EmpreinteCalculee> f) => _calculer = f;
        public void DefinirVerifier(Func<VerificationVisage> f) => _verifier = f;

        public Task<EmpreinteCalculee> CalculerEmpreinteAsync(byte[] image, CancellationToken ct = default)
        {
            CalculerAppele = true;
            return Task.FromResult(_calculer());
        }

        public Task<VerificationVisage> VerifierAsync(byte[] image, IReadOnlyList<float[]> references, CancellationToken ct = default)
        {
            VerifierAppele = true;
            return Task.FromResult(_verifier());
        }
    }

    private static readonly byte[] OctetsJpegValides = { 0xFF, 0xD8, 0xFF, 0, 0, 0, 0, 0 };

    private static IFormFile CreerPhoto(byte[]? octets = null, long? longueurDeclaree = null)
    {
        octets ??= OctetsJpegValides;
        var flux = new MemoryStream(octets);
        return new FormFile(flux, 0, longueurDeclaree ?? octets.Length, "image", "visage.jpg");
    }

    private static FaceIdAuthController NouveauControleur(
        AppDbContext contexte, JwtFactice? jwt = null, CookieFactice? cookie = null,
        FaceIdFactice? faceId = null, ProtectionFactice? protection = null) =>
        new(contexte, jwt ?? new JwtFactice(), cookie ?? new CookieFactice(), faceId ?? new FaceIdFactice(),
            protection ?? new ProtectionFactice(), new ConfigurationBuilder().Build(), NullLogger<FaceIdAuthController>.Instance);

    private static List<VisageUtilisateur> TroisPhotosAvecEmpreinte(int idUtilisateur, ProtectionFactice protection) =>
        Enumerable.Range(0, 3).Select(i => new VisageUtilisateur
        {
            id_utilisateur = idUtilisateur, fichier = $"f{i}.jpg",
            empreinte = protection.Proteger(new float[] { 1, 0, 0 }, idUtilisateur),
            date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow,
        }).ToList();

    [Fact]
    public async Task LoginVisage_EmailManquant_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.LoginVisage(null, CreerPhoto());

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_PhotoManquante_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.LoginVisage("karim@test.fr", null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_PhotoTropGrande_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.LoginVisage("karim@test.fr", CreerPhoto(longueurDeclaree: 4 * 1024 * 1024));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_FormatImageInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.LoginVisage("karim@test.fr", CreerPhoto(new byte[] { 1, 2, 3 }));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_CompteInconnu_AnalyseQuandMemeLaPhotoEtRenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.LoginVisage("inconnu@test.fr", CreerPhoto());

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
        Assert.True(faceId.CalculerAppele);
        Assert.False(faceId.VerifierAppele);
    }

    [Fact]
    public async Task LoginVisage_CompteEnAttente_TraiteCommeInconnu_RenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        var protection = new ProtectionFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", role = "EnAttente" });
        contexte.VisagesUtilisateurs.AddRange(TroisPhotosAvecEmpreinte(1, protection));
        await contexte.SaveChangesAsync();
        var faceId = new FaceIdFactice();
        var controleur = NouveauControleur(contexte, faceId: faceId, protection: protection);

        var resultat = await controleur.LoginVisage("karim@test.fr", CreerPhoto());

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
        Assert.True(faceId.CalculerAppele);
        Assert.False(faceId.VerifierAppele);
    }

    [Fact]
    public async Task LoginVisage_PasAssezDePhotosEnregistrees_RenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        var protection = new ProtectionFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", role = "Planificateur" });
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur
        {
            id_utilisateur = 1, fichier = "f.jpg", empreinte = protection.Proteger(new float[] { 1, 0, 0 }, 1),
            date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow,
        });
        await contexte.SaveChangesAsync();
        var faceId = new FaceIdFactice();
        var controleur = NouveauControleur(contexte, faceId: faceId, protection: protection);

        var resultat = await controleur.LoginVisage("karim@test.fr", CreerPhoto());

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
        Assert.False(faceId.VerifierAppele);
    }

    [Fact]
    public async Task LoginVisage_VisageNeCorrespondPas_RenvoieUnauthorized()
    {
        await using var contexte = NouveauContexte();
        var protection = new ProtectionFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", role = "Planificateur" });
        contexte.VisagesUtilisateurs.AddRange(TroisPhotosAvecEmpreinte(1, protection));
        await contexte.SaveChangesAsync();
        var faceId = new FaceIdFactice();
        faceId.DefinirVerifier(() => new VerificationVisage(false, 0.1, 0.5, "m", 0, 0));
        var controleur = NouveauControleur(contexte, faceId: faceId, protection: protection);

        var resultat = await controleur.LoginVisage("karim@test.fr", CreerPhoto());

        Assert.IsType<UnauthorizedObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_VisageCorrespond_RenvoieAuthResponseEtDefinitLeCookie()
    {
        await using var contexte = NouveauContexte();
        var protection = new ProtectionFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Karim", email = "karim@test.fr", role = "Planificateur" });
        contexte.VisagesUtilisateurs.AddRange(TroisPhotosAvecEmpreinte(1, protection));
        await contexte.SaveChangesAsync();
        var jwt = new JwtFactice();
        var cookie = new CookieFactice();
        var faceId = new FaceIdFactice();
        faceId.DefinirVerifier(() => new VerificationVisage(true, 0.95, 0.5, "m", 0, 0));
        var controleur = NouveauControleur(contexte, jwt: jwt, cookie: cookie, faceId: faceId, protection: protection);

        var resultat = await controleur.LoginVisage("KARIM@test.fr", CreerPhoto());

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<AuthResponse>(ok.Value);
        Assert.Equal("Karim", dto.Nom);
        Assert.Equal(jwt.Jeton, cookie.DernierTokenDefini);
    }

    [Fact]
    public async Task LoginVisage_ServiceIaRejetteLaPhoto_RenvoieUnprocessableEntity()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        faceId.DefinirCalculer(() => throw new FaceIdException("aucun_visage", "Aucun visage détecté."));
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.LoginVisage("inconnu@test.fr", CreerPhoto());

        Assert.IsType<UnprocessableEntityObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task LoginVisage_ServiceIaIndisponible_Renvoie503()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        faceId.DefinirCalculer(() => throw new FaceIdIndisponibleException("indisponible"));
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.LoginVisage("inconnu@test.fr", CreerPhoto());

        var objet = Assert.IsType<ObjectResult>(resultat.Result);
        Assert.Equal(503, objet.StatusCode);
    }
}
