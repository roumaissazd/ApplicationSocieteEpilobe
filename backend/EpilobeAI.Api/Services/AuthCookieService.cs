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
            // Secure=true (défaut) : backend en https (localhost:7194), frontend en http (localhost:5173)
            // — un schéma différent rend la requête "cross-site" pour les cookies (schemeful same-site),
            // donc SameSite=None (qui exige Secure=true) pour que le cookie soit quand même renvoyé.
            // Jwt:CookieSecure=false (conteneur Docker, tout en http, pas de certificat à gérer) : un
            // cookie "Secure" serait alors silencieusement ignoré par le navigateur (reçu sur une
            // réponse non-https) — on repasse donc à SameSite=Lax, suffisant ici car http des deux
            // côtés + même hôte reste "same-site" au sens des cookies (seul le port diffère).
            var securise = _configuration.GetValue("Jwt:CookieSecure", true);
            response.Cookies.Append(NomCookie, token, new CookieOptions
            {
                HttpOnly = true,
                Secure = securise,
                SameSite = securise ? SameSiteMode.None : SameSiteMode.Lax,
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
