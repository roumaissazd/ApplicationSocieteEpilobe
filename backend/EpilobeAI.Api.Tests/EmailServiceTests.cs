using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;

namespace EpilobeAI.Api.Tests;

public class EmailServiceTests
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

    // Aucun serveur SMTP réel n'est disponible en test : seule la branche "non configuré" (aucune
    // tentative réseau, voir EmailService.EnvoyerEmailAsync) est raisonnablement testable ici.
    [Fact]
    public async Task EnvoyerEmailAsync_SmtpNonConfigure_NeTenteAucuneConnexionEtNeLeveRien()
    {
        var configuration = new ConfigurationBuilder().Build();
        var service = new EmailService(configuration, NullLogger<EmailService>.Instance, new EnvironnementFactice());

        await service.EnvoyerEmailAsync("destinataire@test.fr", "Sujet", "<p>Corps</p>");
    }
}
