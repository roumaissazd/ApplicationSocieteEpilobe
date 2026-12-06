using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ReservationImportServiceTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private const string Entetes = "Dossier;Statut mission;Nom client;Date;Passagers;Heure début mission;Prise en charge;Destination;Tout type de véhicule;Type de service";

    private static string Ligne(string dossier, string statut, string nomClient, string date, string passagers, string heure, string priseEnCharge, string destination, string typeVehicule = "", string typeService = "") =>
        string.Join(';', new[] { dossier, statut, nomClient, date, passagers, heure, priseEnCharge, destination, typeVehicule, typeService });

    private static Stream FluxCsv(params string[] lignesDonnees) =>
        new MemoryStream(Encoding.UTF8.GetBytes(string.Join('\n', new[] { Entetes }.Concat(lignesDonnees))));

    private static string Futur(int jours = 5) => DateTime.Now.AddDays(jours).ToString("dd/MM/yyyy");
    private static string Passe(int jours = 5) => DateTime.Now.AddDays(-jours).ToString("dd/MM/yyyy");

    [Fact]
    public async Task ImporterAsync_EnTeteSeul_NeFaitRien()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);

        var resultat = await service.ImporterAsync(FluxCsv());

        Assert.Equal(0, resultat.Ajoutees);
        Assert.Equal(0, await contexte.Reservations.CountAsync());
    }

    [Fact]
    public async Task ImporterAsync_DateInvalide_EstIgnoree()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", "pas-une-date", "Dupont", "09:00", "A", "B");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(1, resultat.Ignorees);
        Assert.Equal(0, resultat.Ajoutees);
    }

    [Fact]
    public async Task ImporterAsync_NomClientVide_EstIgnore()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "", Futur(), "Dupont", "09:00", "A", "B");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(1, resultat.Ignorees);
    }

    [Fact]
    public async Task ImporterAsync_LigneAvecMoinsDeDeuxChamps_EstIgnoreeSansErreur()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var contenu = Entetes + "\n" + "SeulChamp";

        var resultat = await service.ImporterAsync(new MemoryStream(Encoding.UTF8.GetBytes(contenu)));

        Assert.Equal(1, resultat.Ignorees);
    }

    [Fact]
    public async Task ImporterAsync_DateFutureStatutEnAttenteDAttribution_DevientImportee()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "En attente d'attribution", "Dupont", Futur(), "Dupont", "09:00", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("Importee", reservation.statut);
    }

    [Fact]
    public async Task ImporterAsync_DateFutureStatutVide_DevientImportee()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Dupont", "09:00", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("Importee", reservation.statut);
    }

    [Fact]
    public async Task ImporterAsync_DateFutureStatutDejaAffectee_GardeLeStatutWayplanSansPasserParIa()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "Affectée", "Dupont", Futur(), "Dupont", "09:00", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("Affectée", reservation.statut);
    }

    [Fact]
    public async Task ImporterAsync_DatePassee_PartDirectementEnHistoriqueSansEtreAjouteeEnReservation()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "Mission terminée", "Dupont", Passe(), "Dupont", "09:00", "A", "B");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(0, resultat.Ajoutees);
        Assert.Equal(1, resultat.ArchiveesHistorique);
        Assert.Equal(0, await contexte.Reservations.CountAsync());
        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("Mission terminée", mission.statut);
    }

    [Fact]
    public async Task ImporterAsync_LignePasseeSansStatut_UtiliseMissionTermineeParDefaut()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Passe(), "Dupont", "09:00", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("Mission terminée", mission.statut);
    }

    [Fact]
    public async Task ImporterAsync_LigneArchiveeImporteeDeuxFois_NePasDupliquerViaHash()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "Mission terminée", "Dupont", Passe(), "Dupont", "09:00", "12 rue de Paris", "5 rue de Lyon");

        var premier = await service.ImporterAsync(FluxCsv(ligne));
        var second = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(1, premier.ArchiveesHistorique);
        Assert.Equal(0, second.ArchiveesHistorique);
        Assert.Equal(1, second.DejaDansHistorique);
        Assert.Equal(1, await contexte.Missions.CountAsync());
    }

    [Fact]
    public async Task ImporterAsync_CorrespondAUneCourseDejaDansHistorique_IncrementeDejaDansHistoriqueSansAjouter()
    {
        await using var contexte = NouveauContexte();
        contexte.Missions.Add(new Mission
        {
            source_id = "abc",
            statut = "Mission terminée",
            nom_client = "Dupont",
            date_mission = DateOnly.FromDateTime(DateTime.Now.AddDays(5)),
            passagers = "Dupont",
            heure_debut = new TimeOnly(9, 0),
            prise_en_charge = "12 rue de Paris",
            dossier = "D1",
        });
        await contexte.SaveChangesAsync();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Dupont", "09:00", "12 rue de Paris", "5 rue de Lyon");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(0, resultat.Ajoutees);
        Assert.Equal(1, resultat.DejaDansHistorique);
        Assert.Equal(0, await contexte.Reservations.CountAsync());
    }

    [Fact]
    public async Task ImporterAsync_LigneValideNouvelle_AjouteLaReservationAvecSesChamps()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Jean Dupont", "09:30", "12 rue de Paris", "5 rue de Lyon", "Berline", "Aéroport");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(1, resultat.Ajoutees);
        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("D1", reservation.dossier);
        Assert.Equal("Dupont", reservation.nom_client);
        Assert.Equal("Jean Dupont", reservation.passagers);
        Assert.Equal(new TimeOnly(9, 30), reservation.heure_debut);
        Assert.Equal("12 rue de Paris", reservation.prise_en_charge);
        Assert.Equal("5 rue de Lyon", reservation.destination);
        Assert.Equal("Berline", reservation.type_vehicule);
        Assert.Equal("Aéroport", reservation.type_service);
    }

    [Fact]
    public async Task ImporterAsync_HeureAbsenteOuInvalide_LaisseHeureDebutNulle()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Dupont", "pas-une-heure", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Null(reservation.heure_debut);
    }

    [Fact]
    public async Task ImporterAsync_PlusieursLignesMelangeesPasseesEtFutures_RepartitCorrectement()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligneFuture = Ligne("D1", "", "Dupont", Futur(), "Dupont", "09:00", "A", "B");
        var lignePassee = Ligne("D2", "", "Martin", Passe(), "Martin", "10:00", "C", "D");

        var resultat = await service.ImporterAsync(FluxCsv(ligneFuture, lignePassee));

        Assert.Equal(1, resultat.Ajoutees);
        Assert.Equal(1, resultat.ArchiveesHistorique);
        Assert.Equal(1, await contexte.Reservations.CountAsync());
        Assert.Equal(1, await contexte.Missions.CountAsync());
    }

    [Fact]
    public async Task ImporterAsync_HeureAvecSecondes_EstParsee()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Dupont", "09:00:00", "A", "B");

        await service.ImporterAsync(FluxCsv(ligne));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal(new TimeOnly(9, 0, 0), reservation.heure_debut);
    }

    [Fact]
    public async Task ImporterAsync_ChampEntreGuillemetsAvecPointVirgule_EstLuCommeUnSeulChamp()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "\"Dupont; Jean\"", Futur(), "\"Dupont\"\"s\"\" famille\"", "09:00", "A", "B");

        var resultat = await service.ImporterAsync(FluxCsv(ligne));

        Assert.Equal(1, resultat.Ajoutees);
        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("Dupont; Jean", reservation.nom_client);
        Assert.Equal("Dupont\"s\" famille", reservation.passagers);
    }

    [Fact]
    public async Task ImporterAsync_FinDeLigneCRLF_EstAcceptee()
    {
        await using var contexte = NouveauContexte();
        var service = new ReservationImportService(contexte);
        var ligne = Ligne("D1", "", "Dupont", Futur(), "Dupont", "09:00", "A", "B");
        var contenu = Entetes + "\r\n" + ligne + "\r\n";

        var resultat = await service.ImporterAsync(new MemoryStream(Encoding.UTF8.GetBytes(contenu)));

        Assert.Equal(1, resultat.Ajoutees);
    }
}
