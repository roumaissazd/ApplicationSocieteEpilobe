using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Gestion des comptes/rôles — réservée à l'Admin. N'apparaît que pour lui côté frontend,
    // mais protégée aussi côté serveur (ce qui compte vraiment).
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin")]
    public class UsersController : ControllerBase
    {
        private static readonly string[] RolesValides = { "Admin", "Planificateur", "Visiteur", "EnAttente" };

        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environnement;

        public UsersController(AppDbContext context, IWebHostEnvironment environnement)
        {
            _context = context;
            _environnement = environnement;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<UtilisateurDto>>> GetUsers()
        {
            var utilisateurs = await _context.Utilisateurs
                .OrderBy(u => u.role == "EnAttente" ? 0 : 1)
                .ThenBy(u => u.nom)
                .Select(u => new UtilisateurDto(u.id_utilisateur, u.nom, u.email, u.role, u.date_creation))
                .ToListAsync();

            return Ok(utilisateurs);
        }

        [HttpPut("{id:int}/role")]
        public async Task<IActionResult> UpdateRole(int id, UpdateRoleRequest request)
        {
            if (!RolesValides.Contains(request.Role))
            {
                return BadRequest(new { message = $"Rôle invalide. Valeurs possibles : {string.Join(", ", RolesValides)}." });
            }

            var idUtilisateurCourant = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("sub")
                ?? "0");

            if (id == idUtilisateurCourant)
            {
                return BadRequest(new { message = "Tu ne peux pas modifier ton propre rôle." });
            }

            var utilisateur = await _context.Utilisateurs.FindAsync(id);
            if (utilisateur == null) return NotFound();

            utilisateur.role = request.Role;
            await _context.SaveChangesAsync();

            return Ok(new UtilisateurDto(utilisateur.id_utilisateur, utilisateur.nom, utilisateur.email, utilisateur.role, utilisateur.date_creation));
        }

        [HttpPut("{id:int}/reset-password")]
        public async Task<IActionResult> ResetPassword(int id, ResetPasswordRequest request)
        {
            if (!PasswordPolicy.EstValide(request.NouveauMotDePasse))
            {
                return BadRequest(new { message = PasswordPolicy.MessageErreur });
            }

            var utilisateur = await _context.Utilisateurs.FindAsync(id);
            if (utilisateur == null) return NotFound();

            utilisateur.mot_de_passe_hash = BCrypt.Net.BCrypt.HashPassword(request.NouveauMotDePasse);
            await _context.SaveChangesAsync();

            return Ok(new { message = $"Mot de passe réinitialisé pour {utilisateur.nom}." });
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteUser(int id)
        {
            var idUtilisateurCourant = int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("sub")
                ?? "0");

            if (id == idUtilisateurCourant)
            {
                return BadRequest(new { message = "Tu ne peux pas supprimer ton propre compte." });
            }

            var utilisateur = await _context.Utilisateurs.FindAsync(id);
            if (utilisateur == null) return NotFound();

            _context.Utilisateurs.Remove(utilisateur);
            await _context.SaveChangesAsync();

            // Les lignes db_utilisateur_visage partent en cascade ; on efface aussi les fichiers (biométrie).
            VisageStockage.SupprimerDossier(_environnement, id);
            return NoContent();
        }
    }
}
