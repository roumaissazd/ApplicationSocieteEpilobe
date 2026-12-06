using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ContactImportServiceTests
{
    // Le service fait un GroupBy composé directement en ToDictionaryAsync, que le fournisseur
    // InMemory ne sait pas traduire : Sqlite en mémoire donne une vraie traduction SQL (voir
    // ChauffeurDossierImportServiceTests pour le détail). Connexion gardée ouverte via le disposable.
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

    // 18 colonnes (voir ContactImportService) : seuls les champs testés sont renseignés.
    private static string Ligne(int sourceId, string nomClient, string nom, string prenom, string email = "")
    {
        var champs = new string[18];
        Array.Fill(champs, "");
        champs[0] = sourceId.ToString();
        champs[1] = nomClient;
        champs[4] = nom;
        champs[5] = prenom;
        champs[7] = email;
        return string.Join(';', champs.Select(c => $"\"{c}\""));
    }

    static ContactImportServiceTests() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

    private static async Task<string> EcrireFichierAsync(params string[] lignesDonnees)
    {
        var chemin = Path.Combine(Path.GetTempPath(), $"contact-{Guid.NewGuid()}.csv");
        var entete = string.Join(';', Enumerable.Repeat("\"x\"", 18));
        var contenu = string.Join('\n', new[] { entete }.Concat(lignesDonnees));
        await File.WriteAllTextAsync(chemin, contenu, Encoding.GetEncoding(1252));
        return chemin;
    }

    [Fact]
    public async Task ImportCsvAsync_LigneValide_AjouteLeContact()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "ACME", "Zidane", "Karim", "karim@acme.fr"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, resultat.Added);
        var contact = await contexte.Contacts.SingleAsync();
        Assert.Equal("ACME", contact.nom_client);
        Assert.Equal("Zidane", contact.nom);
        Assert.Equal("karim@acme.fr", contact.email);
    }

    [Fact]
    public async Task ImportCsvAsync_NomAnonyme_EstExcluEtCompte()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "ACME", "ANONYME0001", "X"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, resultat.Anonymes);
        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.Contacts.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_SourceIdDejaPresent_IncrementeAlreadyPresent()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "ACME", "Zidane", "Karim"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        contexte.Contacts.Add(new Contact { source_id = 1, nom_client = "ACME", nom = "Zidane", prenom = "Karim" });
        await contexte.SaveChangesAsync();
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(1, resultat.AlreadyPresent);
    }

    [Fact]
    public async Task ImportCsvAsync_NomClientCorrespondAUnClientExistant_ResoutIdClient()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "ACME", "Zidane", "Karim"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var client = new Client { nom_client = "ACME" };
        contexte.Clients.Add(client);
        await contexte.SaveChangesAsync();
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.ClientsNonResolus);
        var contact = await contexte.Contacts.SingleAsync();
        Assert.Equal(client.id_client, contact.id_client);
    }

    [Fact]
    public async Task ImportCsvAsync_NomClientSansCorrespondance_IncrementeClientsNonResolus()
    {
        var chemin = await EcrireFichierAsync(Ligne(1, "Inconnu SARL", "Zidane", "Karim"));
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, resultat.ClientsNonResolus);
        var contact = await contexte.Contacts.SingleAsync();
        Assert.Null(contact.id_client);
    }

    [Fact]
    public async Task ImportCsvAsync_EnTeteSeul_NeFaitRien()
    {
        var chemin = await EcrireFichierAsync();
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.Contacts.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_LigneTropCourte_EstIgnoreeSansErreur()
    {
        var chemin = await EcrireFichierAsync("\"1\";\"Client\"");
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.Contacts.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_IdSourceNonNumerique_EstIgnoreeSansErreur()
    {
        var champs = new string[18];
        Array.Fill(champs, "");
        champs[0] = "abc";
        champs[1] = "Client";
        var ligne = string.Join(';', champs.Select(c => $"\"{c}\""));
        var chemin = await EcrireFichierAsync(ligne);
        await using var ctx = ContexteTest.Creer();
        var contexte = ctx.Contexte;
        var service = new ContactImportService(contexte);

        var resultat = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, await contexte.Contacts.CountAsync());
    }
}
