using System.Text;
using EpilobeAI.Api.Data;
using EpilobeAI.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public interface IClientImportService
    {
        Task<int> ImportCsvAsync(string path);
    }

    // Import de l'export "Client" (logiciel de gestion EPILOBE), format CSV
    // point-virgule, encodage Windows-1252, colonnes entre guillemets.
    public class ClientImportService : IClientImportService
    {
        private readonly AppDbContext _context;

        public ClientImportService(AppDbContext context)
        {
            Encoding.RegisterProvider(System.Text.CodePagesEncodingProvider.Instance);
            _context = context;
        }

        public async Task<int> ImportCsvAsync(string path)
        {
            var encoding = Encoding.GetEncoding(1252);
            var lines = await File.ReadAllLinesAsync(path, encoding);
            if (lines.Length <= 1)
            {
                return 0;
            }

            var clients = new List<Client>();
            for (var i = 1; i < lines.Length; i++)
            {
                var fields = ParseLine(lines[i]);
                if (fields.Count < 9 || string.IsNullOrWhiteSpace(fields[0]))
                {
                    continue;
                }

                clients.Add(new Client
                {
                    nom_client = fields[0].Trim(),
                    type_compte = LabelTypeCompte(fields[2].Trim()),
                    groupe = fields[3].Trim(),
                    tel_fixe = fields[4].Trim(),
                    email = fields[5].Trim(),
                    exporte_comptabilite = fields[6].Trim(),
                    partenaire = fields[7].Trim(),
                    categorie = fields[8].Trim(),
                });
            }

            _context.Clients.RemoveRange(_context.Clients);
            await _context.Clients.AddRangeAsync(clients);
            await _context.SaveChangesAsync();

            return clients.Count;
        }

        private static string LabelTypeCompte(string code) => code switch
        {
            "%VAL_TCC_PROSPECT%" => "Prospect",
            "%VAL_TCC_EN_COMPTE%" => "En compte",
            "%VAL_TCC_BLOQUE%" => "Bloqué",
            _ => code,
        };

        // Parseur CSV minimal : délimiteur ';', champs entre '"', guillemets doublés "" comme échappement.
        private static List<string> ParseLine(string line)
        {
            var fields = new List<string>();
            var current = new StringBuilder();
            var inQuotes = false;

            for (var i = 0; i < line.Length; i++)
            {
                var c = line[i];

                if (inQuotes)
                {
                    if (c == '"')
                    {
                        if (i + 1 < line.Length && line[i + 1] == '"')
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
                else
                {
                    current.Append(c);
                }
            }

            fields.Add(current.ToString());
            return fields;
        }
    }
}
