using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class PlanificationsControllerTests
{
    private static AppDbContext NouveauContexte(string? nom = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(nom ?? Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Planification NouvellePlanification(int id, int heureDebut = 900, int idPlanif = 1) => new()
    {
        id_planification = id,
        id_planif = idPlanif,
        heur_deb_course = heureDebut,
        nom_passagers = "Dupont",
        adr_depart = "A",
        adr_arrivee = "B",
    };

    [Fact]
    public async Task GetPlanifications_SansFiltre_RenvoieTrieesParHeureDebut()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1, heureDebut: 1400));
        contexte.Planifications.Add(NouvellePlanification(2, heureDebut: 900));
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.GetPlanifications(null);

        Assert.Equal(new[] { 2, 1 }, resultat.Value!.Select(p => p.id_planification));
    }

    [Fact]
    public async Task GetPlanifications_AvecFiltreIdPlanif_NeRenvoieQueCeluiLa()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1, idPlanif: 10));
        contexte.Planifications.Add(NouvellePlanification(2, idPlanif: 20));
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.GetPlanifications(20);

        var liste = resultat.Value!.ToList();
        Assert.Single(liste);
        Assert.Equal(2, liste[0].id_planification);
    }

    [Fact]
    public async Task GetPlanification_Inexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.GetPlanification(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetPlanification_Existante_LaRenvoie()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1));
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.GetPlanification(1);

        Assert.Equal("Dupont", resultat.Value!.nom_passagers);
    }

    [Fact]
    public async Task PostPlanification_AjouteEtRenvoieCreatedAtAction()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.PostPlanification(NouvellePlanification(1));

        Assert.IsType<CreatedAtActionResult>(resultat.Result);
        Assert.Equal(1, await contexte.Planifications.CountAsync());
    }

    [Fact]
    public async Task PutPlanification_IdNeCorrespondPas_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.PutPlanification(1, NouvellePlanification(2));

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task PutPlanification_Valide_MetAJourLesChamps()
    {
        var nomBase = Guid.NewGuid().ToString();
        await using var contexteArrange = NouveauContexte(nomBase);
        contexteArrange.Planifications.Add(NouvellePlanification(1, heureDebut: 900));
        await contexteArrange.SaveChangesAsync();

        await using var contexteAct = NouveauContexte(nomBase);
        var controleur = new PlanificationsController(contexteAct);
        var resultat = await controleur.PutPlanification(1, NouvellePlanification(1, heureDebut: 1000));

        Assert.IsType<NoContentResult>(resultat);
        await using var contexteVerif = NouveauContexte(nomBase);
        var relue = await contexteVerif.Planifications.FindAsync(1);
        Assert.Equal(1000, relue!.heur_deb_course);
    }

    [Fact]
    public async Task AffecterChauffeur_PlanificationInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        contexte.Chauffeurs.Add(new Chauffeur { id_chauff = 5, nom_chauff = "Zidane", prenom_chauff = "Karim", cp_chauff = 75000, nbh_chauff = 35, hdispo_chauff = 35, ca_ht_chauff = 0 });
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.AffecterChauffeur(999, 5);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task AffecterChauffeur_ChauffeurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1));
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.AffecterChauffeur(1, 999);

        Assert.IsType<NotFoundObjectResult>(resultat);
    }

    [Fact]
    public async Task AffecterChauffeur_Valide_MetAJourLesChampsChauffeur()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1));
        contexte.Chauffeurs.Add(new Chauffeur { id_chauff = 5, nom_chauff = "Zidane", prenom_chauff = "Karim", cp_chauff = 75000, nbh_chauff = 35, hdispo_chauff = 35, ca_ht_chauff = 0 });
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.AffecterChauffeur(1, 5);

        var ok = Assert.IsType<OkObjectResult>(resultat);
        var planification = Assert.IsType<Planification>(ok.Value);
        Assert.Equal(5, planification.id_chauff);
        Assert.Equal(5, planification.id_chauff_p);
        Assert.Equal("Zidane", planification.nom_chauff);
        Assert.Equal("Karim", planification.prenom_chauff);
    }

    [Fact]
    public async Task DesaffecterChauffeur_PlanificationInexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.DesaffecterChauffeur(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DesaffecterChauffeur_Valide_ReinitialiseLesChampsChauffeur()
    {
        await using var contexte = NouveauContexte();
        var planification = NouvellePlanification(1);
        planification.id_chauff = 5;
        planification.id_chauff_p = 5;
        planification.nom_chauff = "Zidane";
        planification.prenom_chauff = "Karim";
        contexte.Planifications.Add(planification);
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.DesaffecterChauffeur(1);

        var ok = Assert.IsType<OkObjectResult>(resultat);
        var mise_a_jour = Assert.IsType<Planification>(ok.Value);
        Assert.Equal(0, mise_a_jour.id_chauff);
        Assert.Equal("", mise_a_jour.nom_chauff);
        Assert.Equal("", mise_a_jour.prenom_chauff);
    }

    [Fact]
    public async Task DeletePlanification_Inexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.DeletePlanification(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeletePlanification_Valide_Supprime()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifications.Add(NouvellePlanification(1));
        await contexte.SaveChangesAsync();
        var controleur = new PlanificationsController(contexte);

        var resultat = await controleur.DeletePlanification(1);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Planifications.CountAsync());
    }
}
