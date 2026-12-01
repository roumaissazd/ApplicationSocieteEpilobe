using System.Globalization;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using EpilobeAI.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace EpilobeAI.Api.Services
{
    public interface IAssistantIaService
    {
        Task<string> DiscuterAsync(string messageUtilisateur, IReadOnlyList<(string Role, string Contenu)> historique);
    }

    // Le LLM (Groq) est injoignable, arrêté ou mal configuré (voir ai-service/).
    public class AssistantIndisponibleException : Exception
    {
        public AssistantIndisponibleException(string message, Exception? inner = null) : base(message, inner) { }
    }

    // Bulle d'assistant IA flottante (voir AssistantController) : un LLM (Groq, voir
    // ai-service/app/assistant_engine.py) qui ne répond jamais sur les clients/chauffeurs/réservations
    // sans appeler une vraie fonction ici — seul ce service a accès à la base. L'IA ne fournit que des
    // filtres simples (client, période, chauffeur, statut, opération voulue) ; c'est ce service qui
    // construit la vraie requête EF Core, jamais de SQL écrit par l'IA elle-même.
    public class AssistantIaService : IAssistantIaService
    {
        // Filet de sécurité contre une boucle outil → réponse → outil qui ne convergerait jamais.
        private const int MaxIterations = 4;
        private const int LimiteParDefaut = 10;
        private const int LimiteMax = 50;

        private static readonly JsonSerializerOptions OptionsJson = new(JsonSerializerDefaults.Web);

        private static readonly List<OutilDto> Outils = new()
        {
            new OutilDto(
                "obtenir_contact",
                "Renvoie les coordonnées (téléphone, email, adresse) d'une personne ou d'une " +
                "entreprise à partir d'un nom — cherche à la fois parmi les clients, les contacts " +
                "(personnes liées à un client) et les chauffeurs en une seule fois.",
                new
                {
                    type = "object",
                    properties = new { nom = new { type = "string", description = "Nom de la personne ou de l'entreprise (ou une partie)." } },
                    required = new[] { "nom" },
                }),
            new OutilDto(
                "interroger_courses",
                "Recherche des courses (passées = historique, ou à venir = en cours de planification) " +
                "avec des filtres optionnels, et renvoie soit la liste, soit un total, soit le chauffeur " +
                "le plus fréquent selon ces filtres.",
                new
                {
                    type = "object",
                    properties = new
                    {
                        nom_client = new { type = "string", description = "Nom du client (ou une partie)." },
                        nom_chauffeur = new { type = "string", description = "Nom du chauffeur (ou une partie)." },
                        dossier = new { type = "string", description = "Numéro de dossier exact d'une course précise." },
                        date_debut = new { type = "string", description = "Date de début, format AAAA-MM-JJ." },
                        date_fin = new { type = "string", description = "Date de fin, format AAAA-MM-JJ. Pour une date unique, mettre la même valeur que date_debut." },
                        heure = new { type = "string", description = "Heure exacte recherchée, format HH:MM, si la question en donne une." },
                        statut = new { type = "string", description = "Statut recherché, ex. 'Annulé', 'Validee'." },
                        operation = new
                        {
                            type = "string",
                            @enum = new[] { "lister", "compter", "chauffeur_plus_frequent" },
                            description = "'lister' pour le détail des courses, 'compter' pour un nombre, 'chauffeur_plus_frequent' pour savoir qui conduit le plus souvent.",
                        },
                        limite = new { type = "integer", description = "Nombre maximum de résultats pour 'lister' (défaut 10, max 50)." },
                    },
                    required = new[] { "operation" },
                }),
        };

        private readonly AppDbContext _context;
        private readonly HttpClient _http;
        private readonly ILogger<AssistantIaService> _log;

        public AssistantIaService(AppDbContext context, HttpClient http, ILogger<AssistantIaService> log)
        {
            _context = context;
            _http = http;
            _log = log;
        }

        public async Task<string> DiscuterAsync(string messageUtilisateur, IReadOnlyList<(string Role, string Contenu)> historique)
        {
            // Les tours précédents sont déjà résolus (pas d'appel d'outil en attente à rejouer) :
            // seuls rôle + contenu suffisent pour donner à l'IA la mémoire de la conversation.
            var messages = historique
                .Select(h => new MessageDto(h.Role, h.Contenu, null, null, null))
                .ToList();
            messages.Add(new MessageDto("user", messageUtilisateur, null, null, null));

            for (var i = 0; i < MaxIterations; i++)
            {
                var reponse = await AppelerAssistantAsync(new AssistantRequeteDto(messages, Outils));

                if (reponse.Type == "reponse")
                {
                    return string.IsNullOrWhiteSpace(reponse.Texte) ? "Je n'ai pas de réponse à donner." : reponse.Texte;
                }

                if (reponse.Type != "appel_outil" || string.IsNullOrWhiteSpace(reponse.NomOutil))
                {
                    return "Désolé, je n'ai pas compris la demande.";
                }

                var resultat = await ExecuterOutilAsync(reponse.NomOutil, reponse.Arguments);
                messages.Add(new MessageDto("assistant", null, reponse.NomOutil, reponse.IdAppel, reponse.Arguments));
                messages.Add(new MessageDto("tool", resultat, null, reponse.IdAppel, null));
            }

            return "Désolé, je n'ai pas réussi à répondre à cette question (trop d'étapes nécessaires).";
        }

        private Task<string> ExecuterOutilAsync(string nom, Dictionary<string, object?>? arguments)
        {
            var args = arguments ?? new Dictionary<string, object?>();
            string? Champ(string cle) =>
                args.TryGetValue(cle, out var v) && v is not null ? v.ToString()?.Trim() : null;

            return nom switch
            {
                "obtenir_contact" => ObtenirContactAsync(Champ("nom")),
                "interroger_courses" => InterrogerCoursesAsync(args),
                _ => Task.FromResult(JsonSerializer.Serialize(new { erreur = $"Outil inconnu : {nom}" })),
            };
        }

        // Cherche un nom dans les trois sources (contacts, clients, chauffeurs) EN UNE SEULE FOIS —
        // volontairement pas trois outils séparés : demander à l'IA de deviner "client ou chauffeur ?"
        // puis d'essayer l'autre outil si le premier échoue s'est révélé peu fiable en pratique (elle
        // ne réessaie pas toujours). Ici le choix est déterministe, fait par le code, pas par l'IA.
        private async Task<string> ObtenirContactAsync(string? nom)
        {
            if (string.IsNullOrWhiteSpace(nom))
            {
                return JsonSerializer.Serialize(new { erreur = "nom manquant." });
            }

            var terme = nom.ToLower();

            // Nom et prénom sont des champs séparés (contacts ET chauffeurs) : un terme complet
            // ("Jean Dupont") ne matche ni l'un ni l'autre pris isolément, il faut aussi comparer au
            // nom complet reconstitué dans les deux ordres.
            var contact = await _context.Contacts
                .Where(c =>
                    c.nom_client.ToLower().Contains(terme) ||
                    c.nom.ToLower().Contains(terme) ||
                    c.prenom.ToLower().Contains(terme) ||
                    (c.prenom + " " + c.nom).ToLower().Contains(terme) ||
                    (c.nom + " " + c.prenom).ToLower().Contains(terme))
                .Select(c => new { c.nom_client, nomContact = $"{c.prenom} {c.nom}".Trim(), c.email, telephone = c.telephone, mobile = c.mobile })
                .FirstOrDefaultAsync();
            if (contact != null) return JsonSerializer.Serialize(new { trouve = true, type = "contact", contact }, OptionsJson);

            var client = await _context.Clients
                .Where(c => c.nom_client.ToLower().Contains(terme))
                .Select(c => new { c.nom_client, c.email, telephone = c.tel_fixe })
                .FirstOrDefaultAsync();
            if (client != null) return JsonSerializer.Serialize(new { trouve = true, type = "client", contact = client }, OptionsJson);

            // Champs bruts seulement dans la requête : composer l'adresse (Where + Join) dans une
            // projection EF Core fait échouer la traduction SQL (testé — exception à la traduction).
            var dossier = await _context.ChauffeurDossiers
                .Where(d =>
                    d.nom.ToLower().Contains(terme) ||
                    d.prenom.ToLower().Contains(terme) ||
                    (d.prenom + " " + d.nom).ToLower().Contains(terme) ||
                    (d.nom + " " + d.prenom).ToLower().Contains(terme))
                .Select(d => new { d.nom, d.prenom, d.email, telephoneFixe = d.telephone_fixe, telephoneMobile = d.telephone_mobile, d.adresse, d.code_postal, d.ville })
                .FirstOrDefaultAsync();
            if (dossier != null)
            {
                var contactChauffeur = new
                {
                    nomChauffeur = $"{dossier.prenom} {dossier.nom}".Trim(),
                    dossier.email,
                    dossier.telephoneFixe,
                    dossier.telephoneMobile,
                    adresse = string.Join(", ", new[] { dossier.adresse, dossier.code_postal, dossier.ville }.Where(s => !string.IsNullOrWhiteSpace(s))),
                };
                return JsonSerializer.Serialize(new { trouve = true, type = "chauffeur", contact = contactChauffeur }, OptionsJson);
            }

            // Aucune correspondance exacte (même partielle) dans aucune des trois sources : propose
            // les noms réels les plus proches (typo probable) — à l'IA de les confirmer avec
            // l'utilisateur plutôt que d'en choisir un elle-même (voir PROMPT_SYSTEME côté ai-service).
            var suggestions = await SuggestionsContactAsync(nom);
            return JsonSerializer.Serialize(new
            {
                trouve = false,
                message = $"Aucun client, contact ou chauffeur trouvé pour '{nom}'.",
                suggestions,
            });
        }

        private async Task<List<string>> SuggestionsContactAsync(string terme)
        {
            var nomsClients = await _context.Clients.Select(c => c.nom_client).Distinct().ToListAsync();
            var contacts = await _context.Contacts
                .Select(c => new { c.nom_client, nomContact = $"{c.prenom} {c.nom}".Trim() })
                .Distinct()
                .ToListAsync();
            var nomsChauffeurs = await _context.ChauffeurDossiers
                .Select(d => $"{d.prenom} {d.nom}".Trim())
                .Distinct()
                .ToListAsync();

            var candidats = nomsClients
                .Concat(contacts.Select(c => c.nom_client))
                .Concat(contacts.Select(c => c.nomContact))
                .Concat(nomsChauffeurs);
            return TrouverSuggestions(terme, candidats);
        }

        private record LigneCourse(string Dossier, DateOnly Date, TimeOnly? Heure, string NomClient, string? Chauffeur, string Statut);

        private async Task<string> InterrogerCoursesAsync(Dictionary<string, object?> args)
        {
            string? Chaine(string cle) => args.TryGetValue(cle, out var v) && v is not null ? v.ToString()?.Trim() : null;

            var nomClient = Chaine("nom_client");
            var nomChauffeur = Chaine("nom_chauffeur");
            var dossier = Chaine("dossier");
            var statut = Chaine("statut");
            var operation = Chaine("operation") ?? "lister";
            DateOnly? dateDebut = DateOnly.TryParse(Chaine("date_debut"), out var dd) ? dd : null;
            DateOnly? dateFin = DateOnly.TryParse(Chaine("date_fin"), out var df) ? df : null;
            var limite = Math.Clamp(int.TryParse(Chaine("limite"), out var l) ? l : LimiteParDefaut, 1, LimiteMax);

            var missions = _context.Missions.AsQueryable();
            var reservations = _context.Reservations.AsQueryable();

            if (!string.IsNullOrWhiteSpace(nomClient))
            {
                var terme = nomClient.ToLower();
                missions = missions.Where(m => m.nom_client.ToLower().Contains(terme));
                reservations = reservations.Where(r => r.nom_client.ToLower().Contains(terme));
            }
            if (!string.IsNullOrWhiteSpace(nomChauffeur))
            {
                // Nom et prénom sont deux champs séparés côté historique : un terme complet
                // ("Jean Dupont") ne matche ni l'un ni l'autre pris isolément.
                var terme = nomChauffeur.ToLower();
                missions = missions.Where(m =>
                    (m.nom_chauffeur != null && m.nom_chauffeur.ToLower().Contains(terme)) ||
                    (m.prenom_chauffeur != null && m.prenom_chauffeur.ToLower().Contains(terme)) ||
                    ((m.prenom_chauffeur ?? "") + " " + (m.nom_chauffeur ?? "")).ToLower().Contains(terme) ||
                    ((m.nom_chauffeur ?? "") + " " + (m.prenom_chauffeur ?? "")).ToLower().Contains(terme));
                reservations = reservations.Where(r => r.chauffeur_final != null && r.chauffeur_final.ToLower().Contains(terme));
            }
            if (!string.IsNullOrWhiteSpace(dossier))
            {
                missions = missions.Where(m => m.dossier == dossier);
                reservations = reservations.Where(r => r.dossier == dossier);
            }
            if (dateDebut is not null)
            {
                missions = missions.Where(m => m.date_mission >= dateDebut);
                reservations = reservations.Where(r => r.date_course >= dateDebut);
            }
            if (dateFin is not null)
            {
                missions = missions.Where(m => m.date_mission <= dateFin);
                reservations = reservations.Where(r => r.date_course <= dateFin);
            }
            if (!string.IsNullOrWhiteSpace(statut))
            {
                missions = missions.Where(m => m.statut.ToLower() == statut.ToLower());
                reservations = reservations.Where(r => r.statut.ToLower() == statut.ToLower());
            }

            switch (operation)
            {
                case "compter":
                {
                    var total = await missions.CountAsync() + await reservations.CountAsync();
                    if (total == 0 && (nomClient != null || nomChauffeur != null))
                    {
                        var suggestions = await SuggestionsNomAsync(nomClient, nomChauffeur);
                        return JsonSerializer.Serialize(new { operation, total, suggestions });
                    }
                    return JsonSerializer.Serialize(new { operation, total });
                }

                case "chauffeur_plus_frequent":
                {
                    var depuisMissions = await missions
                        .Where(m => m.nom_chauffeur != null)
                        .GroupBy(m => new { m.nom_chauffeur, m.prenom_chauffeur })
                        .Select(g => new { chauffeur = $"{g.Key.prenom_chauffeur} {g.Key.nom_chauffeur}".Trim(), nombre = g.Count() })
                        .OrderByDescending(x => x.nombre)
                        .Take(5)
                        .ToListAsync();
                    var depuisReservations = await reservations
                        .Where(r => r.chauffeur_final != null)
                        .GroupBy(r => r.chauffeur_final)
                        .Select(g => new { chauffeur = g.Key!, nombre = g.Count() })
                        .OrderByDescending(x => x.nombre)
                        .Take(5)
                        .ToListAsync();

                    var fusion = new Dictionary<string, int>();
                    foreach (var ligne in depuisMissions.Concat(depuisReservations.Select(r => new { r.chauffeur, r.nombre })))
                    {
                        fusion[ligne.chauffeur] = fusion.GetValueOrDefault(ligne.chauffeur) + ligne.nombre;
                    }
                    var top = fusion.OrderByDescending(x => x.Value).Take(3)
                        .Select(x => new { chauffeur = x.Key, nombreCourses = x.Value })
                        .ToList();

                    if (top.Count == 0 && (nomClient != null || nomChauffeur != null))
                    {
                        var suggestions = await SuggestionsNomAsync(nomClient, nomChauffeur);
                        return JsonSerializer.Serialize(new { operation, resultats = top, suggestions });
                    }
                    return JsonSerializer.Serialize(new { operation, resultats = top });
                }

                default: // "lister"
                {
                    var listeMissions = await missions
                        .OrderByDescending(m => m.date_mission)
                        .Take(limite)
                        .Select(m => new LigneCourse(
                            m.dossier, m.date_mission, m.heure_debut, m.nom_client,
                            (m.nom_chauffeur ?? m.prenom_chauffeur) != null ? $"{m.prenom_chauffeur} {m.nom_chauffeur}".Trim() : null,
                            m.statut))
                        .ToListAsync();
                    var listeReservations = await reservations
                        .OrderByDescending(r => r.date_course)
                        .Take(limite)
                        .Select(r => new LigneCourse(r.dossier, r.date_course, r.heure_debut, r.nom_client, r.chauffeur_final, r.statut))
                        .ToListAsync();

                    var fusion = listeMissions.Concat(listeReservations)
                        .OrderByDescending(x => x.Date)
                        .Take(limite)
                        .ToList();

                    if (fusion.Count == 0 && (nomClient != null || nomChauffeur != null))
                    {
                        var suggestions = await SuggestionsNomAsync(nomClient, nomChauffeur);
                        return JsonSerializer.Serialize(new { operation, nombre = 0, resultats = fusion, suggestions }, OptionsJson);
                    }
                    return JsonSerializer.Serialize(new { operation, nombre = fusion.Count, resultats = fusion }, OptionsJson);
                }
            }
        }

        // Noms réels les plus proches (client et/ou chauffeur) quand un filtre ne correspond à rien —
        // probablement une faute de frappe plutôt qu'une vraie absence de données.
        private async Task<List<string>> SuggestionsNomAsync(string? nomClient, string? nomChauffeur)
        {
            var suggestions = new List<string>();
            if (nomClient != null)
            {
                var noms = await _context.Missions.Select(m => m.nom_client)
                    .Concat(_context.Reservations.Select(r => r.nom_client))
                    .Distinct()
                    .ToListAsync();
                suggestions.AddRange(TrouverSuggestions(nomClient, noms));
            }
            if (nomChauffeur != null)
            {
                var nomsChauffeurs = await _context.Missions
                    .Where(m => m.nom_chauffeur != null)
                    .Select(m => $"{m.prenom_chauffeur} {m.nom_chauffeur}".Trim())
                    .Distinct()
                    .ToListAsync();
                var nomsFinal = await _context.Reservations
                    .Where(r => r.chauffeur_final != null)
                    .Select(r => r.chauffeur_final!)
                    .Distinct()
                    .ToListAsync();
                suggestions.AddRange(TrouverSuggestions(nomChauffeur, nomsChauffeurs.Concat(nomsFinal)));
            }
            return suggestions;
        }

        // Compare sans accents/casse/ponctuation (même principe que le service IA Python — voir
        // ai-service/app/planification_engine.normaliser) : une faute de frappe ne doit pas être vue
        // comme un nom totalement différent.
        private static string Normaliser(string texte)
        {
            var sansAccent = texte.Normalize(NormalizationForm.FormD);
            var filtre = new StringBuilder();
            foreach (var c in sansAccent)
            {
                if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark) continue;
                filtre.Append(char.IsLetterOrDigit(c) ? char.ToUpperInvariant(c) : ' ');
            }
            return string.Join(' ', filtre.ToString().Split(' ', StringSplitOptions.RemoveEmptyEntries));
        }

        private static int DistanceLevenshtein(string a, string b)
        {
            var d = new int[a.Length + 1, b.Length + 1];
            for (var i = 0; i <= a.Length; i++) d[i, 0] = i;
            for (var j = 0; j <= b.Length; j++) d[0, j] = j;
            for (var i = 1; i <= a.Length; i++)
            {
                for (var j = 1; j <= b.Length; j++)
                {
                    var cout = a[i - 1] == b[j - 1] ? 0 : 1;
                    d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + cout);
                }
            }
            return d[a.Length, b.Length];
        }

        // Seuil proportionnel à la longueur (ex. 2 fautes tolérées sur un nom de ~6-9 lettres) : assez
        // souple pour une vraie faute de frappe, assez strict pour ne pas proposer n'importe quoi.
        private static List<string> TrouverSuggestions(string terme, IEnumerable<string> candidats, int max = 3)
        {
            var normalise = Normaliser(terme);
            if (normalise.Length == 0) return new List<string>();
            var seuil = Math.Max(2, normalise.Length / 3);

            return candidats
                .Select(c => new { Original = c, Distance = DistanceLevenshtein(normalise, Normaliser(c)) })
                .Where(x => x.Distance <= seuil)
                .OrderBy(x => x.Distance)
                .Select(x => x.Original)
                .Distinct()
                .Take(max)
                .ToList();
        }

        private async Task<AssistantReponseDto> AppelerAssistantAsync(AssistantRequeteDto requete)
        {
            HttpResponseMessage reponse;
            try
            {
                reponse = await _http.PostAsJsonAsync("/v1/assistant/discuter", requete, OptionsJson);
            }
            catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException)
            {
                _log.LogError(ex, "Assistant IA (Groq) injoignable.");
                throw new AssistantIndisponibleException("L'assistant IA est indisponible.", ex);
            }

            using (reponse)
            {
                if (!reponse.IsSuccessStatusCode)
                {
                    _log.LogError("Assistant IA : réponse {Statut}.", (int)reponse.StatusCode);
                    throw new AssistantIndisponibleException("L'assistant IA est indisponible.");
                }

                return (await reponse.Content.ReadFromJsonAsync<AssistantReponseDto>(OptionsJson))!;
            }
        }

        private record OutilDto(string Nom, string Description, object Parametres);

        private record MessageDto(string Role, string? Contenu, string? NomOutil, string? IdAppel, Dictionary<string, object?>? Arguments);

        private record AssistantRequeteDto(List<MessageDto> Messages, List<OutilDto> Outils);

        private record AssistantReponseDto(string Type, string? Texte, string? NomOutil, Dictionary<string, object?>? Arguments, string? IdAppel);
    }
}
