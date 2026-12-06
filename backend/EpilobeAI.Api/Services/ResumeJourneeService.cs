using System.Globalization;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using EpilobeAI.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public record IndicateurJourneeDto(string Libelle, string Valeur);

    public record ResumeJourneeDto(
        DateOnly Date,
        string Jour,
        int TotalCourses,
        List<IndicateurJourneeDto> Indicateurs,
        List<string> PointsAttention,
        string Texte,
        // false : le service IA (Groq) était indisponible, le texte est un résumé automatique sans IA.
        bool TexteIa);

    public interface IResumeJourneeService
    {
        Task<ResumeJourneeDto> GenererAsync(DateOnly date);
        string ConstruireEmailHtml(ResumeJourneeDto resume);
    }

    // Résumé IA d'une journée de l'Historique de planification (db_mission) : les chiffres sont
    // calculés ici, en SQL, depuis la base ; le LLM (Groq, via ai-service /v1/resume/journee) ne fait
    // que les rédiger en quelques phrases. S'il est indisponible, un résumé automatique prend le relais.
    public class ResumeJourneeService : IResumeJourneeService
    {
        private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);
        private static readonly CultureInfo Fr = CultureInfo.GetCultureInfo("fr-FR");

        // Mêmes catégories que le frontend (utils/missionStatut.js).
        private static readonly string[] StatutsEnAttente = { "Devis en cours", "Devis envoyé", "En attente d'attribution", "Vérification" };
        private static readonly string[] StatutsEnCours = { "Envoyé au chauffeur", "Chauffeur OK", "Mission démarrée", "En place (POB)" };
        private static readonly string[] StatutsTerminees = { "Mission terminée", "Traitement retour", "Facturable", "Facture générée" };
        private const string StatutAnnule = "Annulé";

        private readonly AppDbContext _context;
        private readonly HttpClient _http;
        private readonly ILogger<ResumeJourneeService> _log;

        public ResumeJourneeService(AppDbContext context, HttpClient http, ILogger<ResumeJourneeService> log)
        {
            _context = context;
            _http = http;
            _log = log;
        }

        public async Task<ResumeJourneeDto> GenererAsync(DateOnly date)
        {
            var missions = await _context.Missions
                .Where(m => m.date_mission == date)
                .Select(m => new
                {
                    m.statut,
                    m.nom_client,
                    m.prenom_chauffeur,
                    m.nom_chauffeur,
                    m.type_vehicule,
                    m.heure_debut,
                    m.prix_vente_ttc,
                })
                .ToListAsync();

            var jour = Majuscule(date.ToString("dddd d MMMM yyyy", Fr));
            var total = missions.Count;
            var annulees = missions.Count(m => m.statut == StatutAnnule);
            var actives = missions.Where(m => m.statut != StatutAnnule).ToList();
            var enAttente = missions.Count(m => StatutsEnAttente.Contains(m.statut));
            var enCours = missions.Count(m => StatutsEnCours.Contains(m.statut));
            var terminees = missions.Count(m => StatutsTerminees.Contains(m.statut));

            string? Chauffeur(string? prenom, string? nom) =>
                string.IsNullOrWhiteSpace(prenom) && string.IsNullOrWhiteSpace(nom) ? null : $"{prenom} {nom}".Trim();

            var sansChauffeur = actives.Count(m => Chauffeur(m.prenom_chauffeur, m.nom_chauffeur) is null);
            var chauffeurs = actives
                .Select(m => Chauffeur(m.prenom_chauffeur, m.nom_chauffeur))
                .Where(c => c is not null)
                .GroupBy(c => c!)
                .Select(g => new { Nom = g.Key, Nombre = g.Count() })
                .OrderByDescending(g => g.Nombre).ThenBy(g => g.Nom)
                .ToList();
            var clients = actives
                .Where(m => !string.IsNullOrWhiteSpace(m.nom_client))
                .GroupBy(m => m.nom_client.Trim())
                .Select(g => new { Nom = g.Key, Nombre = g.Count() })
                .OrderByDescending(g => g.Nombre).ThenBy(g => g.Nom)
                .ToList();
            var rampe = actives.Count(m => string.Equals(m.type_vehicule, "RAMPE", StringComparison.OrdinalIgnoreCase));
            var heures = actives.Where(m => m.heure_debut is not null).Select(m => m.heure_debut!.Value).ToList();
            var ca = actives.Sum(m => m.prix_vente_ttc ?? 0m);
            var tauxAnnulation = total == 0 ? 0 : (int)Math.Round(annulees * 100.0 / total);

            var indicateurs = new List<IndicateurJourneeDto>
            {
                new("Courses au total", N(total)),
                new("Courses maintenues (hors annulées)", N(actives.Count)),
                new("Annulées", $"{N(annulees)} ({tauxAnnulation} %)"),
                new("Terminées ou facturées", N(terminees)),
                new("En cours", N(enCours)),
                new("En attente (devis, attribution, vérification)", N(enAttente)),
                new("Sans chauffeur (hors annulées)", N(sansChauffeur)),
                new("Chauffeurs mobilisés", N(chauffeurs.Count)),
                new("Clients servis", N(clients.Count)),
                new("Courses en véhicule à rampe (fauteuil)", N(rampe)),
                new("Chiffre d'affaires TTC (hors annulées)", ca.ToString("C0", Fr)),
            };
            if (heures.Count > 0)
            {
                indicateurs.Add(new("Première prise en charge", heures.Min().ToString("HH'h'mm")));
                indicateurs.Add(new("Dernière prise en charge", heures.Max().ToString("HH'h'mm")));
            }
            if (clients.Count > 0)
            {
                indicateurs.Add(new("Clients principaux",
                    string.Join(", ", clients.Take(3).Select(c => $"{c.Nom} ({c.Nombre})"))));
            }
            if (chauffeurs.Count > 0)
            {
                indicateurs.Add(new("Chauffeur le plus sollicité", $"{chauffeurs[0].Nom} ({chauffeurs[0].Nombre} courses)"));
            }

            var points = new List<string>();
            if (sansChauffeur > 0) points.Add($"{N(sansChauffeur)} course(s) maintenue(s) n'ont aucun chauffeur affecté.");
            if (enAttente > 0) points.Add($"{N(enAttente)} course(s) sont encore en attente (devis, attribution ou vérification).");
            if (total > 0 && tauxAnnulation >= 30) points.Add($"Taux d'annulation élevé : {tauxAnnulation} % des courses de la journée.");

            if (total == 0)
            {
                return new ResumeJourneeDto(date, jour, 0, indicateurs, points,
                    $"Aucune course n'est enregistrée dans l'historique pour le {jour.ToLower(Fr)}.", false);
            }

            var (texte, texteIa) = await RedigerAsync(jour, indicateurs, points);
            return new ResumeJourneeDto(date, jour, total, indicateurs, points, texte, texteIa);
        }

        private async Task<(string Texte, bool Ia)> RedigerAsync(
            string jour, List<IndicateurJourneeDto> indicateurs, List<string> points)
        {
            try
            {
                using var reponse = await _http.PostAsJsonAsync(
                    "/v1/resume/journee",
                    new { jour, aujourdHui = AujourdHui(), indicateurs, pointsAttention = points },
                    OptionsJson);
                if (reponse.IsSuccessStatusCode)
                {
                    var corps = await reponse.Content.ReadFromJsonAsync<ReponseIa>(OptionsJson);
                    if (!string.IsNullOrWhiteSpace(corps?.Texte)) return (corps.Texte.Trim(), true);
                }
                _log.LogWarning("Résumé IA : réponse {Statut}, résumé automatique utilisé.", (int)reponse.StatusCode);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or JsonException)
            {
                _log.LogWarning(ex, "Résumé IA injoignable, résumé automatique utilisé.");
            }

            // Repli sans IA : mêmes chiffres, phrase fixe — le planificateur a toujours un résumé.
            var valeur = indicateurs.ToDictionary(i => i.Libelle, i => i.Valeur);
            var texte = $"{jour} : {valeur["Courses au total"]} courses, dont {valeur["Courses maintenues (hors annulées)"]} maintenues "
                + $"et {valeur["Annulées"]} annulées. {valeur["Chauffeurs mobilisés"]} chauffeurs pour {valeur["Clients servis"]} clients.";
            if (points.Count > 0) texte += " À surveiller : " + string.Join(" ", points);
            return (texte, false);
        }

        public string ConstruireEmailHtml(ResumeJourneeDto resume)
        {
            var html = new StringBuilder();
            html.Append($"<h2 style=\"margin:0 0 4px;font-size:20px;\">Résumé de la journée</h2>");
            html.Append($"<p style=\"margin:0 0 16px;color:#6b7280;\">{E(resume.Jour)}</p>");
            html.Append($"<p style=\"line-height:1.6;margin:0 0 20px;\">{E(resume.Texte)}</p>");

            if (resume.PointsAttention.Count > 0)
            {
                html.Append("<div style=\"background:#fff7ed;border-left:4px solid #f59e0b;padding:10px 14px;margin:0 0 20px;border-radius:6px;\">");
                html.Append("<strong>Points d'attention</strong><ul style=\"margin:6px 0 0;padding-left:18px;\">");
                foreach (var p in resume.PointsAttention) html.Append($"<li>{E(p)}</li>");
                html.Append("</ul></div>");
            }

            html.Append("<table style=\"width:100%;border-collapse:collapse;font-size:14px;\">");
            foreach (var i in resume.Indicateurs)
            {
                html.Append("<tr>");
                html.Append($"<td style=\"padding:6px 8px;border-bottom:1px solid #e5e7eb;color:#6b7280;\">{E(i.Libelle)}</td>");
                html.Append($"<td style=\"padding:6px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;\">{E(i.Valeur)}</td>");
                html.Append("</tr>");
            }
            html.Append("</table>");

            html.Append(resume.TexteIa
                ? "<p style=\"color:#9ca3af;font-size:12px;margin-top:16px;\">Texte rédigé par l'IA à partir des chiffres réels de l'historique EpilobeAI.</p>"
                : "<p style=\"color:#9ca3af;font-size:12px;margin-top:16px;\">Résumé automatique (IA indisponible), chiffres réels de l'historique EpilobeAI.</p>");
            return html.ToString();
        }

        // Date du jour à Paris (les pods tournent en UTC) : le LLM écrit un bilan pour une journée passée.
        private static string AujourdHui()
        {
            var fuseau = TimeZoneInfo.FindSystemTimeZoneById(OperatingSystem.IsWindows() ? "Romance Standard Time" : "Europe/Paris");
            var maintenant = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, fuseau);
            return Majuscule(maintenant.ToString("dddd d MMMM yyyy", Fr));
        }

        private static string N(int valeur) => valeur.ToString("N0", Fr);

        // Échappe seulement les caractères HTML sensibles : les accents restent lisibles dans l'e-mail
        // (WebUtility.HtmlEncode transformerait chaque « é » en entité numérique).
        private static string E(string texte) => texte
            .Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;").Replace("\"", "&quot;");

        private static string Majuscule(string texte) =>
            string.IsNullOrEmpty(texte) ? texte : char.ToUpper(texte[0], Fr) + texte[1..];

        private record ReponseIa(string? Texte);
    }
}
