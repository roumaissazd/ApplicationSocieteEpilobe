using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Gestion du profil du compte connecté (pas les autres comptes — voir UsersController pour l'Admin).
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class ProfilController : ControllerBase
    {
        private static readonly string[] ExtensionsAutorisees = { ".jpg", ".jpeg", ".png", ".webp" };
        private const long TailleMaxPhoto = 3 * 1024 * 1024; // 3 Mo

        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environment;

        public ProfilController(AppDbContext context, IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        private int IdUtilisateurCourant() =>
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? "0");

        private static MonProfilDto VersDto(Models.Utilisateur u) =>
            new(u.id_utilisateur, u.nom, u.email, u.role, u.adresse, u.telephone, u.photo_url, u.date_creation);

        [HttpGet]
        public async Task<ActionResult<MonProfilDto>> GetMonProfil()
        {
            var utilisateur = await _context.Utilisateurs.FindAsync(IdUtilisateurCourant());
            if (utilisateur == null) return NotFound();
            return Ok(VersDto(utilisateur));
        }

        [HttpPut]
        public async Task<ActionResult<MonProfilDto>> UpdateMonProfil(UpdateProfilRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Nom) || string.IsNullOrWhiteSpace(request.Email))
            {
                return BadRequest(new { message = "Nom et email sont requis." });
            }

            var idCourant = IdUtilisateurCourant();
            var emailNormalise = request.Email.Trim().ToLower();

            var emailPris = await _context.Utilisateurs
                .AnyAsync(u => u.id_utilisateur != idCourant && u.email.ToLower() == emailNormalise);
            if (emailPris)
            {
                return Conflict(new { message = "Un autre compte existe déjà avec cet email." });
            }

            var utilisateur = await _context.Utilisateurs.FindAsync(idCourant);
            if (utilisateur == null) return NotFound();

            utilisateur.nom = request.Nom.Trim();
            utilisateur.email = emailNormalise;
            utilisateur.adresse = string.IsNullOrWhiteSpace(request.Adresse) ? null : request.Adresse.Trim();
            utilisateur.telephone = string.IsNullOrWhiteSpace(request.Telephone) ? null : request.Telephone.Trim();

            await _context.SaveChangesAsync();
            return Ok(VersDto(utilisateur));
        }

        [HttpPut("mot-de-passe")]
        public async Task<IActionResult> ChangerMotDePasse(ChangerMotDePasseRequest request)
        {
            var utilisateur = await _context.Utilisateurs.FindAsync(IdUtilisateurCourant());
            if (utilisateur == null) return NotFound();

            if (!BCrypt.Net.BCrypt.Verify(request.MotDePasseActuel, utilisateur.mot_de_passe_hash))
            {
                return BadRequest(new { message = "Mot de passe actuel incorrect." });
            }

            if (!PasswordPolicy.EstValide(request.NouveauMotDePasse))
            {
                return BadRequest(new { message = PasswordPolicy.MessageErreur });
            }

            utilisateur.mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(request.NouveauMotDePasse);
            await _context.SaveChangesAsync();
            return Ok(new { message = "Mot de passe mis à jour." });
        }

        [HttpPost("photo")]
        public async Task<ActionResult<MonProfilDto>> UploadPhoto(IFormFile? photo)
        {
            if (photo == null || photo.Length == 0)
            {
                return BadRequest(new { message = "Aucune photo envoyée." });
            }

            if (photo.Length > TailleMaxPhoto)
            {
                return BadRequest(new { message = "La photo ne doit pas dépasser 3 Mo." });
            }

            var extension = Path.GetExtension(photo.FileName).ToLowerInvariant();
            if (!ExtensionsAutorisees.Contains(extension))
            {
                return BadRequest(new { message = "Formats acceptés : JPG, PNG, WEBP." });
            }

            var utilisateur = await _context.Utilisateurs.FindAsync(IdUtilisateurCourant());
            if (utilisateur == null) return NotFound();

            var racineWeb = string.IsNullOrEmpty(_environment.WebRootPath)
                ? Path.Combine(_environment.ContentRootPath, "wwwroot")
                : _environment.WebRootPath;
            var dossierUploads = Path.Combine(racineWeb, "uploads", "avatars");
            Directory.CreateDirectory(dossierUploads);

            var nomFichier = $"{Guid.NewGuid()}{extension}";
            var cheminComplet = Path.Combine(dossierUploads, nomFichier);

            using (var flux = new FileStream(cheminComplet, FileMode.Create))
            {
                await photo.CopyToAsync(flux);
            }

            utilisateur.photo_url = $"/uploads/avatars/{nomFichier}";
            await _context.SaveChangesAsync();

            return Ok(VersDto(utilisateur));
        }
    }
}
