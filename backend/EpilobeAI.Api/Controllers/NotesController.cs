using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Models.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Discussion interne entre Admin et Planificateur — jamais visible d'un compte en attente.
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur")]
    public class NotesController : ControllerBase
    {
        private const int LimiteMessages = 200;
        private const long TailleMaxFichier = 15 * 1024 * 1024; // 15 Mo

        private static readonly string[] ExtensionsAutorisees =
        {
            ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx", ".csv", ".txt",
        };

        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environment;

        public NotesController(AppDbContext context, IWebHostEnvironment environment)
        {
            _context = context;
            _environment = environment;
        }

        private int IdAuteurCourant() =>
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue(JwtRegisteredClaimNames.Sub) ?? "0");

        private string NomAuteurCourant() => User.FindFirstValue(ClaimTypes.Name) ?? "?";

        private string EmailAuteurCourant() =>
            User.FindFirstValue(JwtRegisteredClaimNames.Email) ?? User.FindFirstValue(ClaimTypes.Email) ?? "";

        private static NoteDto VersDto(Note n) => new(
            n.id_note, n.id_auteur, n.nom_auteur, n.email_auteur, n.contenu, n.date_creation, n.date_modification,
            n.fichier_url, n.fichier_nom, n.fichier_taille);

        [HttpGet]
        public async Task<ActionResult<IEnumerable<NoteDto>>> GetNotes()
        {
            var notes = await _context.Notes
                .OrderByDescending(n => n.date_creation)
                .Take(LimiteMessages)
                .OrderBy(n => n.date_creation)
                .ToListAsync();

            return Ok(notes.Select(VersDto));
        }

        [HttpGet("compteur")]
        public async Task<ActionResult<object>> GetCompteurNonLus()
        {
            var idCourant = IdAuteurCourant();
            var utilisateur = await _context.Utilisateurs.FindAsync(idCourant);
            var depuis = utilisateur?.notes_dernier_vu ?? DateTime.MinValue;

            var nonLus = await _context.Notes
                .CountAsync(n => n.date_creation > depuis && n.id_auteur != idCourant);

            return Ok(new { nonLus });
        }

        [HttpPost("vu")]
        public async Task<IActionResult> MarquerCommeVu()
        {
            var utilisateur = await _context.Utilisateurs.FindAsync(IdAuteurCourant());
            if (utilisateur == null) return NotFound();

            utilisateur.notes_dernier_vu = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return Ok(new { nonLus = 0 });
        }

        [HttpPost]
        public async Task<ActionResult<NoteDto>> CreateNote(CreateNoteRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.Contenu))
            {
                return BadRequest(new { message = "Le message ne peut pas être vide." });
            }

            if (request.Contenu.Length > 2000)
            {
                return BadRequest(new { message = "Le message est trop long (2000 caractères maximum)." });
            }

            var note = new Note
            {
                id_auteur = IdAuteurCourant(),
                nom_auteur = NomAuteurCourant(),
                email_auteur = EmailAuteurCourant(),
                contenu = request.Contenu.Trim(),
                date_creation = DateTime.UtcNow,
            };

            _context.Notes.Add(note);
            await _context.SaveChangesAsync();

            return Ok(VersDto(note));
        }

        [HttpPost("fichier")]
        public async Task<ActionResult<NoteDto>> CreateNoteAvecFichier(IFormFile? fichier, [FromForm] string? contenu)
        {
            if (fichier == null || fichier.Length == 0)
            {
                return BadRequest(new { message = "Aucun fichier envoyé." });
            }

            if (fichier.Length > TailleMaxFichier)
            {
                return BadRequest(new { message = "Le fichier ne doit pas dépasser 15 Mo." });
            }

            var extension = Path.GetExtension(fichier.FileName).ToLowerInvariant();
            if (!ExtensionsAutorisees.Contains(extension))
            {
                return BadRequest(new { message = "Formats acceptés : PDF, Word, Excel, PowerPoint, CSV, TXT." });
            }

            if (!string.IsNullOrWhiteSpace(contenu) && contenu.Length > 2000)
            {
                return BadRequest(new { message = "Le message est trop long (2000 caractères maximum)." });
            }

            var racineWeb = string.IsNullOrEmpty(_environment.WebRootPath)
                ? Path.Combine(_environment.ContentRootPath, "wwwroot")
                : _environment.WebRootPath;
            var dossierUploads = Path.Combine(racineWeb, "uploads", "notes");
            Directory.CreateDirectory(dossierUploads);

            var nomStocke = $"{Guid.NewGuid()}{extension}";
            var cheminComplet = Path.Combine(dossierUploads, nomStocke);

            using (var flux = new FileStream(cheminComplet, FileMode.Create))
            {
                await fichier.CopyToAsync(flux);
            }

            var note = new Note
            {
                id_auteur = IdAuteurCourant(),
                nom_auteur = NomAuteurCourant(),
                email_auteur = EmailAuteurCourant(),
                contenu = contenu?.Trim() ?? "",
                date_creation = DateTime.UtcNow,
                fichier_url = $"/uploads/notes/{nomStocke}",
                fichier_nom = fichier.FileName,
                fichier_taille = fichier.Length,
            };

            _context.Notes.Add(note);
            await _context.SaveChangesAsync();

            return Ok(VersDto(note));
        }

        [HttpPut("{id:int}")]
        public async Task<ActionResult<NoteDto>> UpdateNote(int id, UpdateNoteRequest request)
        {
            var note = await _context.Notes.FindAsync(id);
            if (note == null) return NotFound();

            // Contrairement à la suppression, la modification reste réservée à l'auteur —
            // même un Admin ne doit pas pouvoir réécrire les mots de quelqu'un d'autre.
            if (note.id_auteur != IdAuteurCourant())
            {
                return Forbid();
            }

            if (string.IsNullOrWhiteSpace(request.Contenu) && string.IsNullOrEmpty(note.fichier_url))
            {
                return BadRequest(new { message = "Le message ne peut pas être vide." });
            }

            if (!string.IsNullOrWhiteSpace(request.Contenu) && request.Contenu.Length > 2000)
            {
                return BadRequest(new { message = "Le message est trop long (2000 caractères maximum)." });
            }

            note.contenu = request.Contenu?.Trim() ?? "";
            note.date_modification = DateTime.UtcNow;
            await _context.SaveChangesAsync();

            return Ok(VersDto(note));
        }

        [HttpDelete("{id:int}")]
        public async Task<IActionResult> DeleteNote(int id)
        {
            var note = await _context.Notes.FindAsync(id);
            if (note == null) return NotFound();

            if (note.id_auteur != IdAuteurCourant() && !User.IsInRole("Admin"))
            {
                return Forbid();
            }

            if (!string.IsNullOrEmpty(note.fichier_url))
            {
                var racineWeb = string.IsNullOrEmpty(_environment.WebRootPath)
                    ? Path.Combine(_environment.ContentRootPath, "wwwroot")
                    : _environment.WebRootPath;
                var cheminFichier = Path.Combine(racineWeb, note.fichier_url.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
                if (System.IO.File.Exists(cheminFichier))
                {
                    System.IO.File.Delete(cheminFichier);
                }
            }

            _context.Notes.Remove(note);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
