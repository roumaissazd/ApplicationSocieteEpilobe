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
    public class ChauffeursController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ChauffeursController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Chauffeur>>> GetChauffeurs()
        {
            return await _context.Chauffeurs.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Chauffeur>> GetChauffeur(int id)
        {
            var chauffeur = await _context.Chauffeurs.FindAsync(id);
            if (chauffeur == null) return NotFound();
            return chauffeur;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Chauffeur>> PostChauffeur(Chauffeur chauffeur)
        {
            _context.Chauffeurs.Add(chauffeur);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetChauffeur), new { id = chauffeur.id_chauff }, chauffeur);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutChauffeur(int id, Chauffeur chauffeur)
        {
            if (id != chauffeur.id_chauff) return BadRequest();

            _context.Entry(chauffeur).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeleteChauffeur(int id)
        {
            var chauffeur = await _context.Chauffeurs.FindAsync(id);
            if (chauffeur == null) return NotFound();

            _context.Chauffeurs.Remove(chauffeur);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
