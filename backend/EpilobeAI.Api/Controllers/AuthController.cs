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

        public AuthController(AppDbContext context, IJwtTokenService jwtTokenService)
        {
            _context = context;
            _jwtTokenService = jwtTokenService;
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
    }
}
