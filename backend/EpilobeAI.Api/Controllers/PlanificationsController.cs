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
    public class PlanificationsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PlanificationsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Planification>>> GetPlanifications([FromQuery] int? id_planif)
        {
            var query = _context.Planifications.AsQueryable();
            if (id_planif is not null)
            {
                query = query.Where(p => p.id_planif == id_planif);
            }
            return await query.OrderBy(p => p.heur_deb_course).ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Planification>> GetPlanification(int id)
        {
            var planification = await _context.Planifications.FindAsync(id);
            if (planification == null) return NotFound();
            return planification;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Planification>> PostPlanification(Planification planification)
        {
            _context.Planifications.Add(planification);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetPlanification), new { id = planification.id_planification }, planification);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutPlanification(int id, Planification planification)
        {
            if (id != planification.id_planification) return BadRequest();

            _context.Entry(planification).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        // Affecter / désaffecter un chauffeur à une course planifiée — équivalent simplifié
        // de Affect_chauff / Desaffecter dans EpitTrack, sans le verrou OR-Tools (étape 2).
        [HttpPost("{id}/affecter/{idChauffeur}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> AffecterChauffeur(int id, int idChauffeur)
        {
            var planification = await _context.Planifications.FindAsync(id);
            if (planification == null) return NotFound();

            var chauffeur = await _context.Chauffeurs.FindAsync(idChauffeur);
            if (chauffeur == null) return NotFound("Chauffeur introuvable.");

            planification.id_chauff = idChauffeur;
            planification.id_chauff_p = idChauffeur;
            planification.nom_chauff = chauffeur.nom_chauff;
            planification.prenom_chauff = chauffeur.prenom_chauff;

            await _context.SaveChangesAsync();
            return Ok(planification);
        }

        [HttpPost("{id}/desaffecter")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DesaffecterChauffeur(int id)
        {
            var planification = await _context.Planifications.FindAsync(id);
            if (planification == null) return NotFound();

            planification.id_chauff = 0;
            planification.id_chauff_p = 0;
            planification.nom_chauff = string.Empty;
            planification.prenom_chauff = string.Empty;

            await _context.SaveChangesAsync();
            return Ok(planification);
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeletePlanification(int id)
        {
            var planification = await _context.Planifications.FindAsync(id);
            if (planification == null) return NotFound();

            _context.Planifications.Remove(planification);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
