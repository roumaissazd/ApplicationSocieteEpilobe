using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

// Cible les deux endpoints d'envoi d'email (notifier-chauffeur / notifier-client) : vérifie le
// contenu réellement envoyé, et que l'absence d'email (très fréquente côté client — jamais fourni
// par l'import CSV Wayplan) renvoie une erreur claire plutôt qu'un envoi silencieux vers nulle part.
public class ReservationsControllerNotifierTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private class EmailServiceFactice : IEmailService
    {
        public List<(string Destinataire, string Sujet, string CorpsHtml)> Envois { get; } = new();

        public Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml)
        {
            Envois.Add((destinataire, sujet, corpsHtml));
            return Task.CompletedTask;
        }
    }

    private static Reservation NouvelleReservation() => new()
    {
        dossier = "12345",
        nom_client = "Test Dupont",
        passagers = "Test Dupont",
        date_course = new DateOnly(2026, 12, 1),
        heure_debut = new TimeOnly(14, 30),
        prise_en_charge = "12 rue de Paris",
        destination = "5 rue de Lyon",
        statut = "Proposee",
        date_import = DateTime.UtcNow,
    };

    [Fact]
    public async Task NotifierChauffeur_SansChauffeurAffecte_RenvoieBadRequestEtNEnvoieRien()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(NouvelleReservation());
        await contexte.SaveChangesAsync();
        var reservation = await contexte.Reservations.SingleAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierChauffeur(reservation.id_reservation);

        Assert.IsType<BadRequestObjectResult>(resultat);
        Assert.Empty(email.Envois);
    }

    [Fact]
    public async Task NotifierChauffeur_DossierSansEmail_RenvoieBadRequestEtNEnvoieRien()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { id_dossier = 7, nom = "Zidane", prenom = "Karim", email = "" });
        var reservation = NouvelleReservation();
        reservation.id_dossier_final = 7;
        reservation.chauffeur_final = "Karim Zidane";
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierChauffeur(reservation.id_reservation);

        Assert.IsType<BadRequestObjectResult>(resultat);
        Assert.Empty(email.Envois);
    }

    [Fact]
    public async Task NotifierChauffeur_ChauffeurAffecteAvecEmail_EnvoieLesDetailsDeLaCourse()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { id_dossier = 7, nom = "Zidane", prenom = "Karim", email = "karim@example.fr" });
        var reservation = NouvelleReservation();
        reservation.id_dossier_final = 7;
        reservation.chauffeur_final = "Karim Zidane";
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierChauffeur(reservation.id_reservation);

        Assert.IsType<NoContentResult>(resultat);
        var envoi = Assert.Single(email.Envois);
        Assert.Equal("karim@example.fr", envoi.Destinataire);
        Assert.Contains("Test Dupont", envoi.CorpsHtml);
        Assert.Contains("12 rue de Paris", envoi.CorpsHtml);
    }

    [Fact]
    public async Task NotifierClient_SansEmailClient_RenvoieBadRequestEtNEnvoieRien()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation();
        reservation.chauffeur_final = "Karim Zidane";
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierClient(reservation.id_reservation);

        Assert.IsType<BadRequestObjectResult>(resultat);
        Assert.Empty(email.Envois);
    }

    [Fact]
    public async Task NotifierClient_SansChauffeurAffecte_RenvoieBadRequestEtNEnvoieRien()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation();
        reservation.email = "client@example.fr";
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierClient(reservation.id_reservation);

        Assert.IsType<BadRequestObjectResult>(resultat);
        Assert.Empty(email.Envois);
    }

    [Fact]
    public async Task NotifierClient_EmailEtChauffeurPresents_EnvoieLaConfirmation()
    {
        await using var contexte = NouveauContexte();
        var reservation = NouvelleReservation();
        reservation.email = "client@example.fr";
        reservation.chauffeur_final = "Karim Zidane";
        contexte.Reservations.Add(reservation);
        await contexte.SaveChangesAsync();
        var email = new EmailServiceFactice();
        var controleur = new ReservationsController(contexte, null!, null!, null!, email);

        var resultat = await controleur.NotifierClient(reservation.id_reservation);

        Assert.IsType<NoContentResult>(resultat);
        var envoi = Assert.Single(email.Envois);
        Assert.Equal("client@example.fr", envoi.Destinataire);
        Assert.Contains("Karim Zidane", envoi.CorpsHtml);
    }
}
