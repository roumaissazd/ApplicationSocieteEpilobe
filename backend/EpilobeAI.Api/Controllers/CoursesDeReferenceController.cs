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
    public class CoursesDeReferenceController : ControllerBase
    {
        private readonly AppDbContext _context;

        public CoursesDeReferenceController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<CourseDeReference>>> GetCoursesDeReference()
        {
            return await _context.CoursesDeReference.ToListAsync();
        }

        [HttpGet("{id}")]
        public async Task<ActionResult<CourseDeReference>> GetCourseDeReference(int id)
        {
            var courseRef = await _context.CoursesDeReference.FindAsync(id);
            if (courseRef == null) return NotFound();
            return courseRef;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<CourseDeReference>> PostCourseDeReference(CourseDeReference courseRef)
        {
            _context.CoursesDeReference.Add(courseRef);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetCourseDeReference), new { id = courseRef.id_course_ref }, courseRef);
        }

        [HttpPut("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutCourseDeReference(int id, CourseDeReference courseRef)
        {
            if (id != courseRef.id_course_ref) return BadRequest();

            _context.Entry(courseRef).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeleteCourseDeReference(int id)
        {
            var courseRef = await _context.CoursesDeReference.FindAsync(id);
            if (courseRef == null) return NotFound();

            _context.CoursesDeReference.Remove(courseRef);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
