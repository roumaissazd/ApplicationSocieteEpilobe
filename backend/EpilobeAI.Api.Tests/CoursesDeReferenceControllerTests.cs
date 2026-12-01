using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class CoursesDeReferenceControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static CourseDeReference NouvelleCourseDeReference(string? nomPassagers = null) => new()
    {
        heur_deb_course_ref = 800,
        heur_fin_course_ref = 900,
        moy_km_course_ref = 0,
        prix_vente_ht_ref = 0,
        moy_h_deb_service_ref = 800,
        moy_h_fin_service_ref = 1700,
        id_chauff_1_ref = 0,
        id_chauff_2_ref = 0,
        id_chauff_3_ref = 0,
        nom_passagers_ref = nomPassagers,
    };

    [Fact]
    public async Task GetCoursesDeReference_RenvoieToutesLesCourses()
    {
        await using var contexte = NouveauContexte();
        contexte.CoursesDeReference.AddRange(
            NouvelleCourseDeReference("Durand"),
            NouvelleCourseDeReference("Martin"));
        await contexte.SaveChangesAsync();
        var controleur = new CoursesDeReferenceController(contexte);

        var resultat = await controleur.GetCoursesDeReference();

        var courses = Assert.IsAssignableFrom<IEnumerable<CourseDeReference>>(resultat.Value).ToList();
        Assert.Equal(2, courses.Count);
    }

    [Fact]
    public async Task GetCourseDeReference_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesDeReferenceController(contexte);

        var resultat = await controleur.GetCourseDeReference(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetCourseDeReference_IdExistant_RenvoieLaCourse()
    {
        await using var contexte = NouveauContexte();
        var course = NouvelleCourseDeReference("Durand");
        contexte.CoursesDeReference.Add(course);
        await contexte.SaveChangesAsync();
        var controleur = new CoursesDeReferenceController(contexte);

        var resultat = await controleur.GetCourseDeReference(course.id_course_ref);

        Assert.Equal("Durand", resultat.Value?.nom_passagers_ref);
    }

    [Fact]
    public async Task PostCourseDeReference_AjouteLaCourseEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesDeReferenceController(contexte);

        await controleur.PostCourseDeReference(NouvelleCourseDeReference());

        Assert.Equal(1, await contexte.CoursesDeReference.CountAsync());
    }

    [Fact]
    public async Task PutCourseDeReference_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesDeReferenceController(contexte);
        var course = NouvelleCourseDeReference();
        course.id_course_ref = 1;

        var resultat = await controleur.PutCourseDeReference(2, course);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteCourseDeReference_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new CoursesDeReferenceController(contexte);

        var resultat = await controleur.DeleteCourseDeReference(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteCourseDeReference_IdExistant_SupprimeLaCourse()
    {
        await using var contexte = NouveauContexte();
        var course = NouvelleCourseDeReference();
        contexte.CoursesDeReference.Add(course);
        await contexte.SaveChangesAsync();
        var controleur = new CoursesDeReferenceController(contexte);

        await controleur.DeleteCourseDeReference(course.id_course_ref);

        Assert.Equal(0, await contexte.CoursesDeReference.CountAsync());
    }
}
