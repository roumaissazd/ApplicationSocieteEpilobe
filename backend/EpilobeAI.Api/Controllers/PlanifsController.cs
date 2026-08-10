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
    public class PlanifsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public PlanifsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Planif>>> GetPlanifs()
        {
            return await _context.Planifs.OrderByDescending(p => p.date_courses).ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<Planif>> GetPlanif(int id)
        {
            var planif = await _context.Planifs.FindAsync(id);
            if (planif == null) return NotFound();
            return planif;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Planif>> PostPlanif(Planif planif)
        {
            _context.Planifs.Add(planif);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetPlanif), new { id = planif.id_planif }, planif);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutPlanif(int id, Planif planif)
        {
            if (id != planif.id_planif) return BadRequest();

            _context.Entry(planif).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeletePlanif(int id)
        {
            var planif = await _context.Planifs.FindAsync(id);
            if (planif == null) return NotFound();

            _context.Planifs.Remove(planif);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
