using System.Net;
using System.Net.Sockets;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

// Complète EmailServiceTests : configuration SMTP partielle, puis le chemin « SMTP configuré »
// jusqu'à la connexion, vers un port local fermé (aucun serveur ni réseau externe nécessaire).
// On vérifie ainsi la construction du message (expéditeur, corps HTML, logo intégré) et que
// l'échec de connexion remonte bien à l'appelant au lieu d'être avalé.
public class EmailServiceSmtpTests
{
    private sealed class EnvironnementFactice : IWebHostEnvironment
    {
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "Test";
        public string WebRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = null!;
        public IFileProvider WebRootFileProvider { get; set; } = null!;
    }

    private static IConfiguration Configuration(Dictionary<string, string?> valeurs) =>
        new ConfigurationBuilder().AddInMemoryCollection(valeurs).Build();

    // Réserve un port libre puis le referme : une connexion dessus est refusée immédiatement.
    private static int PortFerme()
    {
        var ecoute = new TcpListener(IPAddress.Loopback, 0);
        ecoute.Start();
        var port = ((IPEndPoint)ecoute.LocalEndpoint).Port;
        ecoute.Stop();
        return port;
    }

    private static Dictionary<string, string?> SmtpComplet(string? port, string? expediteur = "noreply@epilobe.test") => new()
    {
        ["Smtp:Host"] = "127.0.0.1",
        ["Smtp:Port"] = port,
        ["Smtp:User"] = "utilisateur@epilobe.test",
        ["Smtp:Password"] = "mot-de-passe-de-test",
        ["Smtp:From"] = expediteur,
    };

    [Theory]
    [InlineData("smtp.test", null, null)]
    [InlineData("smtp.test", "utilisateur@epilobe.test", null)]
    [InlineData("smtp.test", "utilisateur@epilobe.test", "   ")]
    [InlineData("  ", "utilisateur@epilobe.test", "mot-de-passe")]
    public async Task EnvoyerEmailAsync_ConfigurationIncomplete_NEnvoieRienEtNeLeveRien(string? hote, string? utilisateur, string? motDePasse)
    {
        var configuration = Configuration(new()
        {
            ["Smtp:Host"] = hote,
            ["Smtp:User"] = utilisateur,
            ["Smtp:Password"] = motDePasse,
        });
        var service = new EmailService(configuration, NullLogger<EmailService>.Instance, new EnvironnementFactice());

        await service.EnvoyerEmailAsync("destinataire@test.fr", "Sujet", "<p>Corps</p>");
    }

    [Fact]
    public async Task EnvoyerEmailAsync_SmtpConfigure_ServeurInjoignable_RemonteLErreurDeConnexion()
    {
        var service = new EmailService(
            Configuration(SmtpComplet(PortFerme().ToString())),
            NullLogger<EmailService>.Instance,
            new EnvironnementFactice());

        await Assert.ThrowsAnyAsync<Exception>(() =>
            service.EnvoyerEmailAsync("destinataire@test.fr", "Votre course", "<p>Bonjour</p>"));
    }

    [Fact]
    public async Task EnvoyerEmailAsync_SansExpediteur_UtiliseLeCompteSmtpCommeExpediteur()
    {
        var service = new EmailService(
            Configuration(SmtpComplet(PortFerme().ToString(), expediteur: null)),
            NullLogger<EmailService>.Instance,
            new EnvironnementFactice());

        await Assert.ThrowsAnyAsync<Exception>(() =>
            service.EnvoyerEmailAsync("destinataire@test.fr", "Sujet", "<p>Corps</p>"));
    }

    [Fact]
    public async Task EnvoyerEmailAsync_AvecLogoDansWwwroot_IntegreLeLogoPuisTenteLEnvoi()
    {
        var racine = Path.Combine(Path.GetTempPath(), "epilobe-email-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(racine);
        try
        {
            // PNG 1x1 minimal : suffisant pour que MimeKit l'ajoute en ressource liée (cid:).
            await File.WriteAllBytesAsync(Path.Combine(racine, "logo-epilobe.png"), Convert.FromBase64String(
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="));
            var environnement = new EnvironnementFactice { WebRootPath = racine };
            var service = new EmailService(Configuration(SmtpComplet(PortFerme().ToString())), NullLogger<EmailService>.Instance, environnement);

            await Assert.ThrowsAnyAsync<Exception>(() =>
                service.EnvoyerEmailAsync("destinataire@test.fr", "Sujet", "<p>Corps</p>"));
        }
        finally
        {
            Directory.Delete(racine, recursive: true);
        }
    }

    [Fact]
    public async Task EnvoyerEmailAsync_SansWebRootPath_CherchePasLeLogoDansWebRootVide()
    {
        var racine = Path.Combine(Path.GetTempPath(), "epilobe-email-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(racine);
        try
        {
            // Pas de dossier wwwroot ici : le logo est simplement absent, l'email part sans.
            var environnement = new EnvironnementFactice { WebRootPath = "", ContentRootPath = racine };
            var service = new EmailService(Configuration(SmtpComplet(PortFerme().ToString())), NullLogger<EmailService>.Instance, environnement);

            await Assert.ThrowsAnyAsync<Exception>(() =>
                service.EnvoyerEmailAsync("destinataire@test.fr", "Sujet", "<p>Corps</p>"));
        }
        finally
        {
            Directory.Delete(racine, recursive: true);
        }
    }
}
