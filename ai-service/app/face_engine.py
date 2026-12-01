"""Moteur de reconnaissance faciale : détection, contrôle qualité, empreinte (embedding) et comparaison.

Pipeline (InsightFace, exécuté sur ONNX Runtime) :
  1. détection du visage et de ses 5 points clés            (SCRFD, `det_10g.onnx`)
  2. alignement du visage sur un gabarit standard 112×112
  3. empreinte de 512 nombres normalisée                    (ArcFace ResNet-50, `w600k_r50.onnx`)
  4. comparaison par similarité cosinus (produit scalaire des empreintes normalisées)
"""

from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np

from .config import Settings

DIMENSION_EMPREINTE = 512


class ErreurVisage(Exception):
    """Erreur « métier » (photo inexploitable) : renvoyée telle quelle au client avec un code stable."""

    def __init__(self, code: str, message: str, statut: int = 422):
        super().__init__(message)
        self.code = code
        self.message = message
        self.statut = statut


@dataclass(frozen=True)
class VisageAnalyse:
    empreinte: np.ndarray  # 512 flottants, norme 1
    score_detection: float
    boite: tuple[int, int, int, int]  # x1, y1, x2, y2 en pixels
    taille: int  # plus petit côté de la boîte, en pixels
    # Orientation de la tête (voir estimer_pose). yaw > 0 : tête tournée vers SA gauche ; yaw < 0 : vers sa droite.
    yaw: float
    # Rapport nez/bouche (~0,55-0,7 de face) : diminue quand on lève la tête, augmente quand on la baisse.
    pitch: float


def estimer_pose(points: np.ndarray) -> tuple[float, float]:
    """Orientation de la tête d'après les 5 points clés (œil g., œil d., nez, bouche g., bouche d.) de l'image.

    Estimation légère sans modèle 3D, suffisante pour vérifier qu'une personne a bien tourné la tête :
      - yaw   = décalage horizontal du nez par rapport au milieu des yeux, en distances inter-oculaires.
                ≈ 0 de face ; ≈ ±0,2 à 20°-30° ; l'image n'est PAS en miroir : le côté image-droite est la
                gauche de la personne, donc yaw > 0 = la personne tourne la tête vers sa gauche.
      - pitch = position verticale du nez entre la ligne des yeux (0) et celle de la bouche (1).
    """
    oeil_g, oeil_d, nez, bouche_g, bouche_d = (np.asarray(p, dtype=np.float32) for p in points)
    milieu_yeux = (oeil_g + oeil_d) / 2
    distance_yeux = float(np.linalg.norm(oeil_d - oeil_g)) or 1.0
    milieu_bouche = (bouche_g + bouche_d) / 2
    hauteur = float(milieu_bouche[1] - milieu_yeux[1]) or 1.0
    yaw = float((nez[0] - milieu_yeux[0]) / distance_yeux)
    pitch = float((nez[1] - milieu_yeux[1]) / hauteur)
    return yaw, pitch


class FaceEngine:
    def __init__(self, settings: Settings):
        self.settings = settings
        self._app = None

    @property
    def pret(self) -> bool:
        return self._app is not None

    def charger(self) -> None:
        # Import tardif : charger InsightFace est lent, on ne le fait qu'au démarrage du service.
        from insightface.app import FaceAnalysis

        app = FaceAnalysis(
            name=self.settings.model_name,
            allowed_modules=["detection", "recognition"],
            providers=["CPUExecutionProvider"],
        )
        taille = self.settings.det_size
        app.prepare(ctx_id=-1, det_size=(taille, taille))
        self._app = app

    # ------------------------------------------------------------------ image
    def decoder(self, octets: bytes) -> np.ndarray:
        if len(octets) > self.settings.taille_image_max:
            raise ErreurVisage("image_trop_volumineuse", "Image trop volumineuse.", 413)
        image = cv2.imdecode(np.frombuffer(octets, dtype=np.uint8), cv2.IMREAD_COLOR)
        if image is None:
            raise ErreurVisage("image_invalide", "Le fichier n'est pas une image lisible.", 400)
        return image

    # ----------------------------------------------------------------- analyse
    def analyser(self, image: np.ndarray) -> VisageAnalyse:
        """Exige UN seul visage de bonne qualité (sinon on ne sait pas de qui l'on parle)."""
        if self._app is None:
            raise RuntimeError("Modèle non chargé.")

        visages = self._app.get(image)
        if not visages:
            raise ErreurVisage("aucun_visage", "Aucun visage détecté sur la photo.")
        if len(visages) > 1:
            raise ErreurVisage("plusieurs_visages", "Plusieurs visages détectés : une seule personne par photo.")

        visage = visages[0]
        x1, y1, x2, y2 = (int(v) for v in visage.bbox)
        taille = int(min(x2 - x1, y2 - y1))
        score = float(visage.det_score)

        if score < self.settings.score_detection_min:
            raise ErreurVisage("visage_peu_net", "Visage trop flou ou mal éclairé.")
        if taille < self.settings.taille_visage_min:
            raise ErreurVisage("visage_trop_petit", "Visage trop petit : rapproche-toi de la caméra.")

        yaw, pitch = estimer_pose(visage.kps)
        return VisageAnalyse(
            empreinte=np.asarray(visage.normed_embedding, dtype=np.float32),
            score_detection=score,
            boite=(x1, y1, x2, y2),
            taille=taille,
            yaw=yaw,
            pitch=pitch,
        )

    # -------------------------------------------------------------- comparaison
    @staticmethod
    def similarite(a: np.ndarray, b: np.ndarray) -> float:
        """Similarité cosinus entre deux empreintes (−1 à 1 ; plus c'est haut, plus c'est la même personne)."""
        a = np.asarray(a, dtype=np.float32)
        b = np.asarray(b, dtype=np.float32)
        return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b)))

    def comparer(self, sonde: np.ndarray, references: list[np.ndarray]) -> tuple[float, int]:
        """Meilleure similarité entre la photo présentée et les photos enregistrées, et l'indice de celle-ci."""
        scores = [self.similarite(sonde, r) for r in references]
        meilleur = int(np.argmax(scores))
        return scores[meilleur], meilleur
