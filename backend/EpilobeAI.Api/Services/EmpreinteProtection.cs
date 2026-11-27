using System.Security.Cryptography;

namespace EpilobeAI.Api.Services
{
    // Une empreinte faciale est une donnée biométrique : on ne la stocke jamais en clair. Chiffrement
    // AES-256-GCM (confidentialité + détection de toute altération). L'id de l'utilisateur est lié au chiffré
    // (données authentifiées associées) : copier l'empreinte d'un compte vers un autre la rendrait illisible.
    // Format stocké : nonce (12 octets) | étiquette d'authentification (16) | chiffré.
    public interface IEmpreinteProtection
    {
        byte[] Proteger(float[] empreinte, int idUtilisateur);

        float[] Reveler(byte[] protege, int idUtilisateur);
    }

    public class EmpreinteProtection : IEmpreinteProtection
    {
        private const int TailleNonce = 12;
        private const int TailleEtiquette = 16;

        private readonly byte[] _cle;

        public EmpreinteProtection(IConfiguration configuration)
        {
            var base64 = configuration["FaceId:EncryptionKey"];
            if (string.IsNullOrWhiteSpace(base64))
            {
                throw new InvalidOperationException(
                    "FaceId:EncryptionKey manquante (clé AES-256 en base64, à mettre dans appsettings.Development.json).");
            }

            _cle = Convert.FromBase64String(base64);
            if (_cle.Length != 32)
            {
                throw new InvalidOperationException("FaceId:EncryptionKey doit faire 32 octets (AES-256).");
            }
        }

        public byte[] Proteger(float[] empreinte, int idUtilisateur)
        {
            var clair = new byte[empreinte.Length * sizeof(float)];
            Buffer.BlockCopy(empreinte, 0, clair, 0, clair.Length);

            var nonce = RandomNumberGenerator.GetBytes(TailleNonce);
            var chiffre = new byte[clair.Length];
            var etiquette = new byte[TailleEtiquette];

            using var aes = new AesGcm(_cle, TailleEtiquette);
            aes.Encrypt(nonce, clair, chiffre, etiquette, DonneesAssociees(idUtilisateur));

            var resultat = new byte[TailleNonce + TailleEtiquette + chiffre.Length];
            nonce.CopyTo(resultat, 0);
            etiquette.CopyTo(resultat, TailleNonce);
            chiffre.CopyTo(resultat, TailleNonce + TailleEtiquette);
            return resultat;
        }

        public float[] Reveler(byte[] protege, int idUtilisateur)
        {
            var nonce = protege.AsSpan(0, TailleNonce);
            var etiquette = protege.AsSpan(TailleNonce, TailleEtiquette);
            var chiffre = protege.AsSpan(TailleNonce + TailleEtiquette);
            var clair = new byte[chiffre.Length];

            using var aes = new AesGcm(_cle, TailleEtiquette);
            aes.Decrypt(nonce, chiffre, etiquette, clair, DonneesAssociees(idUtilisateur));

            var empreinte = new float[clair.Length / sizeof(float)];
            Buffer.BlockCopy(clair, 0, empreinte, 0, clair.Length);
            return empreinte;
        }

        private static byte[] DonneesAssociees(int idUtilisateur) => BitConverter.GetBytes(idUtilisateur);
    }
}
