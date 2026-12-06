using EpilobeAI.Api.Services;
using Microsoft.Extensions.Configuration;

namespace EpilobeAI.Api.Tests;

public class EmpreinteProtectionTests
{
    // Clé AES-256 (32 octets) quelconque, générée une fois pour les tests — jamais une vraie clé de prod.
    private const string CleBase64 = "3q2+796tvu/erb7v3q2+796tvu/erb7v3q2+796tvu8=";

    private static EmpreinteProtection NouvelleProtection(string? cleBase64 = CleBase64)
    {
        var donnees = cleBase64 is null
            ? new Dictionary<string, string?>()
            : new Dictionary<string, string?> { ["FaceId:EncryptionKey"] = cleBase64 };
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(donnees).Build();
        return new EmpreinteProtection(configuration);
    }

    [Fact]
    public void Constructeur_CleManquante_LeveInvalidOperationException()
    {
        Assert.Throws<InvalidOperationException>(() => NouvelleProtection(null));
    }

    [Fact]
    public void Constructeur_CleDeLongueurIncorrecte_LeveInvalidOperationException()
    {
        var cleTropCourte = Convert.ToBase64String(new byte[16]);

        Assert.Throws<InvalidOperationException>(() => NouvelleProtection(cleTropCourte));
    }

    [Fact]
    public void ProtegerPuisReveler_MemeUtilisateur_RedonneLEmpreinteOriginale()
    {
        var protection = NouvelleProtection();
        var empreinte = new float[] { 0.1f, -0.2f, 0.3f, 1.5f, -3.75f };

        var protegee = protection.Proteger(empreinte, 1);
        var revelee = protection.Reveler(protegee, 1);

        Assert.Equal(empreinte, revelee);
    }

    [Fact]
    public void Proteger_MemeEmpreinte_ProduitUnChiffreDifferentAChaqueFois()
    {
        var protection = NouvelleProtection();
        var empreinte = new float[] { 1, 2, 3 };

        var premiere = protection.Proteger(empreinte, 1);
        var seconde = protection.Proteger(empreinte, 1);

        Assert.NotEqual(premiere, seconde);
    }

    [Fact]
    public void Reveler_AvecUnAutreIdUtilisateur_EchoueCarLesDonneesAssocieesDifferent()
    {
        var protection = NouvelleProtection();
        var protegee = protection.Proteger(new float[] { 1, 2, 3 }, 1);

        Assert.ThrowsAny<Exception>(() => protection.Reveler(protegee, 2));
    }

    [Fact]
    public void Reveler_DonneesAlterees_EchoueCarLEtiquetteDAuthentificationNeCorrespondPlus()
    {
        var protection = NouvelleProtection();
        var protegee = protection.Proteger(new float[] { 1, 2, 3 }, 1);
        protegee[^1] ^= 0xFF;

        Assert.ThrowsAny<Exception>(() => protection.Reveler(protegee, 1));
    }
}
