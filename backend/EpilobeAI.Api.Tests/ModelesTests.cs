using System.Reflection;
using EpilobeAI.Api.Models;

namespace EpilobeAI.Api.Tests;

// Modeles EF (db_*) : aucune logique, juste des proprietes exposees a l'ORM. Un test generique par
// reflexion suffit a exercer get+set sur chacune, sans dupliquer des dizaines de proprietes a la main.
public class ModelesTests
{
    [Theory]
    [InlineData(typeof(Planification))]
    [InlineData(typeof(Planif))]
    [InlineData(typeof(Indisponibilite))]
    [InlineData(typeof(Preplanif))]
    [InlineData(typeof(Chauffeur))]
    [InlineData(typeof(CourseDeReference))]
    [InlineData(typeof(CourseHistorique))]
    [InlineData(typeof(Course))]
    [InlineData(typeof(Reservation))]
    [InlineData(typeof(GeocodeCache))]
    [InlineData(typeof(VisageUtilisateur))]
    [InlineData(typeof(Note))]
    [InlineData(typeof(Contact))]
    [InlineData(typeof(ChauffeurDossier))]
    [InlineData(typeof(Mission))]
    public void ExposeToutesSesProprietesEnLectureEtEnEcriture(Type type)
    {
        var instance = Activator.CreateInstance(type)!;

        foreach (var propriete in type.GetProperties(BindingFlags.Public | BindingFlags.Instance))
        {
            if (!propriete.CanWrite || !propriete.CanRead) continue;

            var valeur = ValeurPour(propriete.PropertyType);
            propriete.SetValue(instance, valeur);
            Assert.Equal(valeur, propriete.GetValue(instance));
        }
    }

    private static object? ValeurPour(Type type)
    {
        var typeSousJacent = Nullable.GetUnderlyingType(type) ?? type;

        if (typeSousJacent == typeof(string)) return "valeur";
        if (typeSousJacent == typeof(int)) return 7;
        if (typeSousJacent == typeof(decimal)) return 7.5m;
        if (typeSousJacent == typeof(bool)) return true;
        if (typeSousJacent == typeof(DateOnly)) return new DateOnly(2026, 1, 1);
        if (typeSousJacent == typeof(DateTime)) return new DateTime(2026, 1, 1);

        // Collection ou reference de navigation vers un autre modele EF : null est une valeur valide.
        return null;
    }
}
