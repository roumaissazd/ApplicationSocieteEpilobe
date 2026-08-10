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
    public class ContactsController : ControllerBase
    {
        private readonly AppDbContext _context;

        public ContactsController(AppDbContext context)
        {
            _context = context;
        }

        [HttpGet]
        public async Task<ActionResult<IEnumerable<Contact>>> GetContacts([FromQuery] string? search, [FromQuery] int? id_client)
        {
            var query = _context.Contacts.AsQueryable();

            if (id_client is not null)
            {
                query = query.Where(c => c.id_client == id_client);
            }

            if (!string.IsNullOrWhiteSpace(search))
            {
                var terme = search.Trim().ToLower();
                query = query.Where(c =>
                    c.nom.ToLower().Contains(terme) ||
                    c.prenom.ToLower().Contains(terme) ||
                    c.nom_client.ToLower().Contains(terme) ||
                    c.email.ToLower().Contains(terme) ||
                    c.fonction.ToLower().Contains(terme));
            }

            return await query.OrderBy(c => c.nom_client).ThenBy(c => c.nom).Take(1000).ToListAsync();
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<Contact>> GetContact(int id)
        {
            var contact = await _context.Contacts.FindAsync(id);
            if (contact == null) return NotFound();
            return contact;
        }

        [HttpPost]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<ActionResult<Contact>> PostContact(Contact contact)
        {
            _context.Contacts.Add(contact);
            await _context.SaveChangesAsync();
            return CreatedAtAction(nameof(GetContact), new { id = contact.id_contact }, contact);
        }

        [HttpPut("{id:int}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> PutContact(int id, Contact contact)
        {
            if (id != contact.id_contact) return BadRequest();

            _context.Entry(contact).State = EntityState.Modified;
            await _context.SaveChangesAsync();
            return NoContent();
        }

        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Admin,Planificateur")]
        public async Task<IActionResult> DeleteContact(int id)
        {
            var contact = await _context.Contacts.FindAsync(id);
            if (contact == null) return NotFound();

            _context.Contacts.Remove(contact);
            await _context.SaveChangesAsync();
            return NoContent();
        }
    }
}
