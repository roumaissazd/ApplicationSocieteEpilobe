using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

// Cible la validation d'une réservation (MettreAJour avec Valider=true, et ValiderJour) : doit
// faire apparaître la course dans l'Historique de planification (db_mission), jamais couvert
// jusqu'ici. Les 4 autres dépendances du contrôleur ne sont pas utilisées par ces deux actions.
public class ReservationsControllerValiderTests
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

    private static readonly DateTime LotParDefaut = DateTime.UtcNow;

    private static Reservation NouvelleReservation(string dossier = "12345", string? chauffeurFinal = "Karim Zidane", int? idDossierFinal = null, DateTime? dateImport = null) => new()
    {
        dossier = dossier,
        nom_client = "Test Dupont",
        passagers = "Test Dupont",
        date_course = new DateOnly(2026, 12, 1),
        heure_debut = new TimeOnly(14, 30),
        prise_en_charge = "12 rue de Paris",
        destination = "5 rue de Lyon",
        statut = "Proposee",
        chauffeur_final = chauffeurFinal,
        id_dossier_final = idDossierFinal,
        date_import = dateImport ?? LotParDefaut,
    };

    [Fact]
    public async Task MettreAJour_Valider_CreeUneLigneDansLHistorique()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.Add(NouvelleReservation());
        await contexte.SaveChangesAsync();
        var reservation = await contexte.Reservations.SingleAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Karim Zidane", null, true));

        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("Mission terminée", mission.statut);
        Assert.Equal("Test Dupont", mission.nom_client);
        Assert.Equal(new DateOnly(2026, 12, 1), mission.date_mission);
        Assert.Equal("12345", mission.dossier);
        Assert.Equal($"reservation:{reservation.id_reservation}", mission.source_id);
    }

    [Fact]
    public async Task MettreAJour_Valider_ResoutLeChauffeurDepuisLeDossier()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { id_dossier = 7, nom = "Zidane", prenom = "Karim", voiture = "Renault Trafic", partenaire = "Acme" });
        contexte.Reservations.Add(NouvelleReservation(idDossierFinal: 7));
        await contexte.SaveChangesAsync();
        var reservation = await contexte.Reservations.SingleAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Karim Zidane", 7, true));

        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("Karim", mission.prenom_chauffeur);
        Assert.Equal("Zidane", mission.nom_chauffeur);
        Assert.Equal("Renault Trafic", mission.voiture);
        Assert.Equal("Acme", mission.partenaire);
    }

    [Fact]
    public async Task MettreAJour_RevalideApresModification_MetAJourLaMemeLigneAuLieuDEnCreerUneSeconde()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { id_dossier = 7, nom = "Zidane", prenom = "Karim" });
        contexte.ChauffeurDossiers.Add(new ChauffeurDossier { id_dossier = 8, nom = "Abdennour", prenom = "Walid" });
        contexte.Reservations.Add(NouvelleReservation(chauffeurFinal: "Karim Zidane", idDossierFinal: 7));
        await contexte.SaveChangesAsync();
        var reservation = await contexte.Reservations.SingleAsync();
        var controleur = NouveauControleur(contexte);
        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Karim Zidane", 7, true));

        // Le planificateur rouvre (statut redevient "Proposee"), change de chauffeur, revalide.
        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Karim Zidane", 7, false));
        await controleur.MettreAJour(reservation.id_reservation, new MajReservationRequest("Walid Abdennour", 8, true));

        Assert.Equal(1, await contexte.Missions.CountAsync());
        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("Abdennour", mission.nom_chauffeur);
    }

    [Fact]
    public async Task ValiderJour_NeTraiteQueLesReservationsAvecChauffeur()
    {
        await using var contexte = NouveauContexte();
        contexte.Reservations.AddRange(
            NouvelleReservation(dossier: "avec-chauffeur", chauffeurFinal: "Karim Zidane"),
            NouvelleReservation(dossier: "sans-chauffeur", chauffeurFinal: null));
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        await controleur.ValiderJour(new DateOnly(2026, 12, 1));

        Assert.Equal(1, await contexte.Missions.CountAsync());
        var mission = await contexte.Missions.SingleAsync();
        Assert.Equal("avec-chauffeur", mission.dossier);
    }
}
