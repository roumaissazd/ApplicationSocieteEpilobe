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
    public class IndisponibilitesController : ControllerBase
    {
        private readonly AppDbContext _context;

        public IndisponibilitesController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Indisponibilite>>> GetIndisponibilites([FromQuery] int? id_chauff)
        {
            var query = _context.Indisponibilites.AsQueryable();
            if (id_chauff is not null)
            {
                query = query.Where(i => i.id_chauff == id_chauff);
            }
            return await query.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Indisponibilite>> GetIndisponibilite(int id)
        {
            var indisponibilite = await _context.Indisponibilites.FindAsync(id);
            if (indisponibilite == null) return NotFound();
            return indisponibilite;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Indisponibilite>> PostIndisponibilite(Indisponibilite indisponibilite)
        {
            _context.Indisponibilites.Add(indisponibilite);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetIndisponibilite), new { id = indisponibilite.id_indispo }, indisponibilite);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutIndisponibilite(int id, Indisponibilite indisponibilite)
        {
            if (id != indisponibilite.id_indispo) return BadRequest();

            _context.Entry(indisponibilite).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeleteIndisponibilite(int id)
        {
            var indisponibilite = await _context.Indisponibilites.FindAsync(id);
            if (indisponibilite == null) return NotFound();

            _context.Indisponibilites.Remove(indisponibilite);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
