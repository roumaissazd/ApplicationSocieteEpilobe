using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public class MissionImportResult
    {
        public int Added { get; set; }
        public int AlreadyPresent { get; set; }
        public int Ignorees { get; set; }

        // Aperçu des missions réellement ajoutées (pas celles déjà présentes) — utile au planificateur après un envoi.
        public DateOnly? DateMin { get; set; }
        public DateOnly? DateMax { get; set; }
        // Nouvelles missions encore « En attente d'attribution » : le pool à affecter.
        public int AAttribuer { get; set; }
    }

    public interface IMissionImportService
    {
        Task<MissionImportResult> ImportCsvAsync(string path);

        // Import depuis un flux (fichier envoyé par l'interface). Lève InvalidDataException si le
        // fichier n'a pas le format d'un export Wayplan (colonne « Date » introuvable).
        Task<MissionImportResult> ImportStreamAsync(Stream flux);
    }

    // Import des exports "Missions" de Wayplan (outil externe utilisé par le
    // planificateur). Le planificateur choisit les colonnes à l'export, donc le
    // format varie d'un export à l'autre (constaté : un export "simple" 13 colonnes
    // sans identifiant, et un export "détaillé" 20 colonnes avec numéro de mission,
    // kilométrage réel...). Lecture par NOM de colonne (pas position) pour rester
    // robuste à ces variations. Encodage UTF-8, séparateur ';'.
    public class MissionImportService : IMissionImportService
    {
        private readonly AppDbContext _context;

        public MissionImportService(AppDbContext context)
        {
            _context = context;
        }

        public async Task<MissionImportResult> ImportCsvAsync(string path)
        {
            var content = await File.ReadAllTextAsync(path, Encoding.UTF8);
            return await ImporterContenuAsync(content);
        }

        public async Task<MissionImportResult> ImportStreamAsync(Stream flux)
        {
            // StreamReader détecte et retire le BOM UTF-8 éventuel (fréquent dans les exports Excel/Wayplan).
            using var lecteur = new StreamReader(flux, Encoding.UTF8, detectEncodingFromByteOrderMarks: true);
            var content = await lecteur.ReadToEndAsync();
            return await ImporterContenuAsync(content);
        }

        private async Task<MissionImportResult> ImporterContenuAsync(string content)
        {
            var result = new MissionImportResult();

            var records = ParseCsv(content);
            if (records.Count <= 1)
            {
                return result;
            }

            var entetes = records[0];
            var index = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            for (var c = 0; c < entetes.Count; c++)
            {
                var nom = entetes[c].Trim().TrimStart('﻿');
                if (!index.ContainsKey(nom)) index[nom] = c;
            }

            if (!index.ContainsKey("Date"))
            {
                throw new InvalidDataException("Format non reconnu : la colonne « Date » est introuvable (export Wayplan attendu, séparateur « ; »).");
            }

            string Champ(List<string> ligne, string nomColonne) =>
                index.TryGetValue(nomColonne, out var i) && i < ligne.Count ? ligne[i].Trim() : "";

            var idsExistants = (await _context.Missions.Select(m => m.source_id).ToListAsync()).ToHashSet();
            var nouvellesMissions = new List<Mission>();

            for (var i = 1; i < records.Count; i++)
            {
                var f = records[i];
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

                var dossier = Champ(f, "Dossier");
                var numeroMission = Champ(f, "Numéro de mission");
                var version = Champ(f, "Version");
                var heureDebutTexte = Champ(f, "Heure début mission");
                var priseEnCharge = Champ(f, "Prise en charge");
                var destination = Champ(f, "Destination");

                // Un vrai numéro de mission (quand présent) identifie une ligne de façon fiable ;
                // sinon on retombe sur un hash des champs clés (export sans identifiant).
                // Le format "hash simple" (sans préfixe) doit rester identique à celui utilisé
                // par les tout premiers imports (sans numéro de mission), pour ne pas dupliquer
                // les lignes déjà importées si le même fichier est réimporté plus tard.
                var sourceId = !string.IsNullOrWhiteSpace(numeroMission)
                    ? $"num:{dossier}|{numeroMission}|{version}"
                    : CalculerHash(dossier, dateTexte, heureDebutTexte, priseEnCharge, destination);

                if (idsExistants.Contains(sourceId))
                {
                    result.AlreadyPresent++;
                    continue;
                }

                if (result.DateMin is null || date < result.DateMin) result.DateMin = date;
                if (result.DateMax is null || date > result.DateMax) result.DateMax = date;
                if (Champ(f, "Statut mission") == "En attente d'attribution") result.AAttribuer++;

                nouvellesMissions.Add(new Mission
                {
                    source_id = sourceId,
                    statut = Champ(f, "Statut mission"),
                    nom_client = Champ(f, "Nom client"),
                    date_mission = date,
                    passagers = Champ(f, "Passagers"),
                    heure_debut = ParseHeure(heureDebutTexte),
                    prise_en_charge = NullSiVide(priseEnCharge),
                    destination = NullSiVide(destination),
                    prix_vente_ttc = ParseDecimal(Champ(f, "Prix de vente TTC")),
                    prix_vente_ht = ParseDecimal(Champ(f, "Prix de vente HT")),
                    libelle = NullSiVide(Champ(f, "Libellé")),
                    dossier = dossier,
                    facture_numero = NullSiVide(Champ(f, "Facture n°")),
                    reference_client_dossier = NullSiVide(Champ(f, "Référence client du dossier")),
                    numero_mission = NullSiVide(numeroMission),
                    version = NullSiVide(version),
                    type_service = NullSiVide(Champ(f, "Type de service")),
                    heure_fin = ParseHeure(Champ(f, "Heure fin mission")),
                    debut_service = ParseHeure(Champ(f, "Début de service")),
                    fin_service = ParseHeure(Champ(f, "Fin de service")),
                    pax = ParseInt(Champ(f, "Pax")),
                    itineraire = NullSiVide(Champ(f, "Itinéraire")),
                    km_debut = ParseInt(Champ(f, "Km début")),
                    km_fin = ParseInt(Champ(f, "Km fin")),
                    note_chauffeur = NullSiVide(Champ(f, "Note au chauffeur")),
                    type_vehicule = NullSiVide(Champ(f, "Tout type de véhicule")),
                    prenom_chauffeur = NullSiVide(Champ(f, "Prénom chauffeur")),
                    nom_chauffeur = NullSiVide(Champ(f, "Nom chauffeur")),
                    voiture = NullSiVide(Champ(f, "Voiture")),
                    partenaire = NullSiVide(Champ(f, "Partenaire")),
                });

                idsExistants.Add(sourceId);
            }

            _context.Missions.AddRange(nouvellesMissions);
            await _context.SaveChangesAsync();

            result.Added = nouvellesMissions.Count;
            return result;
        }

        private static string? NullSiVide(string valeur) => string.IsNullOrWhiteSpace(valeur) ? null : valeur;

        private static TimeOnly? ParseHeure(string valeur)
        {
            if (TimeOnly.TryParseExact(valeur, "HH:mm:ss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t1)) return t1;
            if (TimeOnly.TryParseExact(valeur, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out var t2)) return t2;
            return null;
        }

        private static decimal? ParseDecimal(string valeur) =>
            decimal.TryParse(valeur, NumberStyles.Any, CultureInfo.InvariantCulture, out var d) ? d : null;

        private static int? ParseInt(string valeur) =>
            int.TryParse(valeur, NumberStyles.Any, CultureInfo.InvariantCulture, out var n) ? n : null;

        private static string CalculerHash(string dossier, string date, string heure, string priseEnCharge, string destination)
        {
            var brut = $"{dossier}|{date}|{heure}|{priseEnCharge}|{destination}";
            var octets = SHA256.HashData(Encoding.UTF8.GetBytes(brut));
            return Convert.ToHexString(octets);
        }

        // Parseur CSV complet (pas ligne par ligne) : délimiteur ';', champs entre '"',
        // guillemets doublés "" comme échappement, gère les retours à la ligne à l'intérieur
        // d'un champ entre guillemets.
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
                    // Wayplan échappe les guillemets internes par un antislash (\"No show.\") au lieu de
                    // les doubler : sans cette règle, un champ commençant par \" referme le champ trop tôt
                    // et tout le reste du fichier finit dans un seul enregistrement (lignes perdues en silence).
                    if (c == '\\' && i + 1 < content.Length && content[i + 1] == '"')
                    {
                        current.Append('"');
                        i++;
                    }
                    else if (c == '"')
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
