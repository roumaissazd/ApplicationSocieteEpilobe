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
    public class PreplanifsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PreplanifsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Preplanif>>> GetPreplanifs()
        {
            return await _context.Preplanifs.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Preplanif>> GetPreplanif(int id)
        {
            var preplanif = await _context.Preplanifs.FindAsync(id);
            if (preplanif == null) return NotFound();
            return preplanif;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Preplanif>> PostPreplanif(Preplanif preplanif)
        {
            _context.Preplanifs.Add(preplanif);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetPreplanif), new { id = preplanif.id_preplanif }, preplanif);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutPreplanif(int id, Preplanif preplanif)
        {
            if (id != preplanif.id_preplanif) return BadRequest();

            _context.Entry(preplanif).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeletePreplanif(int id)
        {
            var preplanif = await _context.Preplanifs.FindAsync(id);
            if (preplanif == null) return NotFound();

            _context.Preplanifs.Remove(preplanif);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
