using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ChauffeurDossierImportServiceTests
{
    // Le service fait un GroupBy composé directement en ToDictionaryAsync, que le fournisseur
    // InMemory ne sait pas traduire (contrairement à une vraie base relationnelle) : Sqlite en
    // mémoire donne une vraie traduction SQL. La connexion doit rester ouverte pendant tout le
    // test (sinon la base ":memory:" est détruite) — fermée avec le contexte via le disposable.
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

    // Construit une ligne de 59 colonnes (format réel, voir ChauffeurDossierImportService) avec
    // uniquement les champs testés renseignés ; le reste à vide pour ne pas alourdir les tests.
    private static string Ligne(int sourceId, string nom, string prenom, string email = "")
    {
        var champs = new string[59];
        Array.Fill(champs, "");
        champs[0] = sourceId.ToString();
        champs[3] = email;
        champs[5] = nom;
        champs[6] = prenom;
        return string.Join(';', champs.Select(c => $"\"{c}\""));
    }

    // Le fournisseur Windows-1252 n'est enregistré par défaut qu'au premier appel du constructeur
    // du service (voir ChauffeurDossierImportService) ; on en a besoin ici dès l'écriture du fichier.
    static ChauffeurDossierImportServiceTests() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

    private static async Task<string> EcrireFichierAsync(params string[] lignesDonnees)
    {
        var chemin = Path.Combine(Path.GetTempPath(), $"dossier-chauffeur-{Guid.NewGuid()}.csv");
        var entete = string.Join(';', Enumerable.Repeat("\"x\"", 59));
        var contenu = string.Join('\n', new[] { entete }.Concat(lignesDonnees));
        await File.WriteAllTextAsync(chemin, contenu, Encoding.GetEncoding(1252));
        return chemin;
    }

    [Fact]
    public async Task ImportCsvAsync_LigneValide_AjouteLeDossierAvecSesChamps()
    {
        var chemin = await EcrireFichierAsync(Ligne(42, "Zidane", "Karim", "karim@example.fr"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, resultat.Added);
        var dossier = await contexte.ChauffeurDossiers.SingleAsync();
        Assert.Equal(42, dossier.source_id);
        Assert.Equal("Zidane", dossier.nom);
        Assert.Equal("Karim", dossier.prenom);
        Assert.Equal("karim@example.fr", dossier.email);
    }

    [Fact]
    public async Task ImportCsvAsync_SourceIdDejaPresent_IncrementeAlreadyPresentSansDoublon()
    {
        var chemin = await EcrireFichierAsync(Ligne(42, "Zidane", "Karim"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { source_id = 42, nom = "Zidane", prenom = "Karim", email = "" });
        await contexte.SaveChangesAsync();
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(1, resultat.AlreadyPresent);
        Assert.Equal(1, await contexte.ChauffeurDossiers.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_NomPrenomCorrespondAUnChauffeur_ResoutIdChauffeur()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "Zidane", "Karim"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var chauffeur = new Chauffeur { nom_chauff = "Zidane", prenom_chauff = "Karim", cp_chauff = 75000, nbh_chauff = 35, hdispo_chauff = 35, ca_ht_chauff = 0 };
        contexte.Chauffeurs.Add(chauffeur);
        await contexte.SaveChangesAsync();
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.ChauffeursNonResolus);
        var dossier = await contexte.ChauffeurDossiers.SingleAsync();
        Assert.Equal(chauffeur.id_chauff, dossier.id_chauff);
    }

    [Fact]
    public async Task ImportCsvAsync_AucunChauffeurCorrespondant_IncrementeNonResolusSansIdChauff()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "Inconnu", "Personne"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, resultat.ChauffeursNonResolus);
        var dossier = await contexte.ChauffeurDossiers.SingleAsync();
        Assert.Null(dossier.id_chauff);
    }

    [Fact]
    public async Task ImportCsvAsync_LigneTropCourte_EstIgnoreeSansErreur()
    {
        var chemin = Path.Combine(Path.GetTempPath(), $"dossier-chauffeur-{Guid.NewGuid()}.csv");
        var entete = string.Join(';', Enumerable.Repeat("\"x\"", 59));
        await File.WriteAllTextAsync(chemin, entete + "\n\"1\";\"2\"", Encoding.GetEncoding(1252));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.ChauffeurDossiers.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_IdSourceNonNumerique_EstIgnoreeSansErreur()
    {
        var chemin = await EcrireFichierAsync(Ligne(0, "Nom", "Prenom").Replace("\"0\"", "\"abc\""));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.ChauffeurDossiers.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_EnTeteSeul_NeFaitRien()
    {
        var chemin = await EcrireFichierAsync();
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ChauffeurDossierImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.ChauffeurDossiers.CountAsync());
    }
}
