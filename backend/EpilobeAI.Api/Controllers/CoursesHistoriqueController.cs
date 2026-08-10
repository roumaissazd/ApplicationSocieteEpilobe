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
    public class CoursesHistoriqueController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CoursesHistoriqueController(AppDbContext context)
        {
            _context = context;
        }

        // GET /api/CoursesHistorique?search=dupont&dateDebut=2024-01-01&dateFin=2024-12-31
        [HttpGet]
        public async Task<ActionResult<IEnumerable<CourseHistorique>>> GetCoursesHistorique(
            [FromQuery] string? search,
            [FromQuery] DateOnly? dateDebut,
            [FromQuery] DateOnly? dateFin)
        {
            var query = _context.CoursesHistorique.AsQueryable();

            if (!string.IsNullOrWhiteSpace(search))
            {
                var terme = search.Trim().ToLower();
                query = query.Where(c =>
                    c.nom_client.ToLower().Contains(terme) ||
                    c.nom_passagers.ToLower().Contains(terme) ||
                    c.nom_chauff.ToLower().Contains(terme));
            }

            if (dateDebut is not null)
            {
                query = query.Where(c => c.date_course >= dateDebut);
            }

            if (dateFin is not null)
            {
                query = query.Where(c => c.date_course <= dateFin);
            }

            return await query.OrderByDescending(c => c.date_course).Take(500).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<CourseHistorique>> GetCourseHistorique(int id)
        {
            var course = await _context.CoursesHistorique.FindAsync(id);
            if (course == null) return NotFound();
            return course;
        }
    }
}
