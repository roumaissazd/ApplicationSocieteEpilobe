from datetime import time

from app.planification_engine import construire_favoris_par_client, construire_favoris_par_client_et_creneau, creneau, normaliser
from app.schemas import CourseHistoriqueEntree


def test_normaliser_unifie_les_variantes_dapostrophe():
    # Cas réel rencontré : un client avec un historique réel pas reconnu comme favori parce que
    # l'ancien import et le nouveau n'utilisaient pas le même caractère d'apostrophe.
    assert normaliser("CROUS DE L'ACADEMIE DE VERSAILLES") == normaliser("CROUS DE L’ACADEMIE DE VERSAILLES")
    assert normaliser("CROUS DE L'ACADEMIE DE VERSAILLES") == normaliser("Crous de l’Académie de Versailles")


def test_normaliser_ignore_ponctuation_courante():
    assert normaliser("Dupont, Jean.") == normaliser("DUPONT JEAN")
    assert normaliser("Dupont-Martin") == normaliser("Dupont Martin")
    assert normaliser("Société (Agence Paris)") == normaliser("Societe Agence Paris")
    assert normaliser("Dupont & Fils") == normaliser("Dupont Fils")


def test_normaliser_ignore_accents_casse_et_espaces():
    assert normaliser("  Société Générale  ") == normaliser("SOCIETE GENERALE")


def test_normaliser_texte_vide():
    assert normaliser(None) == ""
    assert normaliser("   ") == ""


def test_favori_reconnu_malgre_apostrophe_differente():
    historique = [
        CourseHistoriqueEntree(nom_client="CROUS DE L'ACADEMIE DE VERSAILLES", chauffeur="Mohamed Guerdaoui"),
        CourseHistoriqueEntree(nom_client="CROUS DE L'ACADEMIE DE VERSAILLES", chauffeur="Mohamed Guerdaoui"),
    ]
    favoris = construire_favoris_par_client(historique)

    # La réservation utilise une apostrophe typographique différente de l'historique importé.
    favori_trouve = favoris.get(normaliser("Crous de l’Académie de Versailles"))

    assert favori_trouve is not None
    assert favori_trouve.most_common(1)[0][0] == "Mohamed Guerdaoui"


def test_creneau_matin_vs_apres_midi():
    assert creneau(time(6, 59)) == "matin"
    assert creneau(time(11, 59)) == "matin"
    assert creneau(time(12, 0)) == "apres_midi"
    assert creneau(time(18, 0)) == "apres_midi"
    assert creneau(None) == "indetermine"


def test_favoris_par_client_et_creneau_separe_matin_et_apres_midi():
    historique = [
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Lazhar", heure_debut=time(7, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Ramdan", heure_debut=time(17, 0)),
    ]
    favoris = construire_favoris_par_client_et_creneau(historique)
    par_creneau = favoris[normaliser("Academie")]

    assert par_creneau["matin"]["Lazhar"] == 1
    assert "Ramdan" not in par_creneau["matin"]
    assert par_creneau["apres_midi"]["Ramdan"] == 1
    assert "Lazhar" not in par_creneau["apres_midi"]
