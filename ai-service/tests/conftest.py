"""Fixtures : visages issus de l'image d'exemple fournie avec InsightFace (aucune image personnelle dans le dépôt)."""

import cv2
import numpy as np
import pytest
from insightface.data import get_image

from app.config import Settings
from app.face_engine import FaceEngine
from app.main import creer_application

CLE = "cle-de-test"


@pytest.fixture(scope="session")
def reglages() -> Settings:
    # Seuil de taille abaissé : les visages de l'image d'exemple sont petits.
    return Settings(
        api_key=CLE,
        model_name="buffalo_l",
        det_size=640,
        seuil_similarite=0.45,
        score_detection_min=0.6,
        taille_visage_min=40,
        taille_image_max=5 * 1024 * 1024,
        nominatim_url="https://nominatim.example.invalid/search",
        nominatim_user_agent="EpilobeAI-Test/1.0",
        nominatim_delai_secondes=0.0,
        vitesse_moyenne_kmh=30.0,
        marge_defaut_minutes=30,
        groq_api_key="cle-groq-test",
        groq_api_url="https://groq.example.invalid/chat/completions",
        groq_model="modele-test",
    )


@pytest.fixture(scope="session")
def moteur(reglages) -> FaceEngine:
    m = FaceEngine(reglages)
    m.charger()
    return m


@pytest.fixture(scope="session")
def photo_groupe() -> np.ndarray:
    return get_image("t1")


def _recadrer(image: np.ndarray, boite, marge: float = 0.6) -> np.ndarray:
    x1, y1, x2, y2 = (int(v) for v in boite)
    l, h = x2 - x1, y2 - y1
    x1, x2 = max(0, int(x1 - marge * l)), min(image.shape[1], int(x2 + marge * l))
    y1, y2 = max(0, int(y1 - marge * h)), min(image.shape[0], int(y2 + marge * h))
    return image[y1:y2, x1:x2]


@pytest.fixture(scope="session")
def visages(moteur, photo_groupe) -> list[np.ndarray]:
    """Un recadrage par personne, trié de gauche à droite (visages bien détectés uniquement)."""
    trouves = sorted(moteur._app.get(photo_groupe), key=lambda f: f.bbox[0])
    bons = [f for f in trouves if f.det_score > 0.8]
    assert len(bons) >= 3, "l'image d'exemple doit contenir au moins 3 visages nets"
    return [_recadrer(photo_groupe, f.bbox) for f in bons]


def jpeg(image: np.ndarray, qualite: int = 90) -> bytes:
    ok, tampon = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, qualite])
    assert ok
    return tampon.tobytes()


def autre_prise(image: np.ndarray) -> np.ndarray:
    """Simule une 2e capture de la même personne : luminosité plus faible, taille réduite, compression."""
    sombre = cv2.convertScaleAbs(image, alpha=0.75, beta=-5)
    petit = cv2.resize(sombre, None, fx=0.85, fy=0.85, interpolation=cv2.INTER_AREA)
    return cv2.imdecode(np.frombuffer(jpeg(petit, 70), np.uint8), cv2.IMREAD_COLOR)


@pytest.fixture()
def client(reglages, moteur):
    from fastapi.testclient import TestClient

    with TestClient(creer_application(reglages, moteur)) as c:
        yield c


@pytest.fixture()
def en_tetes():
    return {"X-API-Key": CLE}
