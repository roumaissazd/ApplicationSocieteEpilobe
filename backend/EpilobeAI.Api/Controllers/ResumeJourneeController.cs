using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace EpilobeAI.Api.Controllers
{
    // Résumé IA d'une journée de l'Historique de planification : aperçu dans l'application, puis
    // envoi par e-mail au compte connecté uniquement (jamais à une adresse saisie librement).
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur")]
    public class ResumeJourneeController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IResumeJourneeService _resume;
        private readonly IEmailService _email;
        private readonly ILogger<ResumeJourneeController> _log;

        public ResumeJourneeController(
            AppDbContext context, IResumeJourneeService resume, IEmailService email, ILogger<ResumeJourneeController> log)
        {
            _context = context;
            _resume = resume;
            _email = email;
            _log = log;
        }

        // POST /api/ResumeJournee/generer?date=2026-12-03
        [HttpPost("generer")]
        public async Task<ActionResult<ResumeJourneeDto>> Generer([FromQuery] DateOnly date)
        {
            return await _resume.GenererAsync(date);
        }

        // POST /api/ResumeJournee/envoyer?date=2026-12-03 : régénère le résumé côté serveur (les
        // chiffres ne viennent jamais du navigateur) et l'envoie à l'adresse du compte connecté.
        [HttpPost("envoyer")]
        public async Task<ActionResult<object>> Envoyer([FromQuery] DateOnly date)
        {
            var id = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? "0");
            var utilisateur = await _context.Utilisateurs.FindAsync(id);
            if (utilisateur is null || string.IsNullOrWhiteSpace(utilisateur.email))
            {
                return BadRequest(new { message = "Aucune adresse e-mail n'est associée à ton compte." });
            }

            var resume = await _resume.GenererAsync(date);
            try
            {
                await _email.EnvoyerEmailAsync(
                    utilisateur.email,
                    $"Résumé IA — {resume.Jour}",
                    _resume.ConstruireEmailHtml(resume));
            }
            catch (Exception ex)
            {
                _log.LogError(ex, "Envoi du résumé de la journée impossible.");
                return StatusCode(502, new { message = "L'e-mail n'a pas pu être envoyé, réessaie plus tard." });
            }

            return Ok(new { destinataire = utilisateur.email, resume });
        }
    }
}
