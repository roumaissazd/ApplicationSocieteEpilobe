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

public class NotesControllerTests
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
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), $"notes-{Guid.NewGuid()}");
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private static NotesController NouveauControleur(
        AppDbContext contexte, IWebHostEnvironment? environnement = null,
        int idAuteur = 1, string nom = "Jean", string email = "jean@test.fr", string role = "Planificateur")
    {
        var controleur = new NotesController(contexte, environnement ?? new EnvironnementFactice());
        var claims = new[]
        {
            new Claim(ClaimTypes.NameIdentifier, idAuteur.ToString()),
            new Claim(ClaimTypes.Name, nom),
            new Claim(ClaimTypes.Email, email),
            new Claim(ClaimTypes.Role, role),
        };
        controleur.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext { User = new ClaimsPrincipal(new ClaimsIdentity(claims, "TestAuth")) },
        };
        return controleur;
    }

    private static IFormFile CreerFichier(byte[]? octets = null, long? longueurDeclaree = null, string nom = "doc.pdf")
    {
        octets ??= new byte[] { 1, 2, 3 };
        var flux = new MemoryStream(octets);
        return new FormFile(flux, 0, longueurDeclaree ?? octets.Length, "fichier", nom);
    }

    [Fact]
    public async Task GetNotes_RenvoieLesNotesTrieesParDateCroissante()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Notes.Add(new Note { contenu = "C", date_creation = maintenant.AddMinutes(2), nom_auteur = "X", email_auteur = "x" });
        contexte.Notes.Add(new Note { contenu = "A", date_creation = maintenant, nom_auteur = "X", email_auteur = "x" });
        contexte.Notes.Add(new Note { contenu = "B", date_creation = maintenant.AddMinutes(1), nom_auteur = "X", email_auteur = "x" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetNotes();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var notes = Assert.IsAssignableFrom<IEnumerable<NoteDto>>(ok.Value).ToList();
        Assert.Equal(new[] { "A", "B", "C" }, notes.Select(n => n.Contenu));
    }

    [Fact]
    public async Task GetCompteurNonLus_AucuneVisitePrealable_CompteLesNotesDAutrui()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Moi", email = "moi@test.fr", notes_dernier_vu = null });
        contexte.Notes.Add(new Note { contenu = "A", id_auteur = 2, date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.GetCompteurNonLus();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        Assert.Equal(1, (int)ok.Value!.GetType().GetProperty("nonLus")!.GetValue(ok.Value)!);
    }

    [Fact]
    public async Task GetCompteurNonLus_NeCompteJamaisSesPropresNotes()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Moi", email = "moi@test.fr" });
        contexte.Notes.Add(new Note { contenu = "A", id_auteur = 1, date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.GetCompteurNonLus();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        Assert.Equal(0, (int)ok.Value!.GetType().GetProperty("nonLus")!.GetValue(ok.Value)!);
    }

    [Fact]
    public async Task GetCompteurNonLus_UtilisateurInconnuEnBase_CompteDepuisDateMinValue()
    {
        await using var contexte = NouveauContexte();
        contexte.Notes.Add(new Note { contenu = "A", id_auteur = 2, date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.GetCompteurNonLus();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        Assert.Equal(1, (int)ok.Value!.GetType().GetProperty("nonLus")!.GetValue(ok.Value)!);
    }

    [Fact]
    public async Task MarquerCommeVu_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.MarquerCommeVu();

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task MarquerCommeVu_MetAJourDateDernierVu()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Moi", email = "moi@test.fr", notes_dernier_vu = null });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.MarquerCommeVu();

        Assert.IsType<OkObjectResult>(resultat);
        var utilisateur = await contexte.Utilisateurs.SingleAsync();
        Assert.NotNull(utilisateur.notes_dernier_vu);
    }

    [Fact]
    public async Task CreateNote_ContenuVide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNote(new CreateNoteRequest("   "));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNote_ContenuTropLong_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNote(new CreateNoteRequest(new string('a', 2001)));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNote_Valide_CreeLaNoteAvecLAuteurCourant()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idAuteur: 7, nom: "Karim", email: "karim@test.fr");

        var resultat = await controleur.CreateNote(new CreateNoteRequest("  Bonjour  "));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<NoteDto>(ok.Value);
        Assert.Equal("Bonjour", dto.Contenu);
        Assert.Equal(7, dto.IdAuteur);
        Assert.Equal("Karim", dto.NomAuteur);
        Assert.Equal("karim@test.fr", dto.EmailAuteur);
    }

    [Fact]
    public async Task CreateNoteAvecFichier_SansFichier_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNoteAvecFichier(null, "texte");

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNoteAvecFichier_FichierTropGrand_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNoteAvecFichier(CreerFichier(longueurDeclaree: 16 * 1024 * 1024), null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNoteAvecFichier_ExtensionNonAutorisee_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNoteAvecFichier(CreerFichier(nom: "virus.exe"), null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNoteAvecFichier_ContenuTropLong_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.CreateNoteAvecFichier(CreerFichier(), new string('a', 2001));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task CreateNoteAvecFichier_Valide_EcritLeFichierSurDisqueEtCreeLaNote()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        var controleur = NouveauControleur(contexte, environnement, idAuteur: 1);

        var resultat = await controleur.CreateNoteAvecFichier(CreerFichier(nom: "rapport.pdf"), "Voici le fichier");

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<NoteDto>(ok.Value);
        Assert.Equal("rapport.pdf", dto.FichierNom);
        Assert.NotNull(dto.FichierUrl);
        var cheminAttendu = Path.Combine(environnement.ContentRootPath, "wwwroot", "uploads", "notes", dto.FichierUrl!.Replace("/uploads/notes/", ""));
        Assert.True(File.Exists(cheminAttendu));
    }

    [Fact]
    public async Task UpdateNote_NoteInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.UpdateNote(999, new UpdateNoteRequest("x"));

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateNote_AuteurDifferent_RenvoieForbid()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 2, contenu = "Original", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.UpdateNote(note.id_note, new UpdateNoteRequest("Nouveau"));

        Assert.IsType<ForbidResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateNote_ContenuVideSansFichierExistant_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 1, contenu = "Original", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.UpdateNote(note.id_note, new UpdateNoteRequest("   "));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateNote_ContenuVideAvecFichierExistant_EstAutorise()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 1, contenu = "Original", fichier_url = "/uploads/notes/x.pdf", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.UpdateNote(note.id_note, new UpdateNoteRequest(""));

        Assert.IsType<OkObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateNote_ContenuTropLong_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 1, contenu = "Original", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.UpdateNote(note.id_note, new UpdateNoteRequest(new string('a', 2001)));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task UpdateNote_Valide_MetAJourContenuEtDateModification()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 1, contenu = "Original", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1);

        var resultat = await controleur.UpdateNote(note.id_note, new UpdateNoteRequest("  Modifié  "));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var dto = Assert.IsType<NoteDto>(ok.Value);
        Assert.Equal("Modifié", dto.Contenu);
        Assert.NotNull(dto.DateModification);
    }

    [Fact]
    public async Task DeleteNote_NoteInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.DeleteNote(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteNote_AuteurDifferentEtPasAdmin_RenvoieForbid()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 2, contenu = "X", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1, role: "Planificateur");

        var resultat = await controleur.DeleteNote(note.id_note);

        Assert.IsType<ForbidResult>(resultat);
    }

    [Fact]
    public async Task DeleteNote_AuteurDifferentMaisAdmin_EstAutorise()
    {
        await using var contexte = NouveauContexte();
        var note = new Note { id_auteur = 2, contenu = "X", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idAuteur: 1, role: "Admin");

        var resultat = await controleur.DeleteNote(note.id_note);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Notes.CountAsync());
    }

    [Fact]
    public async Task DeleteNote_SupprimeAussiLeFichierAssocieSurDisque()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        var dossierUploads = Path.Combine(environnement.ContentRootPath, "wwwroot", "uploads", "notes");
        Directory.CreateDirectory(dossierUploads);
        var cheminFichier = Path.Combine(dossierUploads, "piece.pdf");
        await File.WriteAllBytesAsync(cheminFichier, new byte[] { 1, 2, 3 });
        var note = new Note { id_auteur = 1, contenu = "X", fichier_url = "/uploads/notes/piece.pdf", date_creation = DateTime.UtcNow, nom_auteur = "X", email_auteur = "x" };
        contexte.Notes.Add(note);
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, environnement, idAuteur: 1);

        var resultat = await controleur.DeleteNote(note.id_note);

        Assert.IsType<NoContentResult>(resultat);
        Assert.False(File.Exists(cheminFichier));
    }
}
