using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public class ContactImportResult
    {
        public int Added { get; set; }
        public int AlreadyPresent { get; set; }
        public int Anonymes { get; set; }
        public int ClientsNonResolus { get; set; }
    }

    public interface IContactImportService
    {
        Task<ContactImportResult> ImportCsvAsync(string path);
    }

    // Import de l'export "Contact" (logiciel de gestion EPILOBE), format CSV
    // point-virgule, encodage Windows-1252, colonnes entre guillemets.
    // Idempotent : une ligne déjà importée (même "Id" source) n'est pas dupliquée.
    // Les comptes anonymisés ("ANONYME000xxx", sans vraie identité) sont exclus.
    public class ContactImportService : IContactImportService
    {
        private readonly AppDbContext _context;

        public ContactImportService(AppDbContext context)
        {
            Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);
            _context = context;
        }

        public async Task<ContactImportResult> ImportCsvAsync(string path)
        {
            var encoding = Encoding.GetEncoding(1252);
            var content = await File.ReadAllTextAsync(path, encoding);
            var result = new ContactImportResult();

            var records = ParseCsv(content);
            if (records.Count <= 1)
            {
                return result;
            }

            var idsExistants = (await _context.Contacts.Select(c => c.source_id).ToListAsync()).ToHashSet();

            var clientsParNom = await _context.Clients
                .GroupBy(c => c.nom_client.Trim().ToLower())
                .ToDictionaryAsync(g => g.Key, g => g.First().id_client);

            var nouveauxContacts = new List<Contact>();

            for (var i = 1; i < records.Count; i++)
            {
                var fields = records[i];
                if (fields.Count < 18 || !int.TryParse(fields[0].Trim(), out var sourceId))
                {
                    continue;
                }

                var nom = fields[4].Trim();
                if (nom.StartsWith("ANONYME", StringComparison.OrdinalIgnoreCase))
                {
                    result.Anonymes++;
                    continue;
                }

                if (idsExistants.Contains(sourceId))
                {
                    result.AlreadyPresent++;
                    continue;
                }

                var nomClient = fields[1].Trim();
                clientsParNom.TryGetValue(nomClient.ToLower(), out var idClient);
                if (idClient == 0 && !string.IsNullOrWhiteSpace(nomClient))
                {
                    result.ClientsNonResolus++;
                }

                nouveauxContacts.Add(new Contact
                {
                    source_id = sourceId,
                    nom_client = nomClient,
                    id_client = idClient > 0 ? idClient : null,
                    civilite = fields[2].Trim(),
                    langue = fields[3].Trim(),
                    nom = nom,
                    prenom = fields[5].Trim(),
                    fonction = fields[6].Trim(),
                    email = fields[7].Trim(),
                    telephone = fields[8].Trim(),
                    mobile = fields[9].Trim(),
                    fax = fields[10].Trim(),
                    newsletter = fields[11].Trim(),
                    commentaire = fields[12].Trim(),
                    droit_tarif = fields[13].Trim(),
                    droit_validation = fields[14].Trim(),
                    droit_commandes = fields[15].Trim(),
                    present_facture = fields[16].Trim(),
                    lien_token = fields[17].Trim(),
                });

                idsExistants.Add(sourceId);
            }

            _context.Contacts.AddRange(nouveauxContacts);
            await _context.SaveChangesAsync();

            result.Added = nouveauxContacts.Count;
            return result;
        }

        // Parseur CSV complet (pas ligne par ligne) : délimiteur ';', champs entre '"',
        // guillemets doublés "" comme échappement, gère les retours à la ligne à l'intérieur
        // d'un champ entre guillemets (sinon ces enregistrements seraient coupés en deux).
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
