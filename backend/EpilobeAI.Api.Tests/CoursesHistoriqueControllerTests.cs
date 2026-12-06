using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class CoursesHistoriqueControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static CourseHistorique NouvelleCourse(
        int id, string nomClient = "ACME", string nomPassagers = "Dupont", string nomChauff = "Zidane", DateOnly? date = null) => new()
    {
        id_historique = id,
        nom_client = nomClient,
        nom_passagers = nomPassagers,
        nom_chauff = nomChauff,
        date_course = date ?? new DateOnly(2026, 1, 1),
    };

    [Fact]
    public async Task GetCoursesHistorique_SansFiltre_RenvoieTrieParDateDecroissante()
    {
        await using var contexte = NouveauContexte();
        contexte.CoursesHistorique.Add(NouvelleCourse(1, date: new DateOnly(2026, 1, 1)));
        contexte.CoursesHistorique.Add(NouvelleCourse(2, date: new DateOnly(2026, 2, 1)));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesHistoriqueController(contexte);

        var resultat = await controleur.GetCoursesHistorique(null, null, null);

        Assert.Equal(new[] { 2, 1 }, resultat.Value!.Select(c => c.id_historique));
    }

    [Fact]
    public async Task GetCoursesHistorique_AvecRecherche_FiltreSurClientPassagersOuChauffeur()
    {
        await using var contexte = NouveauContexte();
        contexte.CoursesHistorique.Add(NouvelleCourse(1, nomClient: "ACME Corp"));
        contexte.CoursesHistorique.Add(NouvelleCourse(2, nomClient: "Autre SARL"));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesHistoriqueController(contexte);

        var resultat = await controleur.GetCoursesHistorique("acme", null, null);

        var liste = resultat.Value!.ToList();
        Assert.Single(liste);
        Assert.Equal(1, liste[0].id_historique);
    }

    [Fact]
    public async Task GetCoursesHistorique_AvecPlageDeDate_NeRenvoieQueDansLaPlage()
    {
        await using var contexte = NouveauContexte();
        contexte.CoursesHistorique.Add(NouvelleCourse(1, date: new DateOnly(2026, 1, 1)));
        contexte.CoursesHistorique.Add(NouvelleCourse(2, date: new DateOnly(2026, 6, 1)));
        contexte.CoursesHistorique.Add(NouvelleCourse(3, date: new DateOnly(2026, 12, 1)));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesHistoriqueController(contexte);

        var resultat = await controleur.GetCoursesHistorique(null, new DateOnly(2026, 3, 1), new DateOnly(2026, 9, 1));

        var liste = resultat.Value!.ToList();
        Assert.Single(liste);
        Assert.Equal(2, liste[0].id_historique);
    }

    [Fact]
    public async Task GetCourseHistorique_Inexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesHistoriqueController(contexte);

        var resultat = await controleur.GetCourseHistorique(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetCourseHistorique_Existante_LaRenvoie()
    {
        await using var contexte = NouveauContexte();
        contexte.CoursesHistorique.Add(NouvelleCourse(1, nomClient: "ACME"));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesHistoriqueController(contexte);

        var resultat = await controleur.GetCourseHistorique(1);

        Assert.Equal("ACME", resultat.Value!.nom_client);
    }
}
