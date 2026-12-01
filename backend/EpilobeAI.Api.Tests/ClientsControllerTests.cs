using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ClientsControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    [Fact]
    public async Task GetClients_SansRecherche_RenvoieTousLesClientsTriesParNom()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.AddRange(
            new Client { nom_client = "Zenith Transport" },
            new Client { nom_client = "Academie de Versailles" });
        await contexte.SaveChangesAsync();
        var controleur = new ClientsController(contexte);

        var resultat = await controleur.GetClients(null);

        var clients = Assert.IsAssignableFrom<IEnumerable<Client>>(resultat.Value).ToList();
        Assert.Equal(2, clients.Count);
        Assert.Equal("Academie de Versailles", clients[0].nom_client);
    }

    [Fact]
    public async Task GetClients_AvecRecherche_FiltreSurNomCategorieOuGroupe()
    {
        await using var contexte = NouveauContexte();
        contexte.Clients.AddRange(
            new Client { nom_client = "Academie de Versailles", categorie = "Public", groupe = "" },
            new Client { nom_client = "Zenith Transport", categorie = "Prive", groupe = "" });
        await contexte.SaveChangesAsync();
        var controleur = new ClientsController(contexte);

        var resultat = await controleur.GetClients("versailles");

        var clients = Assert.IsAssignableFrom<IEnumerable<Client>>(resultat.Value).ToList();
        Assert.Single(clients);
        Assert.Equal("Academie de Versailles", clients[0].nom_client);
    }

    [Fact]
    public async Task GetClient_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ClientsController(contexte);

        var resultat = await controleur.GetClient(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetClient_IdExistant_RenvoieLeClient()
    {
        await using var contexte = NouveauContexte();
        var client = new Client { nom_client = "Academie de Versailles" };
        contexte.Clients.Add(client);
        await contexte.SaveChangesAsync();
        var controleur = new ClientsController(contexte);

        var resultat = await controleur.GetClient(client.id_client);

        Assert.Equal("Academie de Versailles", resultat.Value?.nom_client);
    }

    [Fact]
    public async Task PostClient_AjouteLeClientEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ClientsController(contexte);
        var nouveau = new Client { nom_client = "Nouveau Client" };

        await controleur.PostClient(nouveau);

        Assert.Equal(1, await contexte.Clients.CountAsync());
    }

    [Fact]
    public async Task PutClient_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ClientsController(contexte);
        var client = new Client { id_client = 1, nom_client = "Client" };

        var resultat = await controleur.PutClient(2, client);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteClient_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ClientsController(contexte);

        var resultat = await controleur.DeleteClient(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteClient_IdExistant_SupprimeLeClient()
    {
        await using var contexte = NouveauContexte();
        var client = new Client { nom_client = "A supprimer" };
        contexte.Clients.Add(client);
        await contexte.SaveChangesAsync();
        var controleur = new ClientsController(contexte);

        await controleur.DeleteClient(client.id_client);

        Assert.Equal(0, await contexte.Clients.CountAsync());
    }
}
