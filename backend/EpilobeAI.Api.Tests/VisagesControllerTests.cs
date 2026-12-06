using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;

namespace EpilobeAI.Api.Tests;

public class VisagesControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    // ExecuteDeleteAsync (voir SupprimerTout) n'est pas traduisible par le fournisseur InMemory : Sqlite
    // en mémoire donne une vraie traduction SQL (même pattern que ChauffeurDossierImportServiceTests).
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

    private sealed class EnvironnementFactice : IWebHostEnvironment
    {
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), $"visages-{Guid.NewGuid()}");
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private sealed class FaceIdFactice : IFaceIdService
    {
        private readonly Queue<Func<EmpreinteCalculee>> _reponses = new();

        public void Enfile(EmpreinteCalculee r) => _reponses.Enqueue(() => r);
        public void EnfileErreur(string code, string message) => _reponses.Enqueue(() => throw new FaceIdException(code, message));
        public void EnfileIndisponible() => _reponses.Enqueue(() => throw new FaceIdIndisponibleException("indisponible"));

        public Task<EmpreinteCalculee> CalculerEmpreinteAsync(byte[] image, CancellationToken ct = default) =>
            Task.FromResult(_reponses.Dequeue()());

        public Task<VerificationVisage> VerifierAsync(byte[] image, IReadOnlyList<float[]> references, CancellationToken ct = default) =>
            throw new NotSupportedException();
    }

    // Passthrough déterministe (pas de vrai chiffrement) : suffit à exercer la logique du contrôleur.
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

    private static readonly byte[] OctetsJpegValides = { 0xFF, 0xD8, 0xFF, 0, 0, 0, 0, 0 };

    private static IFormFile CreerPhoto(byte[]? octets = null, long? longueurDeclaree = null, string nom = "photo.jpg")
    {
        octets ??= OctetsJpegValides;
        var flux = new MemoryStream(octets);
        return new FormFile(flux, 0, longueurDeclaree ?? octets.Length, "photo", nom);
    }

    private static VisagesController NouveauControleur(
        AppDbContext contexte, EnvironnementFactice? environnement = null, FaceIdFactice? faceId = null,
        ProtectionFactice? protection = null, int idUtilisateur = 1)
    {
        var controleur = new VisagesController(
            contexte, environnement ?? new EnvironnementFactice(), faceId ?? new FaceIdFactice(),
            protection ?? new ProtectionFactice(), new ConfigurationBuilder().Build());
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
    public async Task Lister_AucunePhoto_RenvoieListeVideEtFaceIdInactif()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Lister();

        Assert.Empty(resultat.Value!.Photos);
        Assert.False(resultat.Value!.FaceIdActif);
    }

    [Fact]
    public async Task Lister_AssezDePhotosAvecEmpreinte_FaceIdActif()
    {
        await using var contexte = NouveauContexte();
        for (var i = 0; i < 3; i++)
        {
            contexte.VisagesUtilisateurs.Add(new VisageUtilisateur
            {
                id_utilisateur = 1, fichier = $"f{i}.jpg", empreinte = new byte[] { 1, 2, 3 }, date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow,
            });
        }
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Lister();

        Assert.True(resultat.Value!.FaceIdActif);
        Assert.Equal(3, resultat.Value!.Photos.Count);
    }

    [Fact]
    public async Task Lister_NeVoitPasLesPhotosDUnAutreUtilisateur()
    {
        await using var contexte = NouveauContexte();
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur { id_utilisateur = 2, fichier = "autre.jpg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateur: 1);

        var resultat = await controleur.Lister();

        Assert.Empty(resultat.Value!.Photos);
    }

    [Fact]
    public async Task Ajouter_EtapeInconnue_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, "inconnue");

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_SansConsentement_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(CreerPhoto(), false, null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_SansPhoto_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(null, true, null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_PhotoTropGrande_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(CreerPhoto(longueurDeclaree: 4 * 1024 * 1024), true, null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_NombreMaxDePhotosAtteint_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        for (var i = 0; i < VisagesController.NombreMaxPhotos; i++)
        {
            contexte.VisagesUtilisateurs.Add(new VisageUtilisateur { id_utilisateur = 1, fichier = $"f{i}.jpg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow });
        }
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_FormatImageInconnu_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Ajouter(CreerPhoto(new byte[] { 1, 2, 3, 4 }), true, null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_ServiceIaRejetteLaPhoto_RenvoieUnprocessableEntity()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        faceId.EnfileErreur("aucun_visage", "Aucun visage détecté.");
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, null);

        Assert.IsType<UnprocessableEntityObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_ServiceIaIndisponible_Renvoie503()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        faceId.EnfileIndisponible();
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, null);

        var objet = Assert.IsType<ObjectResult>(resultat.Result);
        Assert.Equal(503, objet.StatusCode);
    }

    [Fact]
    public async Task Ajouter_PoseIncorrecte_RenvoieUnprocessableEntity()
    {
        await using var contexte = NouveauContexte();
        var faceId = new FaceIdFactice();
        faceId.Enfile(new EmpreinteCalculee(new float[] { 1, 0, 0 }, "m", 0.9, 100, Yaw: 0, Pitch: 0.6));
        var controleur = NouveauControleur(contexte, faceId: faceId);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, "gauche");

        Assert.IsType<UnprocessableEntityObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_NeRessemblePasAuxPhotosPrecedentes_RenvoieUnprocessableEntity()
    {
        await using var contexte = NouveauContexte();
        var protection = new ProtectionFactice();
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur
        {
            id_utilisateur = 1, fichier = "existante.jpg", empreinte = protection.Proteger(new float[] { 1, 0, 0 }, 1),
            date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow,
        });
        await contexte.SaveChangesAsync();
        var faceId = new FaceIdFactice();
        faceId.Enfile(new EmpreinteCalculee(new float[] { 0, 1, 0 }, "m", 0.9, 100, Yaw: 0, Pitch: 0.6));
        var controleur = NouveauControleur(contexte, faceId: faceId, protection: protection);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, null);

        Assert.IsType<UnprocessableEntityObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Ajouter_PhotoValideSansPhotoExistante_EnregistreEtRenvoieOk()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        var faceId = new FaceIdFactice();
        faceId.Enfile(new EmpreinteCalculee(new float[] { 1, 2, 3 }, "m", 0.9, 100, Yaw: 0, Pitch: 0.6));
        var controleur = NouveauControleur(contexte, environnement: environnement, faceId: faceId);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, "face");

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<VisageDto>(ok.Value);
        Assert.Equal("face", dto.Pose);
        var enregistree = await contexte.VisagesUtilisateurs.SingleAsync();
        Assert.Equal(1, enregistree.id_utilisateur);
        Assert.NotNull(enregistree.empreinte);
        Assert.True(File.Exists(Path.Combine(VisageStockage.Dossier(environnement, 1), enregistree.fichier)));
    }

    [Fact]
    public async Task Ajouter_RemplaceUneEtapeDejaReussie_SupprimeLAncienneSansCompterDansLaLimite()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        Directory.CreateDirectory(VisageStockage.Dossier(environnement, 1));
        var ancienFichier = "ancien.jpg";
        await File.WriteAllBytesAsync(Path.Combine(VisageStockage.Dossier(environnement, 1), ancienFichier), OctetsJpegValides);
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur { id_utilisateur = 1, fichier = ancienFichier, pose = "face", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var faceId = new FaceIdFactice();
        faceId.Enfile(new EmpreinteCalculee(new float[] { 1, 2, 3 }, "m", 0.9, 100, Yaw: 0, Pitch: 0.6));
        var controleur = NouveauControleur(contexte, environnement: environnement, faceId: faceId);

        var resultat = await controleur.Ajouter(CreerPhoto(), true, "face");

        Assert.IsType<OkObjectResult>(resultat.Result);
        Assert.Equal(1, await contexte.VisagesUtilisateurs.CountAsync());
        Assert.False(File.Exists(Path.Combine(VisageStockage.Dossier(environnement, 1), ancienFichier)));
    }

    [Fact]
    public async Task Image_PhotoInexistanteEnBase_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Image(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task Image_FichierAbsentDuDisque_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var visage = new VisageUtilisateur { id_utilisateur = 1, fichier = "absent.jpg", content_type = "image/jpeg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow };
        contexte.VisagesUtilisateurs.Add(visage);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Image(visage.id_visage);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task Image_PhotoExistante_RenvoieLeFichierPhysique()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        Directory.CreateDirectory(VisageStockage.Dossier(environnement, 1));
        await File.WriteAllBytesAsync(Path.Combine(VisageStockage.Dossier(environnement, 1), "photo.jpg"), OctetsJpegValides);
        var visage = new VisageUtilisateur { id_utilisateur = 1, fichier = "photo.jpg", content_type = "image/jpeg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow };
        contexte.VisagesUtilisateurs.Add(visage);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, environnement: environnement);

        var resultat = await controleur.Image(visage.id_visage);

        var fichier = Assert.IsType<PhysicalFileResult>(resultat);
        Assert.Equal("image/jpeg", fichier.ContentType);
    }

    [Fact]
    public async Task Supprimer_PhotoInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Supprimer(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task Supprimer_PhotoExistante_SupprimeEnBaseEtSurDisque()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        Directory.CreateDirectory(VisageStockage.Dossier(environnement, 1));
        await File.WriteAllBytesAsync(Path.Combine(VisageStockage.Dossier(environnement, 1), "photo.jpg"), OctetsJpegValides);
        var visage = new VisageUtilisateur { id_utilisateur = 1, fichier = "photo.jpg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow };
        contexte.VisagesUtilisateurs.Add(visage);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, environnement: environnement);

        var resultat = await controleur.Supprimer(visage.id_visage);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.VisagesUtilisateurs.CountAsync());
        Assert.False(File.Exists(Path.Combine(VisageStockage.Dossier(environnement, 1), "photo.jpg")));
    }

    [Fact]
    public async Task SupprimerTout_SupprimeToutesLesPhotosDeLUtilisateurCourantUniquement()
    {
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var environnement = new EnvironnementFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "A", email = "a@test.fr" });
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "B", email = "b@test.fr" });
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur { id_utilisateur = 1, fichier = "a.jpg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow });
        contexte.VisagesUtilisateurs.Add(new VisageUtilisateur { id_utilisateur = 2, fichier = "b.jpg", date_creation = DateTime.UtcNow, date_consentement = DateTime.UtcNow });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, environnement: environnement, idUtilisateur: 1);

        var resultat = await controleur.SupprimerTout();

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(1, await contexte.VisagesUtilisateurs.CountAsync());
        Assert.Equal(2, (await contexte.VisagesUtilisateurs.SingleAsync()).id_utilisateur);
    }
}
