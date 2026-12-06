using EpilobeAI.Api.Services;

namespace EpilobeAI.Api.Tests;

public class PoseVisageTests
{
    [Theory]
    [InlineData(PoseVisage.Face, true)]
    [InlineData(PoseVisage.Gauche, true)]
    [InlineData(null, true)]
    [InlineData("diagonale", false)]
    public void EstValide_ReconnaitLesEtapesConnuesEtLeNull(string? etape, bool attendu)
    {
        Assert.Equal(attendu, PoseVisage.EstValide(etape));
    }

    [Theory]
    [InlineData(PoseVisage.Face, 0.0, 0.62, null, null)]
    [InlineData(PoseVisage.Face, 0.30, 0.62, null, "Regarde droit vers la caméra.")]
    [InlineData(PoseVisage.Gauche, 0.05, 0.62, null, "Tourne un peu plus la tête vers ta gauche.")]
    [InlineData(PoseVisage.Gauche, 0.30, 0.62, null, null)]
    [InlineData(PoseVisage.Gauche, 0.90, 0.62, null, "Tourne un peu moins : garde les deux yeux visibles.")]
    [InlineData(PoseVisage.Droite, -0.05, 0.62, null, "Tourne un peu plus la tête vers ta droite.")]
    [InlineData(PoseVisage.Droite, -0.30, 0.62, null, null)]
    [InlineData(PoseVisage.Droite, -0.90, 0.62, null, "Tourne un peu moins : garde les deux yeux visibles.")]
    [InlineData(PoseVisage.Haut, 0.30, 0.62, null, "Garde le visage de face et lève seulement le menton.")]
    [InlineData(PoseVisage.Haut, 0.0, 0.40, null, null)]
    [InlineData(PoseVisage.Haut, 0.0, 0.60, null, "Lève un peu plus le menton.")]
    [InlineData(PoseVisage.Bas, 0.30, 0.80, null, "Garde le visage de face et baisse seulement le menton.")]
    [InlineData(PoseVisage.Bas, 0.0, 0.80, null, null)]
    [InlineData(PoseVisage.Bas, 0.0, 0.65, null, "Baisse un peu plus le menton.")]
    [InlineData(PoseVisage.Haut, 0.0, 0.40, 0.50, null)]
    [InlineData("inconnue", 0.0, 0.0, null, null)]
    public void Verifier_RenvoieLaConsigneAttenduePourChaquePose(
        string etape, double yaw, double pitch, double? pitchDeFace, string? attendu)
    {
        Assert.Equal(attendu, PoseVisage.Verifier(etape, yaw, pitch, pitchDeFace));
    }
}
