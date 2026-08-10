using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    [Authorize(Roles = "Admin,Planificateur,Visiteur")]
    public class ChauffeurDossiersController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ChauffeurDossiersController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<ChauffeurDossier>>> GetChauffeurDossiers([FromQuery] string? search)
        {
            var query = _context.ChauffeurDossiers.AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var terme = search.Trim().ToLower();
                query = query.Where(d =>
                    d.nom.ToLower().Contains(terme) ||
                    d.prenom.ToLower().Contains(terme) ||
                    d.ville.ToLower().Contains(terme) ||
                    d.matricule.ToLower().Contains(terme));
            }

            return await query.OrderBy(d => d.nom).ThenBy(d => d.prenom).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<ChauffeurDossier>> GetChauffeurDossier(int id)
        {
            var dossier = await _context.ChauffeurDossiers.FindAsync(id);
            if (dossier == null) return NotFound();
            return dossier;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<ChauffeurDossier>> PostChauffeurDossier(ChauffeurDossier dossier)
        {
            _context.ChauffeurDossiers.Add(dossier);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetChauffeurDossier), new { id = dossier.id_dossier }, dossier);
        }

        [HttpPut("{id:int}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutChauffeurDossier(int id, ChauffeurDossier dossier)
        {
            if (id != dossier.id_dossier) return BadRequest();

            _context.Entry(dossier).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeleteChauffeurDossier(int id)
        {
            var dossier = await _context.ChauffeurDossiers.FindAsync(id);
            if (dossier == null) return NotFound();

            _context.ChauffeurDossiers.Remove(dossier);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
