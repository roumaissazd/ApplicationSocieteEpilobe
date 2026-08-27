namespace EpilobeAI.Api.Models.Auth
{
    public record MonProfilDto(
        int IdUtilisateur,
        string Nom,
        string Email,
        string Role,
        string? Adresse,
        string? Telephone,
        string? PhotoUrl,
        DateTime DateCreation);

    public record UpdateProfilRequest(string Nom, string Email, string? Adresse, string? Telephone);

    public record ChangerMotDePasseRequest(string MotDePasseActuel, string NouveauMotDePasse);
}
