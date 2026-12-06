using System.Security.Claims;
using EpilobeAI.Api.Controllers;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;

namespace EpilobeAI.Api.Tests;

public class UsersControllerTests
{
    private static AppDbContext NouveauContexte()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .Options;
        return new AppDbContext(options);
    }

    private sealed class EnvironnementFactice : IWebHostEnvironment
    {
        public string ContentRootPath { get; set; } = Path.Combine(Path.GetTempPath(), $"users-{Guid.NewGuid()}");
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private static UsersController NouveauControleur(AppDbContext contexte, IWebHostEnvironment? environnement = null, int idUtilisateurCourant = 1)
    {
        var controleur = new UsersController(contexte, environnement ?? new EnvironnementFactice());
        controleur.ControllerContext = new ControllerContext
        {
            HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim(ClaimTypes.NameIdentifier, idUtilisateurCourant.ToString()) })),
            },
        };
        return controleur;
    }

    private const string MotDePasseValide = "Abcdef1*";

    [Fact]
    public async Task GetUsers_TrieLesEnAttenteEnPremierPuisParNomAlphabetique()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 1, nom = "Zidane", email = "z@test.fr", role = "Admin" });
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "Martin", email = "m@test.fr", role = "EnAttente" });
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 3, nom = "Amir", email = "a@test.fr", role = "Planificateur" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.GetUsers();

        var ok = Assert.IsType<OkObjectResult>(resultat.Result);
        var utilisateurs = Assert.IsAssignableFrom<IEnumerable<UtilisateurDto>>(ok.Value).ToList();
        Assert.Equal(new[] { "Martin", "Amir", "Zidane" }, utilisateurs.Select(u => u.Nom));
    }

    [Fact]
    public async Task UpdateRole_RoleInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.UpdateRole(2, new UpdateRoleRequest("SuperAdmin"));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task UpdateRole_PropreCompte_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.UpdateRole(1, new UpdateRoleRequest("Admin"));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task UpdateRole_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.UpdateRole(999, new UpdateRoleRequest("Admin"));

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task UpdateRole_Valide_MetAJourLeRole()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "Karim", email = "karim@test.fr", role = "EnAttente" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.UpdateRole(2, new UpdateRoleRequest("Planificateur"));

        var ok = Assert.IsType<OkObjectResult>(resultat);
        var dto = Assert.IsType<UtilisateurDto>(ok.Value);
        Assert.Equal("Planificateur", dto.Role);
        Assert.Equal("Planificateur", (await contexte.Utilisateurs.FindAsync(2))!.role);
    }

    [Fact]
    public async Task ResetPassword_MotDePasseInvalide_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ResetPassword(2, new ResetPasswordRequest("faible"));

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task ResetPassword_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ResetPassword(999, new ResetPasswordRequest(MotDePasseValide));

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task ResetPassword_Valide_MetAJourLeHash()
    {
        await using var contexte = NouveauContexte();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "Karim", email = "karim@test.fr", mot_de_passe_hash = "ancien" });
        await contexte.SaveChangesAsync();
        var controleur = NouveauControleur(contexte);

        var resultat = await controleur.ResetPassword(2, new ResetPasswordRequest(MotDePasseValide));

        Assert.IsType<OkObjectResult>(resultat);
        var utilisateur = await contexte.Utilisateurs.FindAsync(2);
        Assert.True(BCrypt.Net.BCrypt.Verify(MotDePasseValide, utilisateur!.mot_de_passe_hash));
    }

    [Fact]
    public async Task DeleteUser_PropreCompte_RenvoieBadRequest()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.DeleteUser(1);

        Assert.IsType<BadRequestObjectResult>(resultat);
    }

    [Fact]
    public async Task DeleteUser_UtilisateurInexistant_RenvoieNotFound()
    {
        await using var contexte = NouveauContexte();
        var controleur = NouveauControleur(contexte, idUtilisateurCourant: 1);

        var resultat = await controleur.DeleteUser(999);

        Assert.IsType<NotFoundResult>(resultat);
    }

    [Fact]
    public async Task DeleteUser_Valide_SupprimeEtEffaceLeDossierDePhotos()
    {
        await using var contexte = NouveauContexte();
        var environnement = new EnvironnementFactice();
        contexte.Utilisateurs.Add(new Utilisateur { id_utilisateur = 2, nom = "Karim", email = "karim@test.fr" });
        await contexte.SaveChangesAsync();
        Directory.CreateDirectory(VisageStockage.Dossier(environnement, 2));
        var controleur = NouveauControleur(contexte, environnement, idUtilisateurCourant: 1);

        var resultat = await controleur.DeleteUser(2);

        Assert.IsType<NoContentResult>(resultat);
        Assert.Equal(0, await contexte.Utilisateurs.CountAsync());
        Assert.False(Directory.Exists(VisageStockage.Dossier(environnement, 2)));
    }
}
