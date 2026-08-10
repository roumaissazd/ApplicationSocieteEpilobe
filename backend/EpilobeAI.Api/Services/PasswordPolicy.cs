using System.Text.RegularExpressions;

namespace EpilobeAI.Api.Services
{
    public static class PasswordPolicy
    {
        // Min 7 caractères, 1 minuscule, 1 majuscule, 1 chiffre, 1 caractère spécial parmi * @ - + =
        private static readonly Regex Regle = new(
            @"^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[*@\-+=]).{7,}$",
            RegexOptions.Compiled);

        public const string MessageErreur =
            "Le mot de passe doit contenir au moins 7 caractères, une minuscule, une majuscule, un chiffre et un caractère spécial (* @ - + =).";

        public static bool EstValide(string? motDePasse) =>
            !string.IsNullOrEmpty(motDePasse) && Regle.IsMatch(motDePasse);
    }
}
