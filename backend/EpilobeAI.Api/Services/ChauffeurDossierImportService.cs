using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public class ChauffeurDossierImportResult
    {
        public int Added { get; set; }
        public int AlreadyPresent { get; set; }
        public int ChauffeursNonResolus { get; set; }
    }

    public interface IChauffeurDossierImportService
    {
        Task<ChauffeurDossierImportResult> ImportCsvAsync(string path);
    }

    // Import de l'export "Chauffeur" (logiciel de gestion EPILOBE), format CSV
    // point-virgule, encodage Windows-1252, colonnes entre guillemets, 59 colonnes
    // (identité, pièces justificatives, contrat...).
    // Idempotent : une ligne déjà importée (même "Id" source) n'est pas dupliquée.
    public class ChauffeurDossierImportService : IChauffeurDossierImportService
    {
        private const int ExpectedColumns = 59;

        private readonly AppDbContext _context;

        public ChauffeurDossierImportService(AppDbContext context)
        {
            Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);
            _context = context;
        }

        public async Task<ChauffeurDossierImportResult> ImportCsvAsync(string path)
        {
            var encoding = Encoding.GetEncoding(1252);
            var content = await File.ReadAllTextAsync(path, encoding);
            var result = new ChauffeurDossierImportResult();

            var records = ParseCsv(content);
            if (records.Count <= 1)
            {
                return result;
            }

            var idsExistants = (await _context.ChauffeurDossiers.Select(d => d.source_id).ToListAsync()).ToHashSet();

            var chauffeursParNom = await _context.Chauffeurs
                .GroupBy(c => (c.nom_chauff ?? "").Trim().ToLower() + "|" + (c.prenom_chauff ?? "").Trim().ToLower())
                .ToDictionaryAsync(g => g.Key, g => g.First().id_chauff);

            var nouveauxDossiers = new List<ChauffeurDossier>();

            for (var i = 1; i < records.Count; i++)
            {
                var f = records[i];
                if (f.Count < ExpectedColumns || !int.TryParse(f[0].Trim(), out var sourceId))
                {
                    continue;
                }

                if (idsExistants.Contains(sourceId))
                {
                    result.AlreadyPresent++;
                    continue;
                }

                var nom = f[5].Trim();
                var prenom = f[6].Trim();
                var cle = nom.ToLower() + "|" + prenom.ToLower();
                chauffeursParNom.TryGetValue(cle, out var idChauff);
                if (idChauff == 0)
                {
                    result.ChauffeursNonResolus++;
                }

                nouveauxDossiers.Add(new ChauffeurDossier
                {
                    source_id = sourceId,
                    id_chauff = idChauff > 0 ? idChauff : null,
                    partenaire = f[1].Trim(),
                    matricule = f[2].Trim(),
                    email = f[3].Trim(),
                    civilite = f[4].Trim(),
                    nom = nom,
                    prenom = prenom,
                    adresse = f[7].Trim(),
                    code_postal = f[8].Trim(),
                    ville = f[9].Trim(),
                    telephone_fixe = f[10].Trim(),
                    telephone_mobile = f[11].Trim(),
                    telephone_mobile2 = f[12].Trim(),
                    date_naissance = f[13].Trim(),
                    cp_naissance = f[14].Trim(),
                    ville_naissance = f[15].Trim(),
                    pays_naissance = f[16].Trim(),
                    nationalite = f[17].Trim(),
                    photo = f[18].Trim(),
                    langue = f[19].Trim(),
                    num_secu_sociale = f[20].Trim(),
                    num_carte_verte = f[21].Trim(),
                    validite_carte_verte = f[22].Trim(),
                    derniere_visite_medicale = f[23].Trim(),
                    validite_visite_medicale = f[24].Trim(),
                    carte_sejour = f[25].Trim(),
                    validite_carte_sejour = f[26].Trim(),
                    num_permis = f[27].Trim(),
                    validite_permis = f[28].Trim(),
                    num_carte_identite = f[29].Trim(),
                    validite_carte_identite = f[30].Trim(),
                    num_carte_professionnelle = f[31].Trim(),
                    validite_carte_professionnelle = f[32].Trim(),
                    num_carte_qualification = f[33].Trim(),
                    validite_carte_qualification = f[34].Trim(),
                    num_chronotachygraphe = f[35].Trim(),
                    validite_chronotachygraphe = f[36].Trim(),
                    formation_secouriste = f[37].Trim(),
                    validite_formation_secouriste = f[38].Trim(),
                    num_carte_carburant = f[39].Trim(),
                    validite_carte_carburant = f[40].Trim(),
                    validite_carte_bancaire_pro = f[41].Trim(),
                    interne_societe = f[42].Trim(),
                    type_contrat = f[43].Trim(),
                    coefficient = f[44].Trim(),
                    date_debut_contrat = f[45].Trim(),
                    date_fin_contrat = f[46].Trim(),
                    date_embauche = f[47].Trim(),
                    saisie_le = f[48].Trim(),
                    commentaire = f[49].Trim(),
                    pieces_scannees = f[50].Trim(),
                    voiture = f[51].Trim(),
                    present_visualimo = f[52].Trim(),
                    langues_pratiquees = f[53].Trim(),
                    collaboration_en_cours = f[54].Trim(),
                    ordre_affichage = f[55].Trim(),
                    reference_waynium = f[56].Trim(),
                    pointage_sms = f[57].Trim(),
                    present_visualstaff = f[58].Trim(),
                });

                idsExistants.Add(sourceId);
            }

            _context.ChauffeurDossiers.AddRange(nouveauxDossiers);
            await _context.SaveChangesAsync();

            result.Added = nouveauxDossiers.Count;
            return result;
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
