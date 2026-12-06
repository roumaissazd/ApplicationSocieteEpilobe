using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

namespace EpilobeAI.Api.Tests;

public class MissionsControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private class EnvironnementFactice : IWebHostEnvironment
    {
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), "epilobeai-tests-" + Guid.NewGuid());
        public string WebRootPath { get; set; } = "";
        public string ApplicationName { get; set; } = "EpilobeAI.Api.Tests";
        public string EnvironmentName { get; set; } = "Development";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }

    private class MissionImportFactice : IMissionImportService
    {
        public MissionImportResult? ResultatARenvoyer { get; set; }
        public Exception? ExceptionALever { get; set; }
        public Stream? DernierFlux { get; private set; }

        public Task<MissionImportResult> ImportCsvAsync(string path) => throw new NotImplementedException();

        public Task<MissionImportResult> ImportStreamAsync(Stream flux)
        {
            DernierFlux = flux;
            if (ExceptionALever is not null) throw ExceptionALever;
            return Task.FromResult(ResultatARenvoyer ?? new MissionImportResult());
        }
    }

    private class PrevisionFactice : IPrevisionService
    {
        public PrevisionReponseDto? ResultatARenvoyer { get; set; }
        public Exception? ExceptionALever { get; set; }

        public Task<PrevisionReponseDto> PrevoirAsync(List<PointHistoriqueDto> historique, int horizonJours)
        {
            if (ExceptionALever is not null) throw ExceptionALever;
            return Task.FromResult(ResultatARenvoyer ?? new PrevisionReponseDto(new(), new(), 0, 0, 0, new()));
        }
    }

    private static MissionsController NouveauControleur(
        AppDbContext contexte, MissionImportFactice? import = null, PrevisionFactice? prevision = null) =>
        new(contexte, import ?? new MissionImportFactice(), prevision ?? new PrevisionFactice(), new EnvironnementFactice());

    private static Mission NouvelleMission(string client, DateOnly date, string statut = "Mission terminée", decimal? prix = null, string? chauffeur = null) => new()
    {
        source_id = Guid.NewGuid().ToString(),
        statut = statut,
        nom_client = client,
        date_mission = date,
        passagers = client,
        prix_vente_ttc = prix,
        nom_chauffeur = chauffeur,
    };

    private static IFormFile NouveauFichier(string nom, string contenu = "a;b\n1;2\n")
    {
        var octets = System.Text.Encoding.UTF8.GetBytes(contenu);
        return new FormFile(new MemoryStream(octets), 0, octets.Length, "fichier", nom);
    }

    [Fact]
    public async Task ImporterCsv_AucunFichier_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ImporterCsv(null);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task ImporterCsv_ExtensionInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ImporterCsv(NouveauFichier("export.xlsx"));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task ImporterCsv_FichierValide_DelegueAuServiceEtRenvoieLeResultat()
    {
        await using var contexte = NouveauContexte();
        var import = new MissionImportFactice { ResultatARenvoyer = new MissionImportResult { Added = 3 } };
        var controleur = NouveauControleur(contexte, import: import);

        var resultat = await controleur.ImporterCsv(NouveauFichier("export.csv"));

        Assert.Equal(3, resultat.Value?.Added);
        Assert.NotNull(import.DernierFlux);
    }

    [Fact]
    public async Task ImporterCsv_FormatNonReconnu_RenvoieBadRequestAvecLeMessage()
    {
        await using var contexte = NouveauContexte();
        var import = new MissionImportFactice { ExceptionALever = new InvalidDataException("Format non reconnu.") };
        var controleur = NouveauControleur(contexte, import: import);

        var resultat = await controleur.ImporterCsv(NouveauFichier("export.csv"));

        var badRequest = Assert.IsType<BadRequestObjectResult>(resultat.Result);
        Assert.Contains("Format non reconnu", badRequest.Value!.ToString());
    }

    [Fact]
    public async Task GetMissions_FiltreParRechercheEtDate_RenvoieLesLignesEtLeTotal()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.AddRange(
            NouvelleMission("Dupont", new DateOnly(2026, 1, 1)),
            NouvelleMission("Martin", new DateOnly(2026, 1, 5)),
            NouvelleMission("Dupont", new DateOnly(2026, 2, 1)));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetMissions("dupont", new DateOnly(2026, 1, 1), new DateOnly(2026, 1, 31), 1, 50);

        Assert.Equal(1, resultat.Value!.Total);
        Assert.Single(resultat.Value.Items);
    }

    [Fact]
    public async Task GetMissions_Pagination_RespecteLaTailleDePage()
    {
        await using var contexte = NouveauContexte();
        for (var i = 0; i < 5; i++) contexte.Missions.Add(NouvelleMission("Client" + i, new DateOnly(2026, 1, 1 + i)));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetMissions(null, null, null, 1, 2);

        Assert.Equal(5, resultat.Value!.Total);
        Assert.Equal(2, resultat.Value.Items.Count);
    }

    [Fact]
    public async Task GetMissionsDuJour_RenvoieUniquementCeJour()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.AddRange(
            NouvelleMission("Dupont", new DateOnly(2026, 9, 30)),
            NouvelleMission("Martin", new DateOnly(2026, 10, 1)));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetMissionsDuJour(new DateOnly(2026, 9, 30));

        var liste = Assert.IsAssignableFrom<IEnumerable<Mission>>(resultat.Value).ToList();
        Assert.Single(liste);
        Assert.Equal("Dupont", liste[0].nom_client);
    }

    [Fact]
    public async Task GetStats_CalculeTotalCaEtRepartitionParStatut()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.AddRange(
            NouvelleMission("A", new DateOnly(2026, 7, 1), "Mission terminée", 100m),
            NouvelleMission("B", new DateOnly(2026, 7, 2), "Mission terminée", 50m),
            NouvelleMission("C", new DateOnly(2026, 7, 3), "Annulé", null));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetStats(new DateOnly(2026, 7, 1), new DateOnly(2026, 7, 31));

        Assert.Equal(3, resultat.Value!.Total);
        Assert.Equal(150m, resultat.Value.CaTtc);
        Assert.Equal(2, resultat.Value.ParStatut.Count);
    }

    [Fact]
    public async Task GetStatistiques_GranulariteInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetStatistiques(null, null, null, "annee");

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task GetStatistiques_DateDebutApresDateFin_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetStatistiques(new DateOnly(2026, 2, 1), new DateOnly(2026, 1, 1), null, "mois");

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task GetStatistiques_SansFiltreStatut_ExclutLesAnnuleesDeLaCharge()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.AddRange(
            NouvelleMission("A", new DateOnly(2026, 1, 5), "Mission terminée", 100m, "Karim"),
            NouvelleMission("B", new DateOnly(2026, 1, 5), "Annulé", null));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetStatistiques(null, null, null, "jour");

        var dto = resultat.Value!;
        Assert.Equal(2, dto.Total);
        Assert.Equal(1, dto.Annulees);
        Assert.Equal(50.0, dto.TauxAnnulation);
        Assert.Single(dto.Evolution);
        Assert.Equal(2, dto.Evolution[0].Missions);
        Assert.Equal(1, dto.Evolution[0].Annulees);
        Assert.Contains(dto.TopClients, c => c.Nom == "A");
        Assert.DoesNotContain(dto.TopClients, c => c.Nom == "B");
    }

    [Fact]
    public async Task GetStatistiques_AvecFiltreStatuts_CalculeSurCesStatutsSeulement()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.AddRange(
            NouvelleMission("A", new DateOnly(2026, 1, 5), "Annulé", null),
            NouvelleMission("B", new DateOnly(2026, 1, 6), "Mission terminée", 10m));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetStatistiques(null, null, new[] { "Annulé" }, "mois");

        var dto = resultat.Value!;
        Assert.Equal(1, dto.Total);
        Assert.Equal(2, dto.TotalPeriode);
    }

    [Fact]
    public async Task GetPrevision_Normal_DelegueAuServiceDePrevision()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(NouvelleMission("A", new DateOnly(2026, 1, 1)));
        await contexte.SaveChangesAsync();
        var prevision = new PrevisionFactice { ResultatARenvoyer = new PrevisionReponseDto(new(), new(), 1.5, 2.0, 80, new()) };
        var controleur = NouveauControleur(contexte, prevision: prevision);

        var resultat = await controleur.GetPrevision(14);

        Assert.Equal(80, resultat.Value!.PrecisionPourcentage);
    }

    [Fact]
    public async Task GetPrevision_ServiceIndisponible_Renvoie503()
    {
        await using var contexte = NouveauContexte();
        var prevision = new PrevisionFactice { ExceptionALever = new PrevisionIndisponibleException("indisponible") };
        var controleur = NouveauControleur(contexte, prevision: prevision);

        var resultat = await controleur.GetPrevision(14);

        var statut = Assert.IsType<ObjectResult>(resultat.Result);
        Assert.Equal(503, statut.StatusCode);
    }
}
