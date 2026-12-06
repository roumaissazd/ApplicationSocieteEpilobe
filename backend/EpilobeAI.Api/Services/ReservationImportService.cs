using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public class ReservationImportResult
    {
        public int Ajoutees { get; set; }
        public int DejaDansHistorique { get; set; }
        public int ArchiveesHistorique { get; set; }
        public int Ignorees { get; set; }
    }

    public interface IReservationImportService
    {
        Task<ReservationImportResult> ImporterAsync(Stream fichier);
    }

    // Import du CSV de réservations clients à planifier (encodage UTF-8, séparateur ';').
    // Colonnes attendues, lues par NOM (pas par position) : Dossier, Statut mission, Nom
    // client, Date, Passagers, Heure début mission, Prise en charge, Destination, et si
    // présente (format "détaillé" Wayplan) Tout type de véhicule.
    public class ReservationImportService : IReservationImportService
    {
        private readonly AppDbContext _context;

        public ReservationImportService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<ReservationImportResult> ImporterAsync(Stream fichier)
        {
            using var lecteur = new StreamReader(fichier, Encoding.UTF8);
            var contenu = await lecteur.ReadToEndAsync();
            var result = new ReservationImportResult();

            var lignes = ParseCsv(contenu);
            if (lignes.Count <= 1) return result;

            var entetes = lignes[0];
            var index = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            for (var c = 0; c < entetes.Count; c++)
            {
                var nom = entetes[c].Trim();
                if (!index.ContainsKey(nom)) index[nom] = c;
            }

            string Champ(List<string> ligne, string nomColonne) =>
                index.TryGetValue(nomColonne, out var i) && i < ligne.Count ? ligne[i].Trim() : "";

            var aujourdhui = DateOnly.FromDateTime(DateTime.Now);
            var nouvelles = new List<Reservation>();
            var aArchiver = new List<LigneAArchiver>();
            var maintenant = DateTime.UtcNow;

            for (var i = 1; i < lignes.Count; i++)
            {
                var f = lignes[i];
                if (f.Count < 2)
                {
                    result.Ignorees++;
                    continue;
                }

                var dateTexte = Champ(f, "Date");
                if (!DateOnly.TryParseExact(dateTexte, "dd/MM/yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
                {
                    result.Ignorees++;
                    continue;
                }

                var nomClient = Champ(f, "Nom client");
                if (string.IsNullOrWhiteSpace(nomClient))
                {
                    result.Ignorees++;
                    continue;
                }

                var dossier = Champ(f, "Dossier");
                var heureTexte = Champ(f, "Heure début mission");
                var priseEnCharge = Champ(f, "Prise en charge");
                var destination = Champ(f, "Destination");
                var typeVehicule = NullSiVide(Champ(f, "Tout type de véhicule"));
                var typeService = NullSiVide(Champ(f, "Type de service"));

                // Une réservation dont le jour est déjà passé n'a plus rien à faire dans la file
                // "à planifier" (on ne planifie pas un chauffeur pour hier) : elle rejoint
                // directement l'historique, avec le statut Wayplan d'origine si disponible.
                if (date < aujourdhui)
                {
                    aArchiver.Add(new LigneAArchiver(
                        dossier, nomClient, Champ(f, "Passagers"), date, dateTexte, heureTexte,
                        priseEnCharge, destination, NullSiVide(Champ(f, "Statut mission")), typeVehicule));
                    continue;
                }

                // Seul "En attente d'attribution" doit entrer dans le lot envoyé à l'IA : tout
                // autre statut Wayplan (déjà annulée, déjà affectée à un chauffeur, déjà facturée...)
                // a déjà une issue connue côté Wayplan et doit simplement s'afficher telle quelle,
                // sans jamais être proposée à l'IA (constaté sur un import réel : le jour même
                // mélange des lignes encore à traiter avec des lignes déjà closes). AffecterAsync ne
                // traite que les réservations au statut "Importee" : garder le statut Wayplan brut
                // ici suffit à exclure les autres de l'IA sans les cacher de la page (le frontend
                // retombe sur le même regroupement par catégorie que l'Historique, voir missionStatut.js).
                var statutWayplan = Champ(f, "Statut mission").Trim();
                var statutFinal = string.IsNullOrWhiteSpace(statutWayplan)
                    || string.Equals(statutWayplan, "En attente d'attribution", StringComparison.OrdinalIgnoreCase)
                        ? "Importee"
                        : statutWayplan;

                nouvelles.Add(new Reservation
                {
                    dossier = dossier,
                    nom_client = nomClient,
                    passagers = Champ(f, "Passagers"),
                    date_course = date,
                    heure_debut = ParseHeure(heureTexte),
                    prise_en_charge = NullSiVide(priseEnCharge),
                    destination = NullSiVide(destination),
                    type_vehicule = typeVehicule,
                    type_service = typeService,
                    statut = statutFinal,
                    date_import = maintenant,
                });
            }

            // Une réservation qui correspond déjà à une course de l'historique (même dossier,
            // date, heure et prise en charge) a déjà été réalisée avec un vrai chauffeur : elle
            // n'a rien à faire dans la file "à planifier", même si le CSV la contient encore.
            var dossiersNouvelles = nouvelles.Select(r => r.dossier).Where(d => !string.IsNullOrWhiteSpace(d)).Distinct().ToList();
            var clesHistorique = (await _context.Missions
                    .Where(m => dossiersNouvelles.Contains(m.dossier))
                    .Select(m => new { m.dossier, m.date_mission, m.heure_debut, m.prise_en_charge })
                    .ToListAsync())
                .Select(m => CleLigne(m.dossier, m.date_mission, m.heure_debut, m.prise_en_charge))
                .ToHashSet();

            var aAjouter = new List<Reservation>();
            foreach (var reservation in nouvelles)
            {
                if (clesHistorique.Contains(CleLigne(reservation.dossier, reservation.date_course, reservation.heure_debut, reservation.prise_en_charge)))
                {
                    result.DejaDansHistorique++;
                }
                else
                {
                    aAjouter.Add(reservation);
                }
            }

            _context.Reservations.AddRange(aAjouter);
            result.Ajoutees = aAjouter.Count;

            result.ArchiveesHistorique = await ArchiverDansHistoriqueAsync(aArchiver, result);

            await _context.SaveChangesAsync();
            return result;
        }

        private async Task<int> ArchiverDansHistoriqueAsync(List<LigneAArchiver> lignes, ReservationImportResult result)
        {
            if (lignes.Count == 0) return 0;

            var dossiers = lignes.Select(l => l.Dossier).Where(d => !string.IsNullOrWhiteSpace(d)).Distinct().ToList();
            var sourceIdsExistants = (await _context.Missions
                    .Where(m => dossiers.Contains(m.dossier))
                    .Select(m => m.source_id)
                    .ToListAsync())
                .ToHashSet();

            var archivees = new List<Mission>();
            foreach (var ligne in lignes)
            {
                var sourceId = CalculerHash(ligne.Dossier, ligne.DateTexte, ligne.HeureTexte, ligne.PriseEnCharge, ligne.Destination);
                if (!sourceIdsExistants.Add(sourceId))
                {
                    // Déjà présente dans l'historique (import précédent ou export complet) : ne pas dupliquer.
                    result.DejaDansHistorique++;
                    continue;
                }

                archivees.Add(new Mission
                {
                    source_id = sourceId,
                    statut = ligne.StatutMission ?? "Mission terminée",
                    nom_client = ligne.NomClient,
                    date_mission = ligne.Date,
                    passagers = ligne.Passagers,
                    heure_debut = ParseHeure(ligne.HeureTexte),
                    prise_en_charge = NullSiVide(ligne.PriseEnCharge),
                    destination = NullSiVide(ligne.Destination),
                    dossier = ligne.Dossier,
                    type_vehicule = ligne.TypeVehicule,
                });
            }

            _context.Missions.AddRange(archivees);
            return archivees.Count;
        }

        private record LigneAArchiver(
            string Dossier,
            string NomClient,
            string Passagers,
            DateOnly Date,
            string DateTexte,
            string HeureTexte,
            string PriseEnCharge,
            string Destination,
            string? StatutMission,
            string? TypeVehicule);

        private static string CleLigne(string dossier, DateOnly date, TimeOnly? heure, string? priseEnCharge) =>
            $"{dossier}|{date:yyyy-MM-dd}|{heure:HH\\:mm}|{(priseEnCharge ?? "").Trim()}";

        // Même algorithme que MissionImportService.CalculerHash : à données identiques (dossier,
        // date/heure et lieux bruts du CSV), le même id est généré, qu'une ligne arrive par cet
        // import de réservations ou par un futur import de l'historique complet — ça évite les doublons.
        private static string CalculerHash(string dossier, string date, string heure, string priseEnCharge, string destination)
        {
            var brut = $"{dossier}|{date}|{heure}|{priseEnCharge}|{destination}";
            var octets = SHA256.HashData(Encoding.UTF8.GetBytes(brut));
            return Convert.ToHexString(octets);
        }

        private static string? NullSiVide(string valeur) => string.IsNullOrWhiteSpace(valeur) ? null : valeur;

        private static TimeOnly? ParseHeure(string valeur)
        {
            if (TimeOnly.TryParseExact(valeur, "HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t1)) return t1;
            if (TimeOnly.TryParseExact(valeur, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t2)) return t2;
            return null;
        }

        // Même parseur robuste (guillemets, retours à la ligne dans un champ) que les
        // autres imports CSV du projet (voir MissionImportService).
        private static List<List<string>> ParseCsv(string content)
        {
            var records = new List<List<string>>();
            var fields = new List<string>();
            var current = new StringBuilder();
            var inQuotes = false;

            for (var i = 0; i < content.Length; i++)
            {
                var c = content[i];

                if (inQuotes)
                {
                    if (c == '"')
                    {
                        if (i + 1 < content.Length && content[i + 1] == '"')
                        {
                            current.Append('"');
                            i++;
                        }
                        else
                        {
                            inQuotes = false;
                        }
                    }
                    else
                    {
                        current.Append(c);
                    }
                }
                else if (c == '"')
                {
                    inQuotes = true;
                }
                else if (c == ';')
                {
                    fields.Add(current.ToString());
                    current.Clear();
                }
                else if (c == '\r')
                {
                    // ignoré, traité via '\n'
                }
                else if (c == '\n')
                {
                    fields.Add(current.ToString());
                    current.Clear();
                    records.Add(fields);
                    fields = new List<string>();
                }
                else
                {
                    current.Append(c);
                }
            }

            if (current.Length > 0 || fields.Count > 0)
            {
                fields.Add(current.ToString());
                records.Add(fields);
            }

            return records;
        }
    }
}
