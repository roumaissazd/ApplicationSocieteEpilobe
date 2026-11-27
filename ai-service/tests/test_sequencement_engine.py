from datetime import date, time

import pytest

from app.config import Settings
from app.schemas import ChauffeurCandidatEntree, CourseHistoriqueEntree, ReservationSequencage
from app.sequencement_engine import sequencer

JOUR = date(2026, 1, 5)


@pytest.fixture
def reglages() -> Settings:
    return Settings(
        api_key="x",
        model_name="buffalo_l",
        det_size=640,
        seuil_similarite=0.45,
        score_detection_min=0.6,
        taille_visage_min=80,
        taille_image_max=1,
        nominatim_url="https://nominatim.example.invalid/search",
        nominatim_user_agent="test",
        nominatim_delai_secondes=0.0,
        vitesse_moyenne_kmh=30.0,
        marge_defaut_minutes=30,
    )


def _reservation(id_reservation, client, heure, vehicule=None, lat=48.8566, lon=2.3522):
    return ReservationSequencage(
        id_reservation=id_reservation,
        nom_client=client,
        date_course=JOUR,
        heure_debut=time.fromisoformat(heure),
        latitude_prise_en_charge=lat,
        longitude_prise_en_charge=lon,
        latitude_destination=lat,
        longitude_destination=lon,
        type_vehicule_demande=vehicule,
    )


def test_affecte_chacun_a_son_favori_sans_conflit(reglages):
    reservations = [
        _reservation(1, "Jean Dupont", "09:00", lat=48.80, lon=2.30),
        _reservation(2, "Alice Martin", "09:30", lat=48.90, lon=2.40),
    ]
    historique = [
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Alice Martin", chauffeur="Marc Petit"),
        CourseHistoriqueEntree(nom_client="Alice Martin", chauffeur="Marc Petit"),
    ]
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=10, nom="Ali Ben Salah"),
        ChauffeurCandidatEntree(id_dossier=20, nom="Marc Petit"),
    ]

    resultats = sequencer(reservations, historique, chauffeurs, reglages)

    par_id = {r.id_reservation: r for r in resultats}
    assert par_id[1].id_dossier_propose == 10
    assert par_id[1].statut == "Proposee"
    assert par_id[2].id_dossier_propose == 20


def test_type_vehicule_est_une_contrainte_stricte(reglages):
    reservation = _reservation(3, "Nouveau Client", "10:00", vehicule="PMR")
    historique = [
        CourseHistoriqueEntree(nom_client="X", chauffeur="Sami", type_vehicule="Berline"),
        CourseHistoriqueEntree(nom_client="Y", chauffeur="Nadia", type_vehicule="PMR"),
    ]
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=30, nom="Sami"),
        ChauffeurCandidatEntree(id_dossier=40, nom="Nadia"),
    ]

    resultats = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultats[0].id_dossier_propose == 40


def test_aucun_chauffeur_compatible_reste_manuel(reglages):
    reservation = _reservation(4, "Client", "10:00", vehicule="Van")
    historique = [CourseHistoriqueEntree(nom_client="X", chauffeur="Sami", type_vehicule="Berline")]
    chauffeurs = [ChauffeurCandidatEntree(id_dossier=30, nom="Sami")]

    resultats = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultats[0].statut == "NouveauClient"
    assert resultats[0].id_dossier_propose is None


def test_conflit_horaire_oblige_un_autre_chauffeur(reglages):
    # Même favori, deux courses à 5 minutes d'écart mais à ~36 km l'une de l'autre : impossible
    # pour une seule personne. Un second chauffeur compatible doit prendre l'une des deux plutôt
    # que de laisser une réservation sans proposition.
    reservations = [
        _reservation(5, "Jean Dupont", "09:00", lat=48.80, lon=2.30),
        _reservation(6, "Jean Dupont", "09:05", lat=48.80, lon=2.80),
    ]
    historique = [
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
    ]
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=10, nom="Ali Ben Salah"),
        ChauffeurCandidatEntree(id_dossier=20, nom="Marc Petit"),
    ]

    resultats = sequencer(reservations, historique, chauffeurs, reglages)

    par_id = {r.id_reservation: r for r in resultats}
    assert par_id[5].statut == "Proposee" and par_id[6].statut == "Proposee"
    chauffeurs_choisis = {par_id[5].id_dossier_propose, par_id[6].id_dossier_propose}
    assert chauffeurs_choisis == {10, 20}


def test_sans_reservation_renvoie_liste_vide(reglages):
    assert sequencer([], [], [], reglages) == []
