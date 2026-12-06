using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class IndisponibilitesControllerTests
{
    private static AppDbContext NouveauContexte(string? nom = null)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(nom ?? Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Indisponibilite NouvelleIndisponibilite(int id, int idChauff = 1) => new()
    {
        id_indispo = id,
        id_chauff = idChauff,
        date_deb_indispo_chauff = new DateOnly(2026, 1, 1),
        date_reprise = new DateOnly(2026, 1, 5),
        motif_indispo_chauff = "Congés",
    };

    [Fact]
    public async Task GetIndisponibilites_SansFiltre_RenvoieTout()
    {
        await using var contexte = NouveauContexte();
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(1, idChauff: 1));
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(2, idChauff: 2));
        await contexte.SaveChangesAsync();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.GetIndisponibilites(null);

        Assert.Equal(2, resultat.Value!.Count());
    }

    [Fact]
    public async Task GetIndisponibilites_AvecFiltreIdChauff_NeRenvoieQueLesSiennes()
    {
        await using var contexte = NouveauContexte();
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(1, idChauff: 1));
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(2, idChauff: 2));
        await contexte.SaveChangesAsync();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.GetIndisponibilites(2);

        var liste = resultat.Value!.ToList();
        Assert.Single(liste);
        Assert.Equal(2, liste[0].id_indispo);
    }

    [Fact]
    public async Task GetIndisponibilite_Inexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.GetIndisponibilite(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetIndisponibilite_Existante_LaRenvoie()
    {
        await using var contexte = NouveauContexte();
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(1));
        await contexte.SaveChangesAsync();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.GetIndisponibilite(1);

        Assert.Equal("Congés", resultat.Value!.motif_indispo_chauff);
    }

    [Fact]
    public async Task PostIndisponibilite_AjouteEtRenvoieCreatedAtAction()
    {
        await using var contexte = NouveauContexte();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.PostIndisponibilite(NouvelleIndisponibilite(1));

        Assert.IsType<CreatedAtActionResult>(resultat.Result);
        Assert.Equal(1, await contexte.Indisponibilites.CountAsync());
    }

    [Fact]
    public async Task PutIndisponibilite_IdNeCorrespondPas_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.PutIndisponibilite(1, NouvelleIndisponibilite(2));

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task PutIndisponibilite_Valide_MetAJourLesChamps()
    {
        var nomBase = Guid.NewGuid().ToString();
        await using var contexteArrange = NouveauContexte(nomBase);
        contexteArrange.Indisponibilites.Add(NouvelleIndisponibilite(1));
        await contexteArrange.SaveChangesAsync();

        await using var contexteAct = NouveauContexte(nomBase);
        var controleur = new IndisponibilitesController(contexteAct);
        var miseAJour = NouvelleIndisponibilite(1);
        miseAJour.motif_indispo_chauff = "Maladie";

        var resultat = await controleur.PutIndisponibilite(1, miseAJour);

        Assert.IsType<NoContentResult>(resultat);
        await using var contexteVerif = NouveauContexte(nomBase);
        var relue = await contexteVerif.Indisponibilites.FindAsync(1);
        Assert.Equal("Maladie", relue!.motif_indispo_chauff);
    }

    [Fact]
    public async Task DeleteIndisponibilite_Inexistante_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.DeleteIndisponibilite(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteIndisponibilite_Valide_Supprime()
    {
        await using var contexte = NouveauContexte();
        contexte.Indisponibilites.Add(NouvelleIndisponibilite(1));
        await contexte.SaveChangesAsync();
        var controleur = new IndisponibilitesController(contexte);

        var resultat = await controleur.DeleteIndisponibilite(1);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Indisponibilites.CountAsync());
    }
}
