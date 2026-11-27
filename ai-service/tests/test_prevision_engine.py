from datetime import date, timedelta

from app.prevision_engine import _est_ferie, prevoir
from app.schemas import PointHistoriqueEntree


def _serie_avec_motif_hebdomadaire(nombre_jours, depart=date(2024, 1, 1)):
    """Lundi/mardi calmes, week-end chargé — motif clair + un peu de bruit déterministe."""
    base_par_jour = [10, 10, 12, 12, 14, 30, 28]  # lundi..dimanche
    serie = []
    for i in range(nombre_jours):
        jour = depart + timedelta(days=i)
        bruit = (i % 5) - 2  # -2..+2, déterministe (pas de aléatoire dans un test)
        nombre = max(0, base_par_jour[jour.weekday()] + bruit)
        serie.append(PointHistoriqueEntree(date=jour, nombre=nombre))
    return serie


def test_previsions_couvrent_lhorizon_demande():
    historique = _serie_avec_motif_hebdomadaire(200)

    resultat = prevoir(historique, horizon_jours=14)

    assert len(resultat.previsions) == 14
    derniere_date_historique = historique[-1].date
    assert resultat.previsions[0].date == derniere_date_historique + timedelta(days=1)
    assert resultat.previsions[-1].date == derniere_date_historique + timedelta(days=14)
    assert all(p.predit >= 0 for p in resultat.previsions)


def test_validation_porte_sur_les_30_dernieres_entrees():
    historique = _serie_avec_motif_hebdomadaire(200)

    resultat = prevoir(historique, horizon_jours=7)

    assert len(resultat.validation) == 30
    dates_validation = [v.date for v in resultat.validation]
    assert dates_validation == [p.date for p in historique[-30:]]


def test_le_modele_apprend_le_motif_hebdomadaire_mieux_que_la_moyenne_generale():
    # Avec un motif week-end très marqué, un modèle qui apprend le jour de semaine doit faire une
    # meilleure erreur que la moyenne par jour de semaine seule ne serait pas un bon test (la base
    # EST déjà la moyenne par jour) : on vérifie plutôt que le modèle reste proche de cette base
    # (preuve qu'il a bien capté le motif, pas une erreur aberrante) et nettement en dessous d'une
    # moyenne générale naïve (qui ignorerait le jour de semaine).
    historique = _serie_avec_motif_hebdomadaire(300)

    resultat = prevoir(historique, horizon_jours=7)

    valeurs_entrainement = [p.nombre for p in historique[:-30]]
    moyenne_generale_naive = sum(valeurs_entrainement) / len(valeurs_entrainement)
    erreur_moyenne_generale = sum(abs(v.reel - moyenne_generale_naive) for v in resultat.validation) / len(
        resultat.validation
    )

    assert resultat.mae_modele < erreur_moyenne_generale
    assert resultat.mae_modele <= resultat.mae_base + 1.0


def test_historique_court_ne_plante_pas():
    historique = _serie_avec_motif_hebdomadaire(10)

    resultat = prevoir(historique, horizon_jours=5)

    assert len(resultat.previsions) == 5
    assert len(resultat.validation) == 9  # min(30, 10 - 1)


def test_comparaison_modeles_presente_et_triee():
    historique = _serie_avec_motif_hebdomadaire(200)

    resultat = prevoir(historique, horizon_jours=7)

    noms = {c.nom for c in resultat.comparaison_modeles}
    assert noms == {"Base simple (moyenne/jour)", "Régression linéaire", "Random Forest", "Gradient Boosting (utilisé)"}
    maes = [c.mae for c in resultat.comparaison_modeles]
    assert maes == sorted(maes)


def test_sans_validation_comparaison_vide():
    historique = _serie_avec_motif_hebdomadaire(1)

    resultat = prevoir(historique, horizon_jours=5)

    assert resultat.comparaison_modeles == []


def test_jours_feries_francais_reconnus():
    # Dates fixes + mobiles (calculées à partir de Pâques) de quelques années différentes, pour
    # vérifier que l'algorithme de calcul de Pâques (pas juste une liste codée en dur) est correct.
    feries = [
        date(2024, 1, 1),  # Jour de l'an
        date(2024, 4, 1),  # Lundi de Pâques 2024
        date(2024, 5, 9),  # Ascension 2024
        date(2025, 6, 9),  # Lundi de Pentecôte 2025
        date(2023, 12, 25),  # Noël
    ]
    non_feries = [date(2024, 1, 2), date(2024, 4, 2), date(2024, 6, 15)]

    assert all(_est_ferie(d) for d in feries)
    assert not any(_est_ferie(d) for d in non_feries)


def test_le_modele_apprend_leffet_jour_ferie():
    # Demande nettement plus faible les jours fériés, stable le reste du temps : un modèle qui ne
    # verrait pas cette variable prédirait la valeur normale même ces jours-là (comme le ferait la
    # base "moyenne par jour de semaine", qui l'ignore). On vérifie que le modèle, lui, la capte.
    depart = date(2022, 1, 1)
    fin = date(2023, 12, 31)  # les 30 derniers jours (validation) couvrent alors Noël 2023
    jour = depart
    historique = []
    while jour <= fin:
        historique.append(PointHistoriqueEntree(date=jour, nombre=2 if _est_ferie(jour) else 20))
        jour += timedelta(days=1)

    resultat = prevoir(historique, horizon_jours=7)

    feries_val = [v for v in resultat.validation if _est_ferie(v.date)]
    assert feries_val, "la fenêtre de validation (30 derniers jours) doit couvrir un jour férié"
    for v in feries_val:
        assert v.predit < v.base - 5


def test_precision_pourcentage_coherente_avec_la_mae():
    # Le motif hebdomadaire est appris plutôt bien (voir test ci-dessus) : la précision doit donc
    # être une proportion correcte, ni nulle ni artificiellement à 100 %.
    historique = _serie_avec_motif_hebdomadaire(200)

    resultat = prevoir(historique, horizon_jours=7)

    moyenne_reelle = sum(v.reel for v in resultat.validation) / len(resultat.validation)
    attendu = round(max(0.0, min(100.0, 100 * (1 - resultat.mae_modele / moyenne_reelle))), 1)
    assert resultat.precision_pourcentage == attendu
    assert 0.0 < resultat.precision_pourcentage <= 100.0
