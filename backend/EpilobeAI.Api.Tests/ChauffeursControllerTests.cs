using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ChauffeursControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Chauffeur NouveauChauffeur(string? nom = null) => new()
    {
        nom_chauff = nom,
        cp_chauff = 75000,
        nbh_chauff = 35,
        hdispo_chauff = 35,
        ca_ht_chauff = 0,
    };

    [Fact]
    public async Task GetChauffeurs_RenvoieTousLesChauffeurs()
    {
        await using var contexte = NouveauContexte();
        contexte.Chauffeurs.AddRange(NouveauChauffeur("Zidane"), NouveauChauffeur("Abdennour"));
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeursController(contexte);

        var resultat = await controleur.GetChauffeurs();

        var chauffeurs = Assert.IsAssignableFrom<IEnumerable<Chauffeur>>(resultat.Value).ToList();
        Assert.Equal(2, chauffeurs.Count);
    }

    [Fact]
    public async Task GetChauffeur_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeursController(contexte);

        var resultat = await controleur.GetChauffeur(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetChauffeur_IdExistant_RenvoieLeChauffeur()
    {
        await using var contexte = NouveauContexte();
        var chauffeur = NouveauChauffeur("Zidane");
        contexte.Chauffeurs.Add(chauffeur);
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeursController(contexte);

        var resultat = await controleur.GetChauffeur(chauffeur.id_chauff);

        Assert.Equal("Zidane", resultat.Value?.nom_chauff);
    }

    [Fact]
    public async Task PostChauffeur_AjouteLeChauffeurEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeursController(contexte);

        await controleur.PostChauffeur(NouveauChauffeur("Nouveau"));

        Assert.Equal(1, await contexte.Chauffeurs.CountAsync());
    }

    [Fact]
    public async Task PutChauffeur_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeursController(contexte);
        var chauffeur = NouveauChauffeur("Zidane");
        chauffeur.id_chauff = 1;

        var resultat = await controleur.PutChauffeur(2, chauffeur);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteChauffeur_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ChauffeursController(contexte);

        var resultat = await controleur.DeleteChauffeur(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteChauffeur_IdExistant_SupprimeLeChauffeur()
    {
        await using var contexte = NouveauContexte();
        var chauffeur = NouveauChauffeur("A supprimer");
        contexte.Chauffeurs.Add(chauffeur);
        await contexte.SaveChangesAsync();
        var controleur = new ChauffeursController(contexte);

        await controleur.DeleteChauffeur(chauffeur.id_chauff);

        Assert.Equal(0, await contexte.Chauffeurs.CountAsync());
    }
}
