using EpilobeAI.Api.Services;

namespace EpilobeAI.Api.Tests;

public class PasswordPolicyTests
{
    [Theory]
    [InlineData("Test1234*")]
    [InlineData("Azerty1@")]
    [InlineData("MotDePa9-")]
    [InlineData("Abcdef1*")] // exactement 8 caractères, tous les critères respectés
    public void EstValide_AccepteLesMotsDePasseConformes(string motDePasse)
    {
        Assert.True(PasswordPolicy.EstValide(motDePasse));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("Ab1*xy")] // trop court (6 caractères)
    [InlineData("aaaaaaaa1*")] // pas de majuscule
    [InlineData("AAAAAAAA1*")] // pas de minuscule
    [InlineData("Abcdefgh*")] // pas de chiffre
    [InlineData("Abcdefgh1")] // pas de caractère spécial
    public void EstValide_RejetteLesMotsDePasseNonConformes(string? motDePasse)
    {
        Assert.False(PasswordPolicy.EstValide(motDePasse));
    }
}
