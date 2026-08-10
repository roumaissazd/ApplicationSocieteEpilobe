namespace EpilobeAI.Api.Models.Auth
{
    public record UtilisateurDto(int IdUtilisateur, string Nom, string Email, string Role, DateTime DateCreation);

    public record UpdateRoleRequest(string Role);

    public record ResetPasswordRequest(string NouveauMotDePasse);
}
