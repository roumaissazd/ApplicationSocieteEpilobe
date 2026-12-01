using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<Chauffeur> Chauffeurs { get; set; } = null!;
        public DbSet<Course> Courses { get; set; } = null!;
        public DbSet<Planif> Planifs { get; set; } = null!;
        public DbSet<Planification> Planifications { get; set; } = null!;
        public DbSet<Preplanif> Preplanifs { get; set; } = null!;
        public DbSet<Indisponibilite> Indisponibilites { get; set; } = null!;
        public DbSet<CourseDeReference> CoursesDeReference { get; set; } = null!;
        public DbSet<CourseHistorique> CoursesHistorique { get; set; } = null!;
        public DbSet<Client> Clients { get; set; } = null!;
        public DbSet<Contact> Contacts { get; set; } = null!;
        public DbSet<ChauffeurDossier> ChauffeurDossiers { get; set; } = null!;
        public DbSet<Utilisateur> Utilisateurs { get; set; } = null!;
        public DbSet<Note> Notes { get; set; } = null!;
        public DbSet<Mission> Missions { get; set; } = null!;
        public DbSet<VisageUtilisateur> VisagesUtilisateurs { get; set; } = null!;
        public DbSet<Reservation> Reservations { get; set; } = null!;
        public DbSet<GeocodeCache> GeocodeCaches { get; set; } = null!;
        public DbSet<MessageAssistant> MessagesAssistant { get; set; } = null!;

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            base.OnModelCreating(modelBuilder);

            modelBuilder.Entity<Chauffeur>()
                .HasMany(c => c.Preplanifs)
                .WithOne(p => p.Chauffeur)
                .HasForeignKey(p => p.id_chauff);

            modelBuilder.Entity<Chauffeur>()
                .HasMany(c => c.Indisponibilites)
                .WithOne(i => i.Chauffeur)
                .HasForeignKey(i => i.id_chauff);

            modelBuilder.Entity<Preplanif>()
                .HasOne(p => p.Lacourse)
                .WithOne()
                .HasForeignKey<Preplanif>(p => p.id_course);

            modelBuilder.Entity<Contact>()
                .HasOne(c => c.Client)
                .WithMany()
                .HasForeignKey(c => c.id_client)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Contact>()
                .HasIndex(c => c.source_id)
                .IsUnique();

            modelBuilder.Entity<ChauffeurDossier>()
                .HasOne(d => d.Chauffeur)
                .WithMany()
                .HasForeignKey(d => d.id_chauff)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<ChauffeurDossier>()
                .HasIndex(d => d.source_id)
                .IsUnique();

            modelBuilder.Entity<Utilisateur>()
                .HasIndex(u => u.email)
                .IsUnique();

            modelBuilder.Entity<Note>()
                .HasOne(n => n.Auteur)
                .WithMany()
                .HasForeignKey(n => n.id_auteur)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Mission>()
                .HasIndex(m => m.source_id)
                .IsUnique();

            modelBuilder.Entity<VisageUtilisateur>()
                .HasOne(v => v.Utilisateur)
                .WithMany()
                .HasForeignKey(v => v.id_utilisateur)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<Reservation>()
                .HasOne(r => r.ChauffeurPropose)
                .WithMany()
                .HasForeignKey(r => r.id_dossier_propose)
                .OnDelete(DeleteBehavior.SetNull);

            modelBuilder.Entity<Reservation>()
                .HasOne(r => r.ChauffeurFinal)
                .WithMany()
                .HasForeignKey(r => r.id_dossier_final)
                .OnDelete(DeleteBehavior.SetNull);
        }
    }
}
