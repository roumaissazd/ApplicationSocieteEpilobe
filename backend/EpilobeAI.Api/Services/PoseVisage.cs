namespace EpilobeAI.Api.Services
{
    // Étapes de l'enregistrement guidé du Face ID et vérification de l'orientation réelle de la tête
    // (mesurée par le service IA). Les seuils sont volontairement larges pour rester faciles à atteindre.
    public static class PoseVisage
    {
        public const string Face = "face";
        public const string Gauche = "gauche";
        public const string Droite = "droite";
        public const string Haut = "haut";
        public const string Bas = "bas";

        public static readonly string[] Etapes = { Face, Gauche, Droite, Haut, Bas };

        // Yaw : décalage du nez en distances inter-oculaires (≈ 0,15 à 20° de rotation, ≈ 0,25 à 30°).
        private const double YawFaceMax = 0.12;
        private const double YawCoteMin = 0.14;
        private const double YawCoteMax = 0.55;
        private const double YawMaxPourHautBas = 0.20;

        // Pitch : variation du rapport nez/bouche par rapport à la photo « de face ».
        private const double PitchEcartMin = 0.07;
        private const double PitchDeFaceParDefaut = 0.62;

        public static bool EstValide(string? etape) => etape is null || Etapes.Contains(etape);

        // Renvoie null si la pose correspond à l'étape, sinon une consigne à afficher à l'utilisateur.
        public static string? Verifier(string etape, double yaw, double pitch, double? pitchDeFace)
        {
            var reference = pitchDeFace ?? PitchDeFaceParDefaut;

            switch (etape)
            {
                case Face:
                    return Math.Abs(yaw) <= YawFaceMax ? null : "Regarde droit vers la caméra.";

                case Gauche:
                    if (yaw < YawCoteMin) return "Tourne un peu plus la tête vers ta gauche.";
                    return yaw <= YawCoteMax ? null : "Tourne un peu moins : garde les deux yeux visibles.";

                case Droite:
                    if (yaw > -YawCoteMin) return "Tourne un peu plus la tête vers ta droite.";
                    return yaw >= -YawCoteMax ? null : "Tourne un peu moins : garde les deux yeux visibles.";

                case Haut:
                    if (Math.Abs(yaw) > YawMaxPourHautBas) return "Garde le visage de face et lève seulement le menton.";
                    return pitch <= reference - PitchEcartMin ? null : "Lève un peu plus le menton.";

                case Bas:
                    if (Math.Abs(yaw) > YawMaxPourHautBas) return "Garde le visage de face et baisse seulement le menton.";
                    return pitch >= reference + PitchEcartMin ? null : "Baisse un peu plus le menton.";

                default:
                    return null;
            }
        }
    }
}
