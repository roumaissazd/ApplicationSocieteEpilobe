namespace EpilobeAI.Api.Models.Auth
{
    public record RegisterRequest(string Nom, string Email, string MotDePasse);

    public record LoginRequest(string Email, string MotDePasse);

    // Jamais de token ici : il voyage en cookie httpOnly (voir AuthCookieService), jamais visible
    // depuis le JavaScript de la page.
    public record AuthResponse(string Nom, string Email, string Role);

    public record MotDePasseOublieRequest(string Email);

    public record ReinitialiserMotDePasseRequest(string Token, string NouveauMotDePasse);
}
