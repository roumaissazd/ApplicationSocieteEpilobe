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
}
