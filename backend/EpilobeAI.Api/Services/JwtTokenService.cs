using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using EpilobeAI.Api.Models;
using Microsoft.IdentityModel.Tokens;

namespace EpilobeAI.Api.Services
{
    public interface IJwtTokenService
    {
        string GenerateToken(Utilisateur utilisateur);
    }

    public class JwtTokenService : IJwtTokenService
    {
        private readonly IConfiguration _configuration;

        public JwtTokenService(IConfiguration configuration)
        {
            _configuration = configuration;
        }

        public string GenerateToken(Utilisateur utilisateur)
        {
            var jwtSection = _configuration.GetSection("Jwt");
            var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSection["Key"]!));
            var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

            var claims = new[]
            {
                new Claim(JwtRegisteredClaimNames.Sub, utilisateur.id_utilisateur.ToString()),
                new Claim(JwtRegisteredClaimNames.Email, utilisateur.email),
                new Claim(ClaimTypes.Name, utilisateur.nom),
                new Claim(ClaimTypes.Role, utilisateur.role),
            };

            var token = new JwtSecurityToken(
                issuer: jwtSection["Issuer"],
                audience: jwtSection["Audience"],
                claims: claims,
                expires: DateTime.UtcNow.AddHours(double.Parse(jwtSection["ExpireHours"] ?? "8")),
                signingCredentials: creds
            );

            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}
