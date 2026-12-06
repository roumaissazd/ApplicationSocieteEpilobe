using System.Text;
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

// Cible les endpoints de ReservationsController non couverts par les fichiers
// Creer/Notifier/Valider : liste paginée, stats, tracé, import CSV, affectation IA, suppression,
// et les branches restantes de MettreAJour (NotFound, validation sans chauffeur, réouverture).
public class ReservationsControllerAutresTests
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
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), $"reservations-{Guid.NewGuid()}");
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private sealed class ImportFactice : IReservationImportService
    {
        public ReservationImportResult Resultat { get; set; } = new();
        public Stream? DernierFlux { get; private set; }

        public Task<ReservationImportResult> ImporterAsync(Stream fichier)
        {
            DernierFlux = fichier;
            return Task.FromResult(Resultat);
        }
    }

    private sealed class PlanificationIaFactice : IPlanificationIaService
    {
        public ResultatAffectationIaDto Resultat { get; set; } = new(0, 0, 0, 0);
        public Exception? ExceptionALever { get; set; }

        public Task<ResultatAffectationIaDto> AffecterAsync()
        {
            if (ExceptionALever != null) throw ExceptionALever;
            return Task.FromResult(Resultat);
        }
    }

    private static Reservation NouvelleReservation(
        string nomClient = "Dupont", string? dossier = null, string statut = "Importee", DateTime? dateImport = null,
        DateOnly? dateCourse = null, TimeOnly? heureDebut = null, string? chauffeurFinal = null) => new()
    {
        dossier = dossier ?? Guid.NewGuid().ToString(),
        nom_client = nomClient,
        passagers = nomClient,
        date_course = dateCourse ?? new DateOnly(2026, 12, 1),
        heure_debut = heureDebut ?? new TimeOnly(9, 0),
        statut = statut,
        date_import = dateImport ?? DateTime.UtcNow,
        chauffeur_final = chauffeurFinal,
    };

    private static IFormFile CreerFichierCsv(string contenu = "a;b\n1;2") =>
        new FormFile(new MemoryStream(Encoding.UTF8.GetBytes(contenu)), 0, Encoding.UTF8.GetByteCount(contenu), "fichier", "reservations.csv");

    [Fact]
    public async Task GetReservations_NeMontreQueLeDernierLotImporte()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(NouvelleReservation("Ancien", dateImport: DateTime.UtcNow.AddDays(-1)));
        contexte.Reservations.Add(NouvelleReservation("Recent", dateImport: DateTime.UtcNow));
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetReservations(null, null, null, null, 1, 50);

        Assert.Single(resultat.Value!.Items);
        Assert.Equal("Recent", resultat.Value!.Items[0].NomClient);
    }

    [Fact]
    public async Task GetReservations_FiltreParStatutEtRecherche()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Reservations.Add(NouvelleReservation("ACME Corp", statut: "Importee", dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("Autre SARL", statut: "Validee", dateImport: maintenant));
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetReservations("Importee", "acme", null, null, 1, 50);

        Assert.Single(resultat.Value!.Items);
        Assert.Equal("ACME Corp", resultat.Value!.Items[0].NomClient);
    }

    [Fact]
    public async Task GetReservations_FiltrePlageDeDates()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Reservations.Add(NouvelleReservation("A", dateCourse: new DateOnly(2026, 1, 1), dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("B", dateCourse: new DateOnly(2026, 6, 1), dateImport: maintenant));
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetReservations(null, null, new DateOnly(2026, 3, 1), new DateOnly(2026, 12, 31), 1, 50);

        Assert.Single(resultat.Value!.Items);
        Assert.Equal("B", resultat.Value!.Items[0].NomClient);
    }

    [Fact]
    public async Task GetReservations_Pagination_RenvoieLaPageDemandee()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        for (var i = 0; i < 5; i++)
        {
            contexte.Reservations.Add(NouvelleReservation($"Client{i}", dateCourse: new DateOnly(2026, 1, 1 + i), dateImport: maintenant));
        }
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetReservations(null, null, null, null, 2, 2);

        Assert.Equal(5, resultat.Value!.Total);
        Assert.Equal(2, resultat.Value!.Items.Count);
        Assert.Equal("Client2", resultat.Value!.Items[0].NomClient);
    }

    [Fact]
    public async Task GetStats_CompteParStatutEtBorneLesDates()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Reservations.Add(NouvelleReservation("A", statut: "Importee", dateCourse: new DateOnly(2026, 1, 1), dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("B", statut: "Proposee", dateCourse: new DateOnly(2026, 1, 10), dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("C", statut: "Annulé", dateCourse: new DateOnly(2026, 1, 5), dateImport: maintenant));
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetStats();

        Assert.Equal(1, resultat.Value!.Importee);
        Assert.Equal(1, resultat.Value!.Proposee);
        Assert.Equal(1, resultat.Value!.Annulee);
        Assert.Equal(0, resultat.Value!.Validee);
        Assert.Equal(new DateOnly(2026, 1, 1), resultat.Value!.DateMin);
        Assert.Equal(new DateOnly(2026, 1, 10), resultat.Value!.DateMax);
    }

    [Fact]
    public async Task GetTrace_RegroupeParChauffeurEtTrieChronologiquement()
    {
        await using var contexte = NouveauContexte();
        var maintenant = DateTime.UtcNow;
        contexte.Reservations.Add(NouvelleReservation("A", dateCourse: new DateOnly(2026, 1, 1), heureDebut: new TimeOnly(10, 0), chauffeurFinal: "Karim", dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("B", dateCourse: new DateOnly(2026, 1, 1), heureDebut: new TimeOnly(9, 0), chauffeurFinal: "Karim", dateImport: maintenant));
        contexte.Reservations.Add(NouvelleReservation("C", dateCourse: new DateOnly(2026, 1, 1), heureDebut: new TimeOnly(8, 0), chauffeurFinal: null, dateImport: maintenant));
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.GetTrace(new DateOnly(2026, 1, 1));

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var groupes = Assert.IsType<List<TraceChauffeurDto>>(ok.Value);
        Assert.Single(groupes);
        Assert.Equal("Karim", groupes[0].Chauffeur);
        Assert.Equal(new[] { "B", "A" }, groupes[0].Arrets.Select(a => a.NomClient));
    }

    [Fact]
    public async Task ImporterCsv_SansFichier_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ReservationsController(contexte, null!, null!, new EnvironnementFactice(), null!);

        var resultat = await controleur.ImporterCsv(null!);

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task ImporterCsv_Valide_ArchiveLeFichierEtRenvoieLeResultat()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        var import = new ImportFactice { Resultat = new ReservationImportResult { Ajoutees = 3 } };
        var controleur = new ReservationsController(contexte, import, null!, environnement, null!);

        var resultat = await controleur.ImporterCsv(CreerFichierCsv());

        Assert.Equal(3, resultat.Value!.Ajoutees);
        var dossierArchive = ImportArchiveService.Dossier(environnement, "reservations");
        Assert.True(Directory.Exists(dossierArchive));
        Assert.NotEmpty(Directory.GetFiles(dossierArchive));
    }

    [Fact]
    public async Task AffecterAvecIa_Succes_RenvoieLesStatistiques()
    {
        await using var contexte = NouveauContexte();
        var planification = new PlanificationIaFactice { Resultat = new ResultatAffectationIaDto(4, 10.0, 20.0, 50.0) };
        var controleur = new ReservationsController(contexte, null!, planification, null!, null!);

        var resultat = await controleur.AffecterAvecIa();

        Assert.NotNull(resultat.Value);
        Assert.Equal(4, (int)resultat.Value!.GetType().GetProperty("traitees")!.GetValue(resultat.Value)!);
    }

    [Fact]
    public async Task AffecterAvecIa_ServiceIndisponible_Renvoie503()
    {
        await using var contexte = NouveauContexte();
        var planification = new PlanificationIaFactice { ExceptionALever = new PlanificationIaIndisponibleException("indisponible") };
        var controleur = new ReservationsController(contexte, null!, planification, null!, null!);

        var resultat = await controleur.AffecterAvecIa();

        var objet = Assert.IsType<ObjectResult>(resultat.Result);
        Assert.Equal(503, objet.StatusCode);
    }

    [Fact]
    public async Task MettreAJour_ReservationInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.MettreAJour(999, new MajReservationRequest("Karim", 1, false));

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task MettreAJour_ValiderSansChauffeur_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation();
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest(null, null, true));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task MettreAJour_RouvreUneReservationValideeSansChauffeur_RedevientImportee()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation(statut: "Validee", chauffeurFinal: "Karim");
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest(null, null, false));

        var relue = await contexte.Reservations.FindAsync(reservation.id_reservation);
        Assert.Equal("Importee", relue!.statut);
    }

    [Fact]
    public async Task MettreAJour_RouvreUneReservationValideeAvecChauffeur_DevientProposee()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation(statut: "Validee", chauffeurFinal: "Karim");
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Karim", null, false));

        var relue = await contexte.Reservations.FindAsync(reservation.id_reservation);
        Assert.Equal("Proposee", relue!.statut);
    }

    [Fact]
    public async Task Supprimer_ReservationInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.Supprimer(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task Supprimer_Valide_Supprime()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation();
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var controleur = new ReservationsController(contexte, null!, null!, null!, null!);

        var resultat = await controleur.Supprimer(reservation.id_reservation);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Reservations.CountAsync());
    }
}
