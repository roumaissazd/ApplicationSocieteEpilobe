namespace EpilobeAI.Api.Services
{
    // Conserve une copie du CSV original à chaque import (en plus des lignes insérées en base) :
    // permet de retrouver exactement ce qui a été envoyé si une ligne pose problème après coup.
    // Hors wwwroot (comme les photos de visage, voir VisageStockage) : jamais accessible par URL.
    public static class ImportArchiveService
    {
        public static string Dossier(IWebHostEnvironment environnement, string categorie) =>
            Path.Combine(environnement.ContentRootPath, "App_Data", "imports", categorie);

        public static async Task ArchiverAsync(
            IWebHostEnvironment environnement,
            string categorie,
            string nomFichierOriginal,
            Stream contenu)
        {
            var dossier = Dossier(environnement, categorie);
            Directory.CreateDirectory(dossier);
            var nomSur = $"{DateTime.UtcNow:yyyyMMdd_HHmmss}_{Path.GetFileName(nomFichierOriginal)}";

            await using var destination = new FileStream(Path.Combine(dossier, nomSur), FileMode.Create);
            await using (contenu)
            {
                await contenu.CopyToAsync(destination);
            }
        }
    }
}
