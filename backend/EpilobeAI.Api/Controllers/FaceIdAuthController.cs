using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models.Auth;
using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    // Connexion par le visage : email + photo. L'email désigne UNE personne et l'IA vérifie « est-ce bien elle ? »
    // (vérification 1:1, plus sûre qu'une recherche parmi tous les comptes).
    [Route("api/Auth")]
    [ApiController]
    public class FaceIdAuthController : ControllerBase
    {
        private const long TailleMaxPhoto = 3 * 1024 * 1024;

        // Même message que le compte existe ou non, ait activé le Face ID ou non : on ne révèle rien.
        private const string MessageEchec = "Visage non reconnu, ou Face ID non activé pour ce compte.";

        private readonly AppDbContext _context;
        private readonly IJwtTokenService _jwt;
        private readonly IAuthCookieService _authCookieService;
        private readonly IFaceIdService _faceId;
        private readonly IEmpreinteProtection _protection;
        private readonly ILogger<FaceIdAuthController> _log;
        private readonly int _photosMinimum;

        public FaceIdAuthController(
            AppDbContext context,
            IJwtTokenService jwt,
            IAuthCookieService authCookieService,
            IFaceIdService faceId,
            IEmpreinteProtection protection,
            IConfiguration configuration,
            ILogger<FaceIdAuthController> log)
        {
            _context = context;
            _jwt = jwt;
            _authCookieService = authCookieService;
            _faceId = faceId;
            _protection = protection;
            _log = log;
            _photosMinimum = configuration.GetValue("FaceId:PhotosMinimum", 3);
        }

        // POST /api/Auth/login-visage  (multipart : « email » + « image »)
        [HttpPost("login-visage")]
        [RequestSizeLimit(TailleMaxPhoto + 64 * 1024)]
        public async Task<ActionResult<AuthResponse>> LoginVisage([FromForm] string? email, IFormFile? image)
        {
            if (string.IsNullOrWhiteSpace(email) || image is null || image.Length == 0)
            {
                return BadRequest(new { message = "Email et photo requis." });
            }

            if (image.Length > TailleMaxPhoto)
            {
                return BadRequest(new { message = "La photo ne doit pas dépasser 3 Mo." });
            }

            using var memoire = new MemoryStream();
            await image.CopyToAsync(memoire);
            var octets = memoire.ToArray();

            if (VisageStockage.DetecterFormat(octets) is null)
            {
                return BadRequest(new { message = "Formats acceptés : JPG, PNG, WEBP." });
            }

            var emailNormalise = email.Trim().ToLower();
            var utilisateur = await _context.Utilisateurs.FirstOrDefaultAsync(u => u.email.ToLower() == emailNormalise);

            var references = new List<float[]>();
            if (utilisateur is not null && utilisateur.role != "EnAttente")
            {
                var protegees = await _context.VisagesUtilisateurs
                    .Where(v => v.id_utilisateur == utilisateur.id_utilisateur && v.empreinte != null)
                    .Select(v => v.empreinte!)
                    .ToListAsync();

                if (protegees.Count >= _photosMinimum)
                {
                    references = protegees.Select(p => _protection.Reveler(p, utilisateur.id_utilisateur)).ToList();
                }
            }

            try
            {
                if (references.Count == 0)
                {
                    // Pas de Face ID pour ce compte : on analyse quand même la photo, pour que la réponse
                    // (erreur de photo ou échec) et le temps de traitement ne trahissent pas l'existence du compte.
                    await _faceId.CalculerEmpreinteAsync(octets);
                    _log.LogWarning("Face ID refusé : compte absent, en attente ou sans assez de photos.");
                    return Unauthorized(new { message = MessageEchec });
                }

                var verification = await _faceId.VerifierAsync(octets, references);
                if (!verification.Correspond)
                {
                    _log.LogWarning("Face ID refusé pour l'utilisateur {Id} (score {Score:F3}).",
                        utilisateur!.id_utilisateur, verification.Score);
                    return Unauthorized(new { message = MessageEchec });
                }

                _log.LogInformation("Face ID accepté pour l'utilisateur {Id} (score {Score:F3}).",
                    utilisateur!.id_utilisateur, verification.Score);
                var token = _jwt.GenerateToken(utilisateur);
                _authCookieService.Definir(Response, token);
                return Ok(new AuthResponse(utilisateur.nom, utilisateur.email, utilisateur.role));
            }
            catch (FaceIdException ex)
            {
                return UnprocessableEntity(new { message = ex.Message, code = ex.Code });
            }
            catch (FaceIdIndisponibleException)
            {
                return StatusCode(503, new { message = "Le service de reconnaissance faciale est indisponible, utilise ton mot de passe." });
            }
        }
    }
}
