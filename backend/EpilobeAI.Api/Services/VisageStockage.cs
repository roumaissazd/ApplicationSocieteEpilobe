namespace EpilobeAI.Api.Services
{
    // Emplacement des photos de visage sur le disque : App_Data/visages/{id_utilisateur}/ — hors wwwroot,
    // donc non accessible par URL. Le futur service Python lit ce dossier (ou la table
    // db_utilisateur_visage) pour construire les empreintes faciales.
    public static class VisageStockage
    {
        public static string Racine(IWebHostEnvironment environnement) =>
            Path.Combine(environnement.ContentRootPath, "App_Data", "visages");

        public static string Dossier(IWebHostEnvironment environnement, int idUtilisateur) =>
            Path.Combine(Racine(environnement), idUtilisateur.ToString());

        // Supprime toutes les photos d'un utilisateur (suppression du compte ou retrait du consentement).
        public static void SupprimerDossier(IWebHostEnvironment environnement, int idUtilisateur)
        {
            var dossier = Dossier(environnement, idUtilisateur);
            if (Directory.Exists(dossier)) Directory.Delete(dossier, recursive: true);
        }

        // Reconnaît le vrai format d'une image d'après ses premiers octets (l'extension et le Content-Type
        // envoyés par le client ne sont pas fiables). Renvoie null si ce n'est ni JPEG, ni PNG, ni WEBP.
        public static (string Extension, string ContentType)? DetecterFormat(ReadOnlySpan<byte> octets)
        {
            if (octets.Length >= 3 && octets[0] == 0xFF && octets[1] == 0xD8 && octets[2] == 0xFF)
                return (".jpg", "image/jpeg");

            if (octets.Length >= 8 && octets[0] == 0x89 && octets[1] == 0x50 && octets[2] == 0x4E && octets[3] == 0x47
                && octets[4] == 0x0D && octets[5] == 0x0A && octets[6] == 0x1A && octets[7] == 0x0A)
                return (".png", "image/png");

            if (octets.Length >= 12 && octets[0] == 'R' && octets[1] == 'I' && octets[2] == 'F' && octets[3] == 'F'
                && octets[8] == 'W' && octets[9] == 'E' && octets[10] == 'B' && octets[11] == 'P')
                return (".webp", "image/webp");

            return null;
        }
    }
}
