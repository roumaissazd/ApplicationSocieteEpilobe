using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class PreplanifsControllerTests
{
    private static AppDbContext NouveauContexte(string? nom = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(nom ?? Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Preplanif NouveauPreplanif(int id, int idCourse = 1) => new()
    {
        id_preplanif = id,
        id_course = idCourse,
        date_course = new DateOnly(2026, 1, 1),
        hnum_deb_course = 900,
        hnum_fin_course = 1000,
    };

    [Fact]
    public async Task GetPreplanifs_RenvoieTout()
    {
        await using var contexte = NouveauContexte();
        contexte.Preplanifs.Add(NouveauPreplanif(1));
        contexte.Preplanifs.Add(NouveauPreplanif(2));
        await contexte.SaveChangesAsync();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.GetPreplanifs();

        Assert.Equal(2, resultat.Value!.Count());
    }

    [Fact]
    public async Task GetPreplanif_Inexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.GetPreplanif(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetPreplanif_Existant_LeRenvoie()
    {
        await using var contexte = NouveauContexte();
        contexte.Preplanifs.Add(NouveauPreplanif(1, idCourse: 42));
        await contexte.SaveChangesAsync();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.GetPreplanif(1);

        Assert.Equal(42, resultat.Value!.id_course);
    }

    [Fact]
    public async Task PostPreplanif_AjouteEtRenvoieCreatedAtAction()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.PostPreplanif(NouveauPreplanif(1));

        Assert.IsType<CreatedAtActionResult>(resultat.Result);
        Assert.Equal(1, await contexte.Preplanifs.CountAsync());
    }

    [Fact]
    public async Task PutPreplanif_IdNeCorrespondPas_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.PutPreplanif(1, NouveauPreplanif(2));

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task PutPreplanif_Valide_MetAJourLesChamps()
    {
        var nomBase = Guid.NewGuid().ToString();
        await using var contexteArrange = NouveauContexte(nomBase);
        contexteArrange.Preplanifs.Add(NouveauPreplanif(1));
        await contexteArrange.SaveChangesAsync();

        await using var contexteAct = NouveauContexte(nomBase);
        var controleur = new PreplanifsController(contexteAct);
        var miseAJour = NouveauPreplanif(1);
        miseAJour.hnum_deb_course = 1100;

        var resultat = await controleur.PutPreplanif(1, miseAJour);

        Assert.IsType<NoContentResult>(resultat);
        await using var contexteVerif = NouveauContexte(nomBase);
        var relu = await contexteVerif.Preplanifs.FindAsync(1);
        Assert.Equal(1100, relu!.hnum_deb_course);
    }

    [Fact]
    public async Task DeletePreplanif_Inexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.DeletePreplanif(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeletePreplanif_Valide_Supprime()
    {
        await using var contexte = NouveauContexte();
        contexte.Preplanifs.Add(NouveauPreplanif(1));
        await contexte.SaveChangesAsync();
        var controleur = new PreplanifsController(contexte);

        var resultat = await controleur.DeletePreplanif(1);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Preplanifs.CountAsync());
    }
}
