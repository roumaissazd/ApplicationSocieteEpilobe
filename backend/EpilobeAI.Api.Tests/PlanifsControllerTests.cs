using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class PlanifsControllerTests
{
    private static AppDbContext NouveauContexte(string? nom = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(nom ?? Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Planif NouveauPlanif(int id, DateOnly? dateCourses = null) => new()
    {
        id_planif = id,
        date_planif = new DateOnly(2026, 1, 1),
        date_courses = dateCourses ?? new DateOnly(2026, 1, 2),
        lib_planif = "Planif test",
    };

    [Fact]
    public async Task GetPlanifs_RenvoieTrieParDateCoursesDecroissante()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifs.Add(NouveauPlanif(1, new DateOnly(2026, 1, 1)));
        contexte.Planifs.Add(NouveauPlanif(2, new DateOnly(2026, 2, 1)));
        await contexte.SaveChangesAsync();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.GetPlanifs();

        Assert.Equal(new[] { 2, 1 }, resultat.Value!.Select(p => p.id_planif));
    }

    [Fact]
    public async Task GetPlanif_Inexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.GetPlanif(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetPlanif_Existant_LeRenvoie()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifs.Add(NouveauPlanif(1));
        await contexte.SaveChangesAsync();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.GetPlanif(1);

        Assert.Equal("Planif test", resultat.Value!.lib_planif);
    }

    [Fact]
    public async Task PostPlanif_AjouteEtRenvoieCreatedAtAction()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.PostPlanif(NouveauPlanif(1));

        Assert.IsType<CreatedAtActionResult>(resultat.Result);
        Assert.Equal(1, await contexte.Planifs.CountAsync());
    }

    [Fact]
    public async Task PutPlanif_IdNeCorrespondPas_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.PutPlanif(1, NouveauPlanif(2));

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task PutPlanif_Valide_MetAJourLesChamps()
    {
        var nomBase = Guid.NewGuid().ToString();
        await using var contexteArrange = NouveauContexte(nomBase);
        contexteArrange.Planifs.Add(NouveauPlanif(1));
        await contexteArrange.SaveChangesAsync();

        await using var contexteAct = NouveauContexte(nomBase);
        var controleur = new PlanifsController(contexteAct);
        var miseAJour = NouveauPlanif(1);
        miseAJour.statut = "terminé";

        var resultat = await controleur.PutPlanif(1, miseAJour);

        Assert.IsType<NoContentResult>(resultat);
        await using var contexteVerif = NouveauContexte(nomBase);
        var relu = await contexteVerif.Planifs.FindAsync(1);
        Assert.Equal("terminé", relu!.statut);
    }

    [Fact]
    public async Task DeletePlanif_Inexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.DeletePlanif(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeletePlanif_Valide_Supprime()
    {
        await using var contexte = NouveauContexte();
        contexte.Planifs.Add(NouveauPlanif(1));
        await contexte.SaveChangesAsync();
        var controleur = new PlanifsController(contexte);

        var resultat = await controleur.DeletePlanif(1);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Planifs.CountAsync());
    }
}
