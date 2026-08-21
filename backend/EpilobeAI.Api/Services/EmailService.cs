using System.Net;
using System.Net.Mail;

namespace EpilobeAI.Api.Services
{
    public interface IEmailService
    {
        Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml);
    }

    public class EmailService : IEmailService
    {
        private readonly IConfiguration _configuration;
        private readonly ILogger<EmailService> _logger;

        public EmailService(IConfiguration configuration, ILogger<EmailService> logger)
        {
            _configuration = configuration;
            _logger = logger;
        }

        public async Task EnvoyerEmailAsync(string destinataire, string sujet, string corpsHtml)
        {
            var smtp = _configuration.GetSection("Smtp");
            var host = smtp["Host"];
            var utilisateur = smtp["User"];
            var motDePasse = smtp["Password"];
            var expediteur = smtp["From"];

            if (string.IsNullOrWhiteSpace(host) || string.IsNullOrWhiteSpace(utilisateur) || string.IsNullOrWhiteSpace(motDePasse))
            {
                // Pas d'identifiants SMTP configurés (dev sans compte email réel) :
                // on journalise le contenu au lieu d'échouer, pour ne pas bloquer le développement local.
                _logger.LogWarning(
                    "SMTP non configuré — email non envoyé. Destinataire : {Destinataire}, Sujet : {Sujet}\n{Corps}",
                    destinataire, sujet, corpsHtml);
                return;
            }

            var port = int.TryParse(smtp["Port"], out var p) ? p : 587;

            using var client = new SmtpClient(host, port)
            {
                Credentials = new NetworkCredential(utilisateur, motDePasse),
                EnableSsl = true,
            };

            using var message = new MailMessage(expediteur ?? utilisateur, destinataire, sujet, corpsHtml)
            {
                IsBodyHtml = true,
            };

            await client.SendMailAsync(message);
        }
    }
}
