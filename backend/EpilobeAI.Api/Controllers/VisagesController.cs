using System.Security.Claims;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Photos de visage de l'utilisateur connecté, pour la future reconnaissance faciale (Face ID).
    // Chacun ne voit et ne gère que SES photos (aucun accès Admin : donnée biométrique).
    [Route("api/Profil/visages")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur,Visiteur")]
    public class VisagesController : ControllerBase
    {
        public const int NombreMaxPhotos = 5;
        private const long TailleMaxPhoto = 3 * 1024 * 1024; // 3 Mo
        private const double SimilariteMinimaleEntrePhotos = 0.25;

        private readonly AppDbContext _context;
        private readonly IWebHostEnvironment _environnement;
        private readonly IFaceIdService _faceId;
        private readonly IEmpreinteProtection _protection;
        private readonly int _photosMinimum;

        public VisagesController(
            AppDbContext context,
            IWebHostEnvironment environnement,
            IFaceIdService faceId,
            IEmpreinteProtection protection,
            IConfiguration configuration)
        {
            _context = context;
            _environnement = environnement;
            _faceId = faceId;
            _protection = protection;
            _photosMinimum = configuration.GetValue("FaceId:PhotosMinimum", 3);
        }

        private int IdUtilisateurCourant() =>
            int.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.FindFirstValue("sub") ?? "0");

        // GET /api/Profil/visages
        [HttpGet]
        public async Task<ActionResult<VisagesDto>> Lister()
        {
            var id = IdUtilisateurCourant();
            var lignes = await _context.VisagesUtilisateurs
                .Where(v => v.id_utilisateur == id)
                .OrderBy(v => v.date_creation)
                .Select(v => new { v.id_visage, v.date_creation, v.pose, AEmpreinte = v.empreinte != null })
                .ToListAsync();

            var photos = lignes.Select(l => new VisageDto(l.id_visage, l.date_creation, l.pose)).ToList();
            var utilisables = lignes.Count(l => l.AEmpreinte);

            // Face ID débloqué à partir de N photos réellement exploitables par l'IA.
            return new VisagesDto(photos, NombreMaxPhotos, _photosMinimum, utilisables >= _photosMinimum, PoseVisage.Etapes);
        }

        // POST /api/Profil/visages  (multipart : « photo » + « consentement=true » + « etape » facultative)
        // `etape` (face, gauche, droite, haut, bas) = enregistrement guidé : l'IA vérifie que la tête est bien
        // dans la pose demandée et que la photo ressemble aux précédentes (une seule personne par compte).
        [HttpPost]
        [RequestSizeLimit(TailleMaxPhoto + 64 * 1024)]
        public async Task<ActionResult<VisageDto>> Ajouter(IFormFile? photo, [FromForm] bool consentement, [FromForm] string? etape)
        {
            etape = string.IsNullOrWhiteSpace(etape) ? null : etape.Trim().ToLowerInvariant();
            if (!PoseVisage.EstValide(etape))
            {
                return BadRequest(new { message = "Étape inconnue." });
            }

            if (!consentement)
            {
                return BadRequest(new { message = "Ton consentement est nécessaire pour enregistrer des photos de visage." });
            }

            if (photo is null || photo.Length == 0)
            {
                return BadRequest(new { message = "Aucune photo reçue." });
            }

            if (photo.Length > TailleMaxPhoto)
            {
                return BadRequest(new { message = "La photo ne doit pas dépasser 3 Mo." });
            }

            var id = IdUtilisateurCourant();
            var existantes = await _context.VisagesUtilisateurs.Where(v => v.id_utilisateur == id).ToListAsync();

            // Refaire une étape déjà réussie remplace l'ancienne photo (elle ne compte donc pas dans la limite).
            var aRemplacer = etape is null ? null : existantes.FirstOrDefault(v => v.pose == etape);
            var nombre = existantes.Count - (aRemplacer is null ? 0 : 1);
            if (nombre >= NombreMaxPhotos)
            {
                return BadRequest(new { message = $"Tu as déjà {NombreMaxPhotos} photos : supprime-en une pour en ajouter une autre." });
            }

            // On lit le fichier en mémoire (≤ 3 Mo) pour en vérifier le vrai format avant de l'écrire.
            using var memoire = new MemoryStream();
            await photo.CopyToAsync(memoire);
            var octets = memoire.ToArray();

            var format = VisageStockage.DetecterFormat(octets);
            if (format is null)
            {
                return BadRequest(new { message = "Formats acceptés : JPG, PNG, WEBP." });
            }

            // L'IA doit trouver UN visage net : sinon la photo serait inutilisable pour le Face ID, on la refuse
            // tout de suite avec la raison (flou, plusieurs visages...) plutôt que de la stocker pour rien.
            EmpreinteCalculee calcul;
            try
            {
                calcul = await _faceId.CalculerEmpreinteAsync(octets);
            }
            catch (FaceIdException ex)
            {
                return UnprocessableEntity(new { message = ex.Message, code = ex.Code });
            }
            catch (FaceIdIndisponibleException)
            {
                return StatusCode(503, new { message = "Le service de reconnaissance faciale est indisponible, réessaie plus tard." });
            }

            // La tête est-elle dans la pose demandée ? (référence haut/bas = pitch de la photo « de face »)
            if (etape is not null)
            {
                var pitchDeFace = existantes.FirstOrDefault(v => v.pose == PoseVisage.Face && v.id_visage != aRemplacer?.id_visage)?.pitch;
                var consigne = PoseVisage.Verifier(etape, calcul.Yaw, calcul.Pitch, pitchDeFace);
                if (consigne is not null)
                {
                    return UnprocessableEntity(new { message = consigne, code = "pose_incorrecte" });
                }
            }

            // Même personne que les photos déjà enregistrées ? Seuil bas : un visage de profil ressemble moins à
            // celui de face, mais deux personnes différentes restent très en dessous (≈ 0,0 à 0,15).
            var autres = existantes.Where(v => v.empreinte != null && v.id_visage != aRemplacer?.id_visage).ToList();
            if (autres.Count > 0)
            {
                var meilleure = autres
                    .Select(v => Similarite(calcul.Empreinte, _protection.Reveler(v.empreinte!, id)))
                    .Max();
                if (meilleure < SimilariteMinimaleEntrePhotos)
                {
                    return UnprocessableEntity(new
                    {
                        message = "Cette photo ne ressemble pas à tes photos précédentes : une seule personne par compte.",
                        code = "autre_personne",
                    });
                }
            }

            if (aRemplacer is not null)
            {
                var ancien = Path.Combine(VisageStockage.Dossier(_environnement, id), aRemplacer.fichier);
                if (System.IO.File.Exists(ancien)) System.IO.File.Delete(ancien);
                _context.VisagesUtilisateurs.Remove(aRemplacer);
            }

            var dossier = VisageStockage.Dossier(_environnement, id);
            Directory.CreateDirectory(dossier);
            var nomFichier = $"{Guid.NewGuid():N}{format.Value.Extension}";
            await System.IO.File.WriteAllBytesAsync(Path.Combine(dossier, nomFichier), octets);

            var maintenant = DateTime.UtcNow;
            var visage = new VisageUtilisateur
            {
                id_utilisateur = id,
                fichier = nomFichier,
                content_type = format.Value.ContentType,
                empreinte = _protection.Proteger(calcul.Empreinte, id),
                modele_empreinte = calcul.Modele,
                pose = etape,
                yaw = (float)calcul.Yaw,
                pitch = (float)calcul.Pitch,
                date_creation = maintenant,
                date_consentement = maintenant,
            };
            _context.VisagesUtilisateurs.Add(visage);
            await _context.SaveChangesAsync();

            return Ok(new VisageDto(visage.id_visage, visage.date_creation, visage.pose));
        }

        // GET /api/Profil/visages/{id}/image — réservé au propriétaire (le navigateur la récupère avec son
        // jeton puis l'affiche : un <img src> direct ne pourrait pas envoyer l'en-tête Authorization).
        [HttpGet("{id:int}/image")]
        public async Task<IActionResult> Image(int id)
        {
            var visage = await TrouverMonVisage(id);
            if (visage is null) return NotFound();

            var chemin = Path.Combine(VisageStockage.Dossier(_environnement, visage.id_utilisateur), visage.fichier);
            if (!System.IO.File.Exists(chemin)) return NotFound();

            Response.Headers.CacheControl = "private, no-store";
            return PhysicalFile(chemin, visage.content_type);
        }

        // DELETE /api/Profil/visages/{id}
        [HttpDelete("{id:int}")]
        public async Task<IActionResult> Supprimer(int id)
        {
            var visage = await TrouverMonVisage(id);
            if (visage is null) return NotFound();

            var chemin = Path.Combine(VisageStockage.Dossier(_environnement, visage.id_utilisateur), visage.fichier);
            if (System.IO.File.Exists(chemin)) System.IO.File.Delete(chemin);

            _context.VisagesUtilisateurs.Remove(visage);
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // DELETE /api/Profil/visages — retire le consentement : toutes les photos sont effacées (base + disque).
        [HttpDelete]
        public async Task<IActionResult> SupprimerTout()
        {
            var id = IdUtilisateurCourant();
            await _context.VisagesUtilisateurs.Where(v => v.id_utilisateur == id).ExecuteDeleteAsync();
            VisageStockage.SupprimerDossier(_environnement, id);
            return NoContent();
        }

        // Empreintes normalisées (norme 1) : la similarité cosinus est leur produit scalaire.
        private static double Similarite(float[] a, float[] b)
        {
            double somme = 0;
            for (var i = 0; i < a.Length && i < b.Length; i++) somme += a[i] * b[i];
            return somme;
        }

        private Task<VisageUtilisateur?> TrouverMonVisage(int id)
        {
            var idUtilisateur = IdUtilisateurCourant();
            return _context.VisagesUtilisateurs
                .FirstOrDefaultAsync(v => v.id_visage == id && v.id_utilisateur == idUtilisateur);
        }
    }

    // `Pose` : étape guidée de la photo (face, gauche, droite, haut, bas) ou null pour un ajout libre.
    public record VisageDto(int Id, DateTime DateCreation, string? Pose);

    // `FaceIdActif` : assez de photos exploitables pour se connecter par le visage (`Minimum` à atteindre).
    public record VisagesDto(List<VisageDto> Photos, int Maximum, int Minimum, bool FaceIdActif, string[] Etapes);
}
