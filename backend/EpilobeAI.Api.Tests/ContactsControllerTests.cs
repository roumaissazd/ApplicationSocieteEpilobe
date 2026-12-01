using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Tests;

public class ContactsControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private static Contact NouveauContact(string nom = "Dupont", string prenom = "Jean", int sourceId = 1) => new()
    {
        source_id = sourceId,
        nom = nom,
        prenom = prenom,
        nom_client = "Academie de Versailles",
        email = $"{prenom}.{nom}@example.com".ToLower(),
        fonction = "Responsable",
    };

    [Fact]
    public async Task GetContacts_SansFiltre_RenvoieTousLesContacts()
    {
        await using var contexte = NouveauContexte();
        contexte.Contacts.AddRange(NouveauContact("Dupont", "Jean", 1), NouveauContact("Martin", "Luc", 2));
        await contexte.SaveChangesAsync();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.GetContacts(null, null);

        var contacts = Assert.IsAssignableFrom<IEnumerable<Contact>>(resultat.Value).ToList();
        Assert.Equal(2, contacts.Count);
    }

    [Fact]
    public async Task GetContacts_AvecRecherche_FiltreSurNomPrenomClientEmailOuFonction()
    {
        await using var contexte = NouveauContexte();
        contexte.Contacts.AddRange(NouveauContact("Dupont", "Jean", 1), NouveauContact("Martin", "Luc", 2));
        await contexte.SaveChangesAsync();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.GetContacts("dupont", null);

        var contacts = Assert.IsAssignableFrom<IEnumerable<Contact>>(resultat.Value).ToList();
        Assert.Single(contacts);
        Assert.Equal("Dupont", contacts[0].nom);
    }

    [Fact]
    public async Task GetContacts_AvecIdClient_FiltreSurLeClient()
    {
        await using var contexte = NouveauContexte();
        var contactA = NouveauContact("Dupont", "Jean", 1);
        contactA.id_client = 5;
        var contactB = NouveauContact("Martin", "Luc", 2);
        contactB.id_client = 6;
        contexte.Contacts.AddRange(contactA, contactB);
        await contexte.SaveChangesAsync();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.GetContacts(null, 5);

        var contacts = Assert.IsAssignableFrom<IEnumerable<Contact>>(resultat.Value).ToList();
        Assert.Single(contacts);
        Assert.Equal("Dupont", contacts[0].nom);
    }

    [Fact]
    public async Task GetContact_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.GetContact(999);

        Assert.IsType<NotFoundResult>(resultat.Result);
    }

    [Fact]
    public async Task GetContact_IdExistant_RenvoieLeContact()
    {
        await using var contexte = NouveauContexte();
        var contact = NouveauContact();
        contexte.Contacts.Add(contact);
        await contexte.SaveChangesAsync();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.GetContact(contact.id_contact);

        Assert.Equal("Dupont", resultat.Value?.nom);
    }

    [Fact]
    public async Task PostContact_AjouteLeContactEnBase()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ContactsController(contexte);

        await controleur.PostContact(NouveauContact());

        Assert.Equal(1, await contexte.Contacts.CountAsync());
    }

    [Fact]
    public async Task PutContact_IdNeCorrespondPasAuCorps_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ContactsController(contexte);
        var contact = NouveauContact();
        contact.id_contact = 1;

        var resultat = await controleur.PutContact(2, contact);

        Assert.IsType<BadRequestResult>(resultat);
    }

    [Fact]
    public async Task DeleteContact_IdInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = new ContactsController(contexte);

        var resultat = await controleur.DeleteContact(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteContact_IdExistant_SupprimeLeContact()
    {
        await using var contexte = NouveauContexte();
        var contact = NouveauContact();
        contexte.Contacts.Add(contact);
        await contexte.SaveChangesAsync();
        var controleur = new ContactsController(contexte);

        await controleur.DeleteContact(contact.id_contact);

        Assert.Equal(0, await contexte.Contacts.CountAsync());
    }
}
