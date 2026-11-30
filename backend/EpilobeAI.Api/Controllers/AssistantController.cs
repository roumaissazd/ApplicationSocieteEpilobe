using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Bulle d'assistant IA flottante, visible sur toutes les pages (voir AssistantBubble.jsx) —
    // historique de conversation privé et persistant par utilisateur (voir MessageAssistant), pour
    // permettre de vraies relances ("et pour hier ?") sans tout répéter à chaque question.
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur")]
    public class AssistantController : ControllerBase
    {
        private const int LongueurMaxMessage = 2000;

        private readonly AppDbContext _context;
        private readonly IAssistantIaService _assistantIaService;
        private readonly ILogger<AssistantController> _log;

        public AssistantController(AppDbContext context, IAssistantIaService assistantIaService, ILogger<AssistantController> log)
        {
            _context = context;
            _assistantIaService = assistantIaService;
            _log = log;
        }

        private int IdUtilisateurCourant() =>
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "0");

        private static MessageAssistantDto VersDto(MessageAssistant m) => new(m.id_message, m.role, m.contenu, m.date_creation);

        [HttpGet("conversation")]
        public async Task<ActionResult<IEnumerable<MessageAssistantDto>>> GetConversation()
        {
            var idUtilisateur = IdUtilisateurCourant();
            var messages = await _context.MessagesAssistant
                .Where(m => m.id_utilisateur == idUtilisateur)
                .OrderBy(m => m.date_creation)
                .ToListAsync();

            return Ok(messages.Select(VersDto));
        }

        [HttpPost("discuter")]
        public async Task<ActionResult<DiscuterReponseDto>> Discuter(DiscuterRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Message))
            {
                return BadRequest(new { message = "Le message ne peut pas être vide." });
            }

            if (request.Message.Length > LongueurMaxMessage)
            {
                return BadRequest(new { message = $"Le message est trop long ({LongueurMaxMessage} caractères maximum)." });
            }

            var idUtilisateur = IdUtilisateurCourant();

            var historique = await _context.MessagesAssistant
                .Where(m => m.id_utilisateur == idUtilisateur)
                .OrderBy(m => m.date_creation)
                .Select(m => new { m.role, m.contenu })
                .ToListAsync();

            var messageUtilisateur = new MessageAssistant
            {
                id_utilisateur = idUtilisateur,
                role = "user",
                contenu = request.Message.Trim(),
                date_creation = DateTime.UtcNow,
            };
            _context.MessagesAssistant.Add(messageUtilisateur);
            await _context.SaveChangesAsync();

            string reponseTexte;
            try
            {
                reponseTexte = await _assistantIaService.DiscuterAsync(
                    messageUtilisateur.contenu,
                    historique.Select(h => (h.role, h.contenu)).ToList());
            }
            catch (AssistantIndisponibleException ex)
            {
                _log.LogError(ex, "Assistant IA indisponible.");
                // La question de l'utilisateur reste enregistrée (elle a eu lieu), mais on n'invente
                // pas de réponse à persister : le frontend affiche l'erreur localement.
                return StatusCode(503, new { message = "L'assistant IA est indisponible pour le moment (service IA arrêté ou mal configuré)." });
            }

            var messageAssistant = new MessageAssistant
            {
                id_utilisateur = idUtilisateur,
                role = "assistant",
                contenu = reponseTexte,
                date_creation = DateTime.UtcNow,
            };
            _context.MessagesAssistant.Add(messageAssistant);
            await _context.SaveChangesAsync();

            return Ok(new DiscuterReponseDto(VersDto(messageUtilisateur), VersDto(messageAssistant)));
        }

        [HttpDelete("conversation")]
        public async Task<IActionResult> EffacerConversation()
        {
            var idUtilisateur = IdUtilisateurCourant();
            await _context.MessagesAssistant.Where(m => m.id_utilisateur == idUtilisateur).ExecuteDeleteAsync();
            return NoContent();
        }
    }

    public record DiscuterRequest(string Message);

    public record MessageAssistantDto(int IdMessage, string Role, string Contenu, DateTime DateCreation);

    public record DiscuterReponseDto(MessageAssistantDto MessageUtilisateur, MessageAssistantDto MessageAssistant);
}
