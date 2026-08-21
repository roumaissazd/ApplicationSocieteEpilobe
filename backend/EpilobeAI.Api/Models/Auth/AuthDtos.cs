namespace EpilobeAI.Api.Models.Auth
{
    public record RegisterRequest(string Nom, string Email, string MotDePasse);

    public record LoginRequest(string Email, string MotDePasse);

    public record AuthResponse(string Token, string Nom, string Email, string Role);

    public record MotDePasseOublieRequest(string Email);

    public record ReinitialiserMotDePasseRequest(string Token, string NouveauMotDePasse);
}
