using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ClientImportServiceTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    // 9 colonnes (voir ClientImportService) : [1] n'est jamais lu par le service.
    private static string Ligne(string nomClient, string typeCompte = "", string groupe = "", string tel = "", string email = "", string compta = "", string partenaire = "", string categorie = "") =>
        string.Join(';', new[] { nomClient, "", typeCompte, groupe, tel, email, compta, partenaire, categorie }.Select(c => $"\"{c}\""));

    static ClientImportServiceTests() => Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);

    private static async Task<string> EcrireFichierAsync(params string[] lignesDonnees)
    {
        var chemin = Path.Combine(Path.GetTempPath(), $"client-{Guid.NewGuid()}.csv");
        var contenu = string.Join('\n', new[] { "\"entete\"" }.Concat(lignesDonnees));
        await File.WriteAllTextAsync(chemin, contenu, Encoding.GetEncoding(1252));
        return chemin;
    }

    [Fact]
    public async Task ImportCsvAsync_LigneValide_AjouteLeClientAvecSesChamps()
    {
        var chemin = await EcrireFichierAsync(Ligne("ACME", email: "contact@acme.fr", groupe: "G1"));
        await using var contexte = NouveauContexte();
        var service = new ClientImportService(contexte);

        var total = await service.ImportCsvAsync(chemin);

        Assert.Equal(1, total);
        var client = await contexte.Clients.SingleAsync();
        Assert.Equal("ACME", client.nom_client);
        Assert.Equal("contact@acme.fr", client.email);
        Assert.Equal("G1", client.groupe);
    }

    [Theory]
    [InlineData("%VAL_TCC_PROSPECT%", "Prospect")]
    [InlineData("%VAL_TCC_EN_COMPTE%", "En compte")]
    [InlineData("%VAL_TCC_BLOQUE%", "Bloqué")]
    [InlineData("AutreChose", "AutreChose")]
    public async Task ImportCsvAsync_TypeCompte_EstTraduitEnLibelle(string code, string libelleAttendu)
    {
        var chemin = await EcrireFichierAsync(Ligne("ACME", typeCompte: code));
        await using var contexte = NouveauContexte();
        var service = new ClientImportService(contexte);

        await service.ImportCsvAsync(chemin);

        var client = await contexte.Clients.SingleAsync();
        Assert.Equal(libelleAttendu, client.type_compte);
    }

    [Fact]
    public async Task ImportCsvAsync_RemplaceCompletementLesClientsExistants()
    {
        var chemin = await EcrireFichierAsync(Ligne("Nouveau"));
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Ancien" });
        await contexte.SaveChangesAsync();
        var service = new ClientImportService(contexte);

        await service.ImportCsvAsync(chemin);

        var noms = await contexte.Clients.Select(c => c.nom_client).ToListAsync();
        Assert.Equal(new[] { "Nouveau" }, noms);
    }

    [Fact]
    public async Task ImportCsvAsync_NomClientVide_EstIgnoree()
    {
        var chemin = await EcrireFichierAsync(Ligne(""));
        await using var contexte = NouveauContexte();
        var service = new ClientImportService(contexte);

        var total = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, total);
    }

    [Fact]
    public async Task ImportCsvAsync_LigneTropCourte_EstIgnoree()
    {
        var chemin = await EcrireFichierAsync("\"ACME\";\"\"");
        await using var contexte = NouveauContexte();
        var service = new ClientImportService(contexte);

        var total = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, total);
        Assert.Equal(0, await contexte.Clients.CountAsync());
    }

    [Fact]
    public async Task ImportCsvAsync_EnTeteSeul_NeViderPasLesClientsExistants()
    {
        var chemin = await EcrireFichierAsync();
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Conserve" });
        await contexte.SaveChangesAsync();
        var service = new ClientImportService(contexte);

        var total = await service.ImportCsvAsync(chemin);

        Assert.Equal(0, total);
        Assert.Equal(1, await contexte.Clients.CountAsync());
    }
}
