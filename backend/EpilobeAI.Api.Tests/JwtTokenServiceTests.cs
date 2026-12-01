using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.Extensions.Configuration;

namespace EpilobeAI.Api.Tests;

public class JwtTokenServiceTests
{
    private static IJwtTokenService CreerService()
    {
        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Jwt:Key"] = "une-cle-secrete-de-test-suffisamment-longue-123456",
                ["Jwt:Issuer"] = "EpilobeAI.Tests",
                ["Jwt:Audience"] = "EpilobeAI.Tests",
                ["Jwt:ExpireHours"] = "8",
            })
            .Build();

        return new JwtTokenService(config);
    }

    private static Utilisateur CreerUtilisateur() => new()
    {
        id_utilisateur = 42,
        nom = "Roumaissa",
        email = "roumaissa@epilobe.fr",
        role = "Admin",
        mot_de_passe_hash = "hash-non-pertinent-ici",
    };

    [Fact]
    public void GenerateToken_ContientLesClaimsDeLutilisateur()
    {
        var service = CreerService();
        var utilisateur = CreerUtilisateur();

        var token = service.GenerateToken(utilisateur);

        Assert.False(string.IsNullOrWhiteSpace(token));

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token);
        Assert.Equal("42", jwt.Claims.Single(c => c.Type == JwtRegisteredClaimNames.Sub).Value);
        Assert.Equal("roumaissa@epilobe.fr", jwt.Claims.Single(c => c.Type == JwtRegisteredClaimNames.Email).Value);
        Assert.Equal("Roumaissa", jwt.Claims.Single(c => c.Type == ClaimTypes.Name).Value);
        Assert.Equal("Admin", jwt.Claims.Single(c => c.Type == ClaimTypes.Role).Value);
    }

    [Fact]
    public void GenerateToken_ExpireDansLeFutur()
    {
        var service = CreerService();
        var token = service.GenerateToken(CreerUtilisateur());

        var jwt = new JwtSecurityTokenHandler().ReadJwtToken(token);

        Assert.True(jwt.ValidTo > DateTime.UtcNow);
        Assert.True(jwt.ValidTo <= DateTime.UtcNow.AddHours(8).AddMinutes(1));
    }
}
