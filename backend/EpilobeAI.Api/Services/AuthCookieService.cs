namespace EpilobeAI.Api.Services
{
    public interface IAuthCookieService
    {
        void Definir(HttpResponse response, string token);
        void Effacer(HttpResponse response);
    }

    // Le token JWT voyage désormais en cookie httpOnly plutôt que dans le corps JSON de connexion
    // (voir AuthController/FaceIdAuthController) : aucun script JS, qu'il soit à nous ou injecté par
    // une faille XSS ailleurs dans l'app, ne peut jamais le lire — seul le navigateur le renvoie, tout
    // seul, à chaque requête vers l'API.
    public class AuthCookieService : IAuthCookieService
    {
        public const string NomCookie = "epilobeai_token";

        private readonly IConfiguration _configuration;

        public AuthCookieService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public void Definir(HttpResponse response, string token)
        {
            var heuresExpiration = double.Parse(_configuration["Jwt:ExpireHours"] ?? "8");
            response.Cookies.Append(NomCookie, token, new CookieOptions
            {
                HttpOnly = true,
                Secure = true,
                // None (pas Lax) : le frontend tourne en http (localhost:5173) et le backend en https
                // (localhost:7194). Un schéma différent rend la requête "cross-site" pour les cookies
                // (schemeful same-site, appliqué par défaut par les navigateurs), même sur le même nom
                // d'hôte — un cookie Lax ne serait alors jamais renvoyé sur les appels fetch(). None
                // exige Secure=true, déjà en place.
                SameSite = SameSiteMode.None,
                Path = "/",
                Expires = DateTimeOffset.UtcNow.AddHours(heuresExpiration),
            });
        }

        public void Effacer(HttpResponse response)
        {
            response.Cookies.Delete(NomCookie, new CookieOptions { Path = "/" });
        }
    }
}
