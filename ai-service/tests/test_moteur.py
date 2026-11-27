import numpy as np
import pytest

from app.face_engine import DIMENSION_EMPREINTE, ErreurVisage
from tests.conftest import autre_prise


def test_empreinte_normalisee_de_512_nombres(moteur, visages):
    analyse = moteur.analyser(visages[0])
    assert analyse.empreinte.shape == (DIMENSION_EMPREINTE,)
    assert np.linalg.norm(analyse.empreinte) == pytest.approx(1.0, abs=1e-3)
    assert analyse.score_detection > 0.6


def test_meme_personne_reconnue_malgre_une_autre_prise(moteur, visages):
    a = moteur.analyser(visages[0]).empreinte
    b = moteur.analyser(autre_prise(visages[0])).empreinte
    assert moteur.similarite(a, b) > moteur.settings.seuil_similarite


def test_personnes_differentes_rejetees(moteur, visages):
    empreintes = [moteur.analyser(v).empreinte for v in visages[:3]]
    for i in range(3):
        for j in range(i + 1, 3):
            assert moteur.similarite(empreintes[i], empreintes[j]) < moteur.settings.seuil_similarite


def test_comparer_retient_la_meilleure_reference(moteur, visages):
    refs = [moteur.analyser(v).empreinte for v in visages[:3]]
    sonde = moteur.analyser(autre_prise(visages[1])).empreinte
    score, indice = moteur.comparer(sonde, refs)
    assert indice == 1
    assert score > moteur.settings.seuil_similarite


def test_image_sans_visage(moteur):
    vide = np.full((300, 300, 3), 127, dtype=np.uint8)
    with pytest.raises(ErreurVisage) as e:
        moteur.analyser(vide)
    assert e.value.code == "aucun_visage"


def test_plusieurs_visages_refuses(moteur, photo_groupe):
    with pytest.raises(ErreurVisage) as e:
        moteur.analyser(photo_groupe)
    assert e.value.code == "plusieurs_visages"


def test_octets_qui_ne_sont_pas_une_image(moteur):
    with pytest.raises(ErreurVisage) as e:
        moteur.decoder(b"ceci n'est pas une image")
    assert e.value.code == "image_invalide"


# ------------------------------------------------------------ orientation de la tête
def _points(nez_dx=0.0, nez_y=0.6):
    """5 points d'un visage de face (œil g., œil d., nez, bouche g., bouche d.), écart des yeux = 60 px."""
    return np.array([[70, 100], [130, 100], [100 + nez_dx, 100 + nez_y * 70], [80, 170], [120, 170]], dtype=np.float32)


def test_pose_de_face():
    from app.face_engine import estimer_pose

    yaw, pitch = estimer_pose(_points())
    assert abs(yaw) < 0.01
    assert pitch == pytest.approx(0.6, abs=0.01)


def test_pose_tete_tournee_donne_un_yaw_du_bon_signe():
    from app.face_engine import estimer_pose

    yaw_g, _ = estimer_pose(_points(nez_dx=+15))  # nez vers le côté image-droite = gauche de la personne
    yaw_d, _ = estimer_pose(_points(nez_dx=-15))
    assert yaw_g == pytest.approx(0.25, abs=0.01)
    assert yaw_d == pytest.approx(-0.25, abs=0.01)


def test_pose_tete_levee_ou_baissee():
    from app.face_engine import estimer_pose

    _, haut = estimer_pose(_points(nez_y=0.45))
    _, bas = estimer_pose(_points(nez_y=0.8))
    assert haut < 0.5 < 0.7 < bas


def test_yaw_change_de_signe_sur_une_image_retournee(moteur, visages):
    import cv2

    original = moteur.analyser(visages[0])
    retourne = moteur.analyser(cv2.flip(visages[0], 1))
    assert retourne.yaw == pytest.approx(-original.yaw, abs=0.08)
