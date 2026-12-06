using EpilobeAI.Api.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;

namespace EpilobeAI.Api.Tests;

public class AuthCookieServiceTests
{
    private static AuthCookieService NouveauService(bool? cookieSecure = null)
    {
        var donnees = new Dictionary<string, string?> { ["Jwt:ExpireHours"] = "8" };
        if (cookieSecure is not null) donnees["Jwt:CookieSecure"] = cookieSecure.Value.ToString();
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(donnees).Build();
        return new AuthCookieService(configuration);
    }

    [Fact]
    public void Definir_SecureParDefaut_UtiliseSameSiteNoneEtSecure()
    {
        var service = NouveauService();
        var contexte = new DefaultHttpContext();

        service.Definir(contexte.Response, "jeton-abc");

        var cookie = contexte.Response.Headers.SetCookie.ToString();
        Assert.Contains("epilobeai_token=jeton-abc", cookie);
        Assert.Contains("secure", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("samesite=none", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Definir_CookieSecureFalse_UtiliseSameSiteLaxSansSecure()
    {
        var service = NouveauService(cookieSecure: false);
        var contexte = new DefaultHttpContext();

        service.Definir(contexte.Response, "jeton-abc");

        var cookie = contexte.Response.Headers.SetCookie.ToString();
        Assert.Contains("samesite=lax", cookie, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("secure", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Definir_DefinitUneExpirationDansLeFutur()
    {
        var service = NouveauService();
        var contexte = new DefaultHttpContext();

        service.Definir(contexte.Response, "jeton-abc");

        var cookie = contexte.Response.Headers.SetCookie.ToString();
        Assert.Contains("expires=", cookie, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public void Effacer_SupprimeLeCookie()
    {
        var service = NouveauService();
        var contexte = new DefaultHttpContext();

        service.Effacer(contexte.Response);

        var cookie = contexte.Response.Headers.SetCookie.ToString();
        Assert.Contains("epilobeai_token=", cookie);
        Assert.Contains("expires=Thu, 01 Jan 1970", cookie, StringComparison.OrdinalIgnoreCase);
    }
}
