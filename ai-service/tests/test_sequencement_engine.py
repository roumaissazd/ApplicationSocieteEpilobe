from datetime import date, time

import pytest

from app.config import Settings
from app.schemas import ChauffeurCandidatEntree, CourseHistoriqueEntree, ReservationSequencage
from app.sequencement_engine import _distance_km, sequencer

JOUR = date(2026, 1, 5)


def test_distance_km_none_si_une_coordonnee_manque():
    assert _distance_km(None, (48.8566, 2.3522)) is None
    assert _distance_km((48.8566, 2.3522), None) is None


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
        groq_api_key="cle-groq-test",
        groq_api_url="https://groq.example.invalid/chat/completions",
        groq_model="modele-test",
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

    resultat = sequencer(reservations, historique, chauffeurs, reglages)

    par_id = {r.id_reservation: r for r in resultat.affectations}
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

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].id_dossier_propose == 40


def test_type_vehicule_insensible_a_la_casse_et_aux_accents(reglages):
    # Bug réel rencontré : "RAMPE" (demandé) vs "Rampe" (historique) — deux écritures différentes
    # du même type de véhicule ne doivent pas être vues comme incompatibles.
    reservation = _reservation(7, "Nouveau Client", "10:00", vehicule="RAMPE")
    historique = [CourseHistoriqueEntree(nom_client="X", chauffeur="Nadia", type_vehicule="Rampe")]
    chauffeurs = [ChauffeurCandidatEntree(id_dossier=40, nom="Nadia")]

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].id_dossier_propose == 40
    assert resultat.affectations[0].statut == "Proposee"


def test_client_regulier_fait_exception_au_type_de_vehicule(reglages):
    # Jean Dupont a toujours été conduit par Nadia (3 courses ensemble), toujours avec un véhicule
    # noté différemment selon les imports ("Monospace" côté historique). La nouvelle réservation
    # demande "Van" (un intitulé que Nadia n'a jamais conduit mot pour mot) : l'historique répété
    # avec ce client précis doit suffire à proposer Nadia quand même.
    reservation = _reservation(8, "Jean Dupont", "10:00", vehicule="Van")
    historique = [
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Nadia", type_vehicule="Monospace"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Nadia", type_vehicule="Monospace"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Nadia", type_vehicule="Monospace"),
    ]
    chauffeurs = [ChauffeurCandidatEntree(id_dossier=50, nom="Nadia")]

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].id_dossier_propose == 50
    assert resultat.affectations[0].statut == "Proposee"


def test_pas_assez_de_courses_ensemble_pas_dexception(reglages):
    # Une seule course commune (sous le seuil) : pas assez pour faire exception, la contrainte de
    # véhicule stricte s'applique toujours.
    reservation = _reservation(9, "Jean Dupont", "10:00", vehicule="Van")
    historique = [CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Nadia", type_vehicule="Monospace")]
    chauffeurs = [ChauffeurCandidatEntree(id_dossier=50, nom="Nadia")]

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].id_dossier_propose is None
    assert resultat.affectations[0].statut == "NouveauClient"


def test_deuxieme_chauffeur_le_plus_frequent_prefere_a_un_inconnu(reglages):
    # Jean Dupont a été conduit 3 fois par Ali, 1 fois par Marc. Si Ali n'est pas candidat ce
    # jour-là (absent, déjà complet...), Marc — qui a quand même un peu d'historique avec ce
    # client — doit rester préféré à un chauffeur qui ne l'a jamais conduit.
    reservation = _reservation(10, "Jean Dupont", "10:00")
    historique = [
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah"),
        CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Marc Petit"),
    ]
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=20, nom="Marc Petit"),
        ChauffeurCandidatEntree(id_dossier=99, nom="Chauffeur Inconnu"),
    ]

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].id_dossier_propose == 20


def test_favori_du_matin_distinct_du_favori_du_soir(reglages):
    # Cas réel rencontré : un même client toujours conduit par Lazhar le matin (aller) et par
    # Ramdan le soir (retour). Un favori calculé toutes heures confondues verrait un partage 50/50
    # et ne préférerait ni l'un ni l'autre ; distingué par créneau, chacun doit rester le favori
    # évident sur SON créneau.
    historique = [
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Lazhar", heure_debut=time(7, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Lazhar", heure_debut=time(7, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Lazhar", heure_debut=time(7, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Ramdan", heure_debut=time(17, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Ramdan", heure_debut=time(17, 0)),
        CourseHistoriqueEntree(nom_client="Academie", chauffeur="Ramdan", heure_debut=time(17, 0)),
    ]
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=1, nom="Lazhar"),
        ChauffeurCandidatEntree(id_dossier=2, nom="Ramdan"),
    ]

    resultat_matin = sequencer([_reservation(11, "Academie", "07:00")], historique, chauffeurs, reglages)
    assert resultat_matin.affectations[0].id_dossier_propose == 1

    resultat_soir = sequencer([_reservation(12, "Academie", "17:00")], historique, chauffeurs, reglages)
    assert resultat_soir.affectations[0].id_dossier_propose == 2


def test_aucun_chauffeur_compatible_reste_manuel(reglages):
    reservation = _reservation(4, "Client", "10:00", vehicule="Van")
    historique = [CourseHistoriqueEntree(nom_client="X", chauffeur="Sami", type_vehicule="Berline")]
    chauffeurs = [ChauffeurCandidatEntree(id_dossier=30, nom="Sami")]

    resultat = sequencer([reservation], historique, chauffeurs, reglages)

    assert resultat.affectations[0].statut == "NouveauClient"
    assert resultat.affectations[0].id_dossier_propose is None
    assert resultat.gain_pourcentage == 0.0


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

    resultat = sequencer(reservations, historique, chauffeurs, reglages)

    par_id = {r.id_reservation: r for r in resultat.affectations}
    assert par_id[5].statut == "Proposee" and par_id[6].statut == "Proposee"
    chauffeurs_choisis = {par_id[5].id_dossier_propose, par_id[6].id_dossier_propose}
    assert chauffeurs_choisis == {10, 20}


def test_sans_reservation_renvoie_liste_vide(reglages):
    resultat = sequencer([], [], [], reglages)
    assert resultat.affectations == []
    assert resultat.gain_pourcentage == 0.0


def test_gain_positif_quand_loptimisation_evite_un_grand_detour(reglages):
    # Même favori (Ali) pour les trois, et Ali est libre pour les trois (horaires espacés) : un
    # dispatch "à la main" les lui donnerait donc toutes dans l'ordre où elles arrivent, y compris
    # le grand aller-retour Paris -> Lille -> Paris. L'IA, elle, doit éviter ce détour (ou le confier
    # à un autre chauffeur compatible), donc un trajet total nettement plus court.
    reservations = [
        _reservation(1, "Jean Dupont", "08:00", lat=48.86, lon=2.35),  # Paris
        _reservation(2, "Jean Dupont", "11:00", lat=50.63, lon=3.06),  # Lille (loin)
        _reservation(3, "Jean Dupont", "14:00", lat=48.87, lon=2.36),  # Paris (tout proche de #1)
    ]
    historique = [CourseHistoriqueEntree(nom_client="Jean Dupont", chauffeur="Ali Ben Salah")] * 3
    chauffeurs = [
        ChauffeurCandidatEntree(id_dossier=10, nom="Ali Ben Salah"),
        ChauffeurCandidatEntree(id_dossier=20, nom="Marc Petit"),
    ]

    resultat = sequencer(reservations, historique, chauffeurs, reglages)

    assert resultat.km_total_optimise < resultat.km_total_naif
    assert resultat.gain_pourcentage > 0
