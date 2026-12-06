using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ChauffeurDossiersControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task GetChauffeurDossiers_SansRecherche_RenvoieTousTriesParNomPuisPrenom()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.AddRange(
            new ChauffeurDossier { nom = "Zidane", prenom = "Karim" },
            new ChauffeurDossier { nom = "Abdennour", prenom = "Walid" });
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeurDossiersController(contexte);

        var resultat = await controleur.GetChauffeurDossiers(null);

        var dossiers = Assert.IsAssignableFrom<IEnumerable<ChauffeurDossier>>(resultat.Value).ToList();
        Assert.Equal(2, dossiers.Count);
        Assert.Equal("Abdennour", dossiers[0].nom);
    }

    [Fact]
    public async Task GetChauffeurDossiers_AvecRecherche_FiltreSurNomPrenomVilleOuMatricule()
    {
        await using var contexte = NouveauContexte();
        contexte.ChauffeurDossiers.AddRange(
            new ChauffeurDossier { nom = "Abdennour", prenom = "Walid", ville = "Paris", matricule = "M1" },
            new ChauffeurDossier { nom = "Zidane", prenom = "Karim", ville = "Lyon", matricule = "M2" });
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeurDossiersController(contexte);

        var resultat = await controleur.GetChauffeurDossiers("walid");

        var dossiers = Assert.IsAssignableFrom<IEnumerable<ChauffeurDossier>>(resultat.Value).ToList();
        Assert.Single(dossiers);
        Assert.Equal("Abdennour", dossiers[0].nom);
    }

    [Fact]
    public async Task GetChauffeurDossier_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeurDossiersController(contexte);

        var resultat = await controleur.GetChauffeurDossier(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task PostChauffeurDossier_AjouteLeDossierEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeurDossiersController(contexte);
        var nouveau = new ChauffeurDossier { nom = "Nouveau", prenom = "Chauffeur" };

        await controleur.PostChauffeurDossier(nouveau);

        Assert.Equal(1, await contexte.ChauffeurDossiers.CountAsync());
    }

    [Fact]
    public async Task PutChauffeurDossier_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeurDossiersController(contexte);
        var dossier = new ChauffeurDossier { id_dossier = 1, nom = "Dossier" };

        var resultat = await controleur.PutChauffeurDossier(2, dossier);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteChauffeurDossier_IdExistant_SupprimeLeDossier()
    {
        await using var contexte = NouveauContexte();
        var dossier = new ChauffeurDossier { nom = "A supprimer" };
        contexte.ChauffeurDossiers.Add(dossier);
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeurDossiersController(contexte);

        await controleur.DeleteChauffeurDossier(dossier.id_dossier);

        Assert.Equal(0, await contexte.ChauffeurDossiers.CountAsync());
    }

    [Fact]
    public async Task DeleteChauffeurDossier_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeurDossiersController(contexte);

        var resultat = await controleur.DeleteChauffeurDossier(999);

        Assert.IsType<NotFoundResult>(resultat);
    }
}
