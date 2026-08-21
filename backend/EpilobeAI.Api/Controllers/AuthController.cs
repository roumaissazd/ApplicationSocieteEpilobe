using System.Security.Cryptography;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _context;
        private readonly IJwtTokenService _jwtTokenService;
        private readonly IEmailService _emailService;
        private readonly IConfiguration _configuration;

        public AuthController(AppDbContext context, IJwtTokenService jwtTokenService, IEmailService emailService, IConfiguration configuration)
        {
            _context = context;
            _jwtTokenService = jwtTokenService;
            _emailService = emailService;
            _configuration = configuration;
        }

        [HttpPost("register")]
        public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Nom) || string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.MotDePasse))
            {
                return BadRequest(new { message = "Nom, email et mot de passe sont requis." });
            }

            if (!PasswordPolicy.EstValide(request.MotDePasse))
            {
                return BadRequest(new { message = PasswordPolicy.MessageErreur });
            }

            var emailNormalise = request.Email.Trim().ToLower();
            var existant = await _context.Utilisateurs.AnyAsync(u => u.email.ToLower() == emailNormalise);
            if (existant)
            {
                return Conflict(new { message = "Un compte existe déjà avec cet email." });
            }

            // Le tout premier compte du système devient automatiquement Admin (amorçage).
            // Tous les suivants restent "EnAttente" jusqu'à ce qu'un Admin leur attribue un rôle.
            var estPremierUtilisateur = !await _context.Utilisateurs.AnyAsync();

            var utilisateur = new Utilisateur
            {
                nom = request.Nom.Trim(),
                email = emailNormalise,
                mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(request.MotDePasse),
                role = estPremierUtilisateur ? "Admin" : "EnAttente",
                date_creation = DateTime.UtcNow,
            };

            _context.Utilisateurs.Add(utilisateur);
            await _context.SaveChangesAsync();

            var token = _jwtTokenService.GenerateToken(utilisateur);
            return Ok(new AuthResponse(token, utilisateur.nom, utilisateur.email, utilisateur.role));
        }

        [HttpPost("login")]
        public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
        {
            var emailNormalise = (request.Email ?? "").Trim().ToLower();
            var utilisateur = await _context.Utilisateurs.FirstOrDefaultAsync(u => u.email.ToLower() == emailNormalise);

            if (utilisateur == null || !BCrypt.Net.BCrypt.Verify(request.MotDePasse, utilisateur.mot_de_passe_hash))
            {
                return Unauthorized(new { message = "Email ou mot de passe incorrect." });
            }

            var token = _jwtTokenService.GenerateToken(utilisateur);
            return Ok(new AuthResponse(token, utilisateur.nom, utilisateur.email, utilisateur.role));
        }

        [HttpPost("mot-de-passe-oublie")]
        public async Task<IActionResult> MotDePasseOublie(MotDePasseOublieRequest request)
        {
            var emailNormalise = (request.Email ?? "").Trim().ToLower();
            var utilisateur = await _context.Utilisateurs.FirstOrDefaultAsync(u => u.email.ToLower() == emailNormalise);

            // Réponse identique que le compte existe ou non, pour ne pas révéler
            // quels emails sont enregistrés (protection contre l'énumération de comptes).
            var messageGenerique = new { message = "Si un compte existe avec cet email, un lien de réinitialisation a été envoyé." };

            if (utilisateur == null)
            {
                return Ok(messageGenerique);
            }

            utilisateur.reset_token = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32))
                .Replace('+', '-').Replace('/', '_').TrimEnd('=');
            utilisateur.reset_token_expiration = DateTime.UtcNow.AddHours(1);
            await _context.SaveChangesAsync();

            var urlFrontend = _configuration["FrontendUrl"] ?? "http://localhost:5173";
            var lien = $"{urlFrontend}/reinitialiser-mot-de-passe?token={Uri.EscapeDataString(utilisateur.reset_token)}";

            await _emailService.EnvoyerEmailAsync(
                utilisateur.email,
                "Réinitialisation de ton mot de passe EpilobeAI",
                $"""
                <p>Bonjour {utilisateur.nom},</p>
                <p>Tu as demandé la réinitialisation de ton mot de passe EpilobeAI.</p>
                <p><a href="{lien}">Clique ici pour choisir un nouveau mot de passe</a></p>
                <p>Ce lien expire dans 1 heure. Si tu n'es pas à l'origine de cette demande, ignore cet email.</p>
                """);

            return Ok(messageGenerique);
        }

        [HttpPost("reinitialiser-mot-de-passe")]
        public async Task<IActionResult> ReinitialiserMotDePasse(ReinitialiserMotDePasseRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Token))
            {
                return BadRequest(new { message = "Lien de réinitialisation invalide." });
            }

            var utilisateur = await _context.Utilisateurs.FirstOrDefaultAsync(u => u.reset_token == request.Token);

            if (utilisateur == null || utilisateur.reset_token_expiration == null || utilisateur.reset_token_expiration < DateTime.UtcNow)
            {
                return BadRequest(new { message = "Ce lien de réinitialisation est invalide ou a expiré." });
            }

            if (!PasswordPolicy.EstValide(request.NouveauMotDePasse))
            {
                return BadRequest(new { message = PasswordPolicy.MessageErreur });
            }

            utilisateur.mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(request.NouveauMotDePasse);
            utilisateur.reset_token = null;
            utilisateur.reset_token_expiration = null;
            await _context.SaveChangesAsync();

            return Ok(new { message = "Mot de passe réinitialisé avec succès." });
        }
    }
}
