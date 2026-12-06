using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

// Cible la création manuelle d'une réservation (ReservationsController.Creer) : logique
// importante (rejoint le lot du jour, met à jour un client existant sans l'écraser, auto-génère
// le dossier) jamais couverte jusqu'ici. Les 4 autres dépendances du contrôleur ne sont pas
// utilisées par Creer : null! suffit, elles ne seront jamais appelées par ces tests.
public class ReservationsControllerCreerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static ReservationsController NouveauControleur(AppDbContext contexte) =>
        new(contexte, null!, null!, null!, null!);

    private static CreerReservationRequest Requete(
        string nomClient = "Test Dupont",
        DateOnly? dateCourse = null,
        string? heureDebut = null,
        string? telephone = null,
        string? email = null) =>
        new(nomClient, dateCourse ?? new DateOnly(2026, 12, 1), heureDebut, telephone, email, null, null, null, null, null);

    [Fact]
    public async Task Creer_NomClientVide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.Creer(Requete(nomClient: "   "));

        Assert.IsType<BadRequestObjectResult>(resultat.Result);
    }

    [Fact]
    public async Task Creer_StatutImportee_CommeUneLigneImportee()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete());

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal("Importee", reservation.statut);
    }

    [Fact]
    public async Task Creer_DossierAutoGenere_PrefixeMSuiviDeLId()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete());

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal($"M{reservation.id_reservation}", reservation.dossier);
    }

    [Fact]
    public async Task Creer_HeureAuFormatHHmm_EstParseeCorrectement()
    {
        // Le bug corrige plus tot dans le projet : System.Text.Json rejetait "14:30" (sans
        // secondes) pour un vrai TimeOnly cote JSON - d'ou le passage par un string parse ici.
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete(heureDebut: "14:30"));

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.Equal(new TimeOnly(14, 30), reservation.heure_debut);
    }

    [Fact]
    public async Task Creer_AucuneReservationExistante_UtiliseLaDateDuJourCommeLot()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);
        var avant = DateTime.UtcNow;

        await controleur.Creer(Requete());

        var reservation = await contexte.Reservations.SingleAsync();
        Assert.True(reservation.date_import >= avant);
    }

    [Fact]
    public async Task Creer_DesReservationsExistent_RejointLeLotExistantAuLieuDUnNouveau()
    {
        // Le point critique : sans ca, la nouvelle reservation deviendrait "le lot le plus
        // recent" et masquerait toutes les reservations deja importees de la file du jour.
        await using var contexte = NouveauContexte();
        var lotExistant = new DateTime(2026, 11, 20, 8, 0, 0, DateTimeKind.Utc);
        contexte.Reservations.Add(new Reservation
        {
            nom_client = "Deja la",
            date_course = new DateOnly(2026, 11, 20),
            date_import = lotExistant,
            dossier = "12345",
        });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete());

        var nouvelle = await contexte.Reservations.SingleAsync(r => r.nom_client == "Test Dupont");
        Assert.Equal(lotExistant, nouvelle.date_import);
    }

    [Fact]
    public async Task Creer_NouveauNomClient_CreeUneFicheClient()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete(nomClient: "Nouveau Client", telephone: "0601020304"));

        var client = await contexte.Clients.SingleAsync();
        Assert.Equal("Nouveau Client", client.nom_client);
        Assert.Equal("0601020304", client.tel_fixe);
    }

    [Fact]
    public async Task Creer_NomClientExistantMemeCasseDifferente_MetAJourAuLieuDeDupliquer()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "test dupont", tel_fixe = "0600000000" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete(nomClient: "Test Dupont", telephone: "0611111111"));

        Assert.Equal(1, await contexte.Clients.CountAsync());
        var client = await contexte.Clients.SingleAsync();
        Assert.Equal("0611111111", client.tel_fixe);
    }

    [Fact]
    public async Task Creer_TelephoneVideSurClientExistant_NEcrasePasLeTelephoneDejaConnu()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.Add(new Client { nom_client = "Test Dupont", tel_fixe = "0600000000" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.Creer(Requete(telephone: null));

        var client = await contexte.Clients.SingleAsync();
        Assert.Equal("0600000000", client.tel_fixe);
    }
}
