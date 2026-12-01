using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class CoursesControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Course NouvelleCourse(string? nomClient = null, string? nomPassagers = null, string? nomChauff = null, DateOnly? date = null) => new()
    {
        date_course = date ?? new DateOnly(2026, 1, 15),
        heur_deb_course = 800,
        heur_fin_course = 900,
        heur_moy_fin_course = 900,
        prix_vente_ht = 0,
        mt_tva = 0,
        prix_vente_ttc = 0,
        km_inclus = 0,
        km_moy_course = 0,
        prix_achat_ht = 0,
        no_mission = 0,
        km_deb = 0,
        km_fin = 0,
        h_deb_service = 800,
        h_fin_service = 1700,
        id_next_course = 0,
        id_chauff = 0,
        id_chauff1 = 0,
        id_chauff2 = 0,
        id_chauff3 = 0,
        ca_ht_chauff = 0,
        id_chauff_p = 0,
        nom_client = nomClient,
        nom_passagers = nomPassagers,
        nom_chauff = nomChauff,
    };

    [Fact]
    public async Task GetCourses_SansFiltre_RenvoieToutesLesCoursesTrieesParDateDesc()
    {
        await using var contexte = NouveauContexte();
        contexte.Courses.AddRange(
            NouvelleCourse(date: new DateOnly(2026, 1, 10)),
            NouvelleCourse(date: new DateOnly(2026, 1, 20)));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.GetCourses(null, null);

        var courses = Assert.IsAssignableFrom<IEnumerable<Course>>(resultat.Value).ToList();
        Assert.Equal(2, courses.Count);
        Assert.Equal(new DateOnly(2026, 1, 20), courses[0].date_course);
    }

    [Fact]
    public async Task GetCourses_AvecDate_FiltreSurLaDate()
    {
        await using var contexte = NouveauContexte();
        contexte.Courses.AddRange(
            NouvelleCourse(date: new DateOnly(2026, 1, 10)),
            NouvelleCourse(date: new DateOnly(2026, 1, 20)));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.GetCourses(new DateOnly(2026, 1, 10), null);

        var courses = Assert.IsAssignableFrom<IEnumerable<Course>>(resultat.Value).ToList();
        Assert.Single(courses);
    }

    [Fact]
    public async Task GetCourses_AvecRecherche_NeThrowPasQuandNomClientEstNull()
    {
        // Regression : nom_client/nom_passagers/nom_chauff sont nullables, la recherche ne doit
        // pas lever de NullReferenceException quand l'un d'eux est absent (voir le fix .ToLower()).
        await using var contexte = NouveauContexte();
        contexte.Courses.Add(NouvelleCourse(nomClient: null, nomPassagers: "Durand"));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.GetCourses(null, "durand");

        var courses = Assert.IsAssignableFrom<IEnumerable<Course>>(resultat.Value).ToList();
        Assert.Single(courses);
    }

    [Fact]
    public async Task GetCourse_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.GetCourse(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetCourse_IdExistant_RenvoieLaCourse()
    {
        await using var contexte = NouveauContexte();
        var course = NouvelleCourse(nomClient: "Academie de Versailles");
        contexte.Courses.Add(course);
        await contexte.SaveChangesAsync();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.GetCourse(course.id_course);

        Assert.Equal("Academie de Versailles", resultat.Value?.nom_client);
    }

    [Fact]
    public async Task PostCourse_AjouteLaCourseEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesController(contexte);

        await controleur.PostCourse(NouvelleCourse());

        Assert.Equal(1, await contexte.Courses.CountAsync());
    }

    [Fact]
    public async Task PutCourse_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesController(contexte);
        var course = NouvelleCourse();
        course.id_course = 1;

        var resultat = await controleur.PutCourse(2, course);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteCourse_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesController(contexte);

        var resultat = await controleur.DeleteCourse(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteCourse_IdExistant_SupprimeLaCourse()
    {
        await using var contexte = NouveauContexte();
        var course = NouvelleCourse();
        contexte.Courses.Add(course);
        await contexte.SaveChangesAsync();
        var controleur = new CoursesController(contexte);

        await controleur.DeleteCourse(course.id_course);

        Assert.Equal(0, await contexte.Courses.CountAsync());
    }
}
