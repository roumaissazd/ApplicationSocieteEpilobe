using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class MissionImportServiceTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private const string Entete = "\"Dossier\";\"Numéro de mission\";\"Version\";\"Statut mission\";\"Date\";\"Nom client\";\"Libellé\"\n";

    [Fact]
    public async Task ImportStream_GuillemetsEchappesParAntislash_NePerdAucuneLigne()
    {
        // Cas réel (export Wayplan du 03/12/2026) : un libellé commençant par \" faisait croire
        // au lecteur que le champ se fermait, et toutes les lignes suivantes étaient perdues.
        var csv = Entete
            + "\"24135\";\"34\";\"6\";\"Facture générée\";\"24/11/2026\";\"SESSAD\";\"\\\"PTSEM JN-DC (29/09/26 - 23\"\n"
            + "\"24200\";\"1\";\"1\";\"Mission terminée\";\"25/11/2026\";\"ESAT \\\"Ateliers du Moulin\\\"\";\"\"\n"
            + "\"24300\";\"2\";\"1\";\"Annulé\";\"01/12/2026\";\"Client\";\"indiquer \\\"No show.\\\"\"\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var resultat = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(3, resultat.Added);
        Assert.Equal(0, resultat.Ignorees);
        Assert.Equal(new DateOnly(2026, 12, 1), resultat.DateMax);
        var missions = await contexte.Missions.OrderBy(m => m.date_mission).ToListAsync();
        Assert.Equal("\"PTSEM JN-DC (29/09/26 - 23", missions[0].libelle);
        Assert.Equal("ESAT \"Ateliers du Moulin\"", missions[1].nom_client);
        Assert.Equal("indiquer \"No show.\"", missions[2].libelle);
    }

    [Fact]
    public async Task ImportStream_GuillemetsDoubles_ToujoursAcceptes()
    {
        var csv = Entete + "\"1\";\"1\";\"1\";\"Annulé\";\"02/12/2026\";\"ESAT \"\"Le Moulin\"\"\";\"\"\n";
        await using var contexte = NouveauContexte();

        var resultat = await new MissionImportService(contexte).ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(1, resultat.Added);
        Assert.Equal("ESAT \"Le Moulin\"", (await contexte.Missions.SingleAsync()).nom_client);
    }

    [Fact]
    public async Task ImporterContenuAsync_SeulementUneEntete_NeFaitRienSansErreur()
    {
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var resultat = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(Entete)));

        Assert.Equal(0, resultat.Added);
        Assert.Equal(0, resultat.Ignorees);
    }

    [Fact]
    public async Task ImporterContenuAsync_SansColonneDate_LeveInvalidDataException()
    {
        var csv = "\"Dossier\";\"Nom client\"\n\"D1\";\"Client\"\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        await Assert.ThrowsAsync<InvalidDataException>(
            () => service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv))));
    }

    [Fact]
    public async Task ImporterContenuAsync_LigneAvecMoinsDeDeuxChamps_EstIgnoree()
    {
        var csv = Entete + "\"seulUnChamp\"\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var resultat = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(0, resultat.Added);
        Assert.Equal(1, resultat.Ignorees);
    }

    [Fact]
    public async Task ImporterContenuAsync_DateIllisible_EstIgnoree()
    {
        var csv = Entete + "\"1\";\"1\";\"1\";\"Annulé\";\"pas-une-date\";\"Client\";\"\"\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var resultat = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(0, resultat.Added);
        Assert.Equal(1, resultat.Ignorees);
    }

    [Fact]
    public async Task ImportCsvAsync_LitLeFichierSurDisque()
    {
        var csv = Entete + "\"1\";\"1\";\"1\";\"Annulé\";\"05/12/2026\";\"Client Fichier\";\"\"\n";
        var chemin = Path.Combine(Path.GetTempPath(), $"mission-import-{Guid.NewGuid()}.csv");
        await File.WriteAllTextAsync(chemin, csv, Encoding.UTF8);
        try
        {
            await using var contexte = NouveauContexte();
            var service = new MissionImportService(contexte);

            var resultat = await service.ImportCsvAsync(chemin);

            Assert.Equal(1, resultat.Added);
            Assert.Equal("Client Fichier", (await contexte.Missions.SingleAsync()).nom_client);
        }
        finally
        {
            File.Delete(chemin);
        }
    }

    [Fact]
    public async Task ImporterContenuAsync_ChampNonEntreGuillemets_EstAccepte()
    {
        var csv = "Dossier;Numéro de mission;Version;Statut mission;Date;Nom client;Libellé\n"
            + "1;1;1;Annulé;06/12/2026;Client Sans Guillemets;\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var resultat = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(1, resultat.Added);
        Assert.Equal("Client Sans Guillemets", (await contexte.Missions.SingleAsync()).nom_client);
    }

    [Fact]
    public async Task ImporterContenuAsync_MappeLesChampsEtCalculeUnHashStablePourLesReimports()
    {
        var csv = "\"Dossier\";\"Numéro de mission\";\"Version\";\"Statut mission\";\"Date\";\"Nom client\";"
            + "\"Heure début mission\";\"Heure fin mission\";\"Prix de vente TTC\";\"Pax\";\"Km début\"\n"
            + "\"D1\";\"\";\"1\";\"En attente d'attribution\";\"10/12/2026\";\"Client Test\";"
            + "\"08:30:00\";\"10:45\";\"120.50\";\"3\";\"1000\"\n";
        await using var contexte = NouveauContexte();
        var service = new MissionImportService(contexte);

        var premier = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(1, premier.Added);
        Assert.Equal(1, premier.AAttribuer);
        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal(new TimeOnly(8, 30, 0), mission.heure_debut);
        Assert.Equal(new TimeOnly(10, 45), mission.heure_fin);
        Assert.Equal(120.50m, mission.prix_vente_ttc);
        Assert.Equal(3, mission.pax);
        Assert.Equal(1000, mission.km_debut);

        var deuxieme = await service.ImportStreamAsync(new MemoryStream(Encoding.UTF8.GetBytes(csv)));

        Assert.Equal(0, deuxieme.Added);
        Assert.Equal(1, deuxieme.AlreadyPresent);
    }
}
