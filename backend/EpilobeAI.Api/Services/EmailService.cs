using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;
using MimeKit.Utils;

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
        private readonly IWebHostEnvironment _environnement;

        public EmailService(IConfiguration configuration, ILogger<EmailService> logger, IWebHostEnvironment environnement)
        {
            _configuration = configuration;
            _logger = logger;
            _environnement = environnement;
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

            var message = new MimeMessage();
            message.From.Add(MailboxAddress.Parse(expediteur ?? utilisateur));
            message.To.Add(MailboxAddress.Parse(destinataire));
            message.Subject = sujet;
            message.Body = ConstruireCorps(corpsHtml);

            using var client = new SmtpClient();
            await client.ConnectAsync(host, port, SecureSocketOptions.StartTls);
            await client.AuthenticateAsync(utilisateur, motDePasse);
            await client.SendAsync(message);
            await client.DisconnectAsync(true);

            _logger.LogInformation("Email envoyé à {Destinataire} via {Host} — Sujet : {Sujet}", destinataire, host, sujet);
        }

        // Logo intégré en pièce jointe liée (cid:) plutôt qu'en URL externe : s'affiche dans
        // l'email sans dépendre d'un hébergement public ni du blocage « images externes » de
        // certains clients mail (Outlook, Gmail...).
        private MimeEntity ConstruireCorps(string corpsHtml)
        {
            var builder = new BodyBuilder();
            var racineWeb = string.IsNullOrEmpty(_environnement.WebRootPath)
                ? Path.Combine(_environnement.ContentRootPath, "wwwroot")
                : _environnement.WebRootPath;
            var cheminLogo = Path.Combine(racineWeb, "logo-epilobe.png");

            var enteteLogo = "";
            if (File.Exists(cheminLogo))
            {
                var logo = builder.LinkedResources.Add(cheminLogo);
                logo.ContentId = MimeUtils.GenerateMessageId();
                enteteLogo = $"<img src=\"cid:{logo.ContentId}\" alt=\"EPILOBE\" height=\"48\" style=\"display:block;margin-bottom:16px;\" />";
            }

            builder.HtmlBody = $"""
                <div style="font-family: Arial, Helvetica, sans-serif; color: #1f2937; max-width: 480px;">
                    {enteteLogo}
                    {corpsHtml}
                    <p style="color:#9ca3af; font-size:12px; margin-top:24px;">EPILOBE Transport Adapté</p>
                </div>
                """;
            return builder.ToMessageBody();
        }
    }
}
