"""Configuration du service, lue dans les variables d'environnement (voir .env.example)."""

import os
from dataclasses import dataclass


def _flottant(nom: str, defaut: float) -> float:
    return float(os.environ.get(nom, defaut))


def _entier(nom: str, defaut: int) -> int:
    return int(os.environ.get(nom, defaut))


@dataclass(frozen=True)
class Settings:
    # Clé partagée avec l'API .NET (en-tête X-API-Key). Le service n'est jamais appelé par le navigateur.
    api_key: str
    # Modèle InsightFace : « buffalo_l » = détection SCRFD + reconnaissance ArcFace (ResNet-50, 512 dimensions).
    model_name: str
    # Taille d'analyse du détecteur (plus grand = voit les petits visages, mais plus lent).
    det_size: int
    # Similarité cosinus à partir de laquelle deux visages sont jugés identiques. Valeur de départ prudente :
    # elle sera calibrée sur des données réelles (courbe ROC, taux d'égale erreur) dans l'évaluation.
    seuil_similarite: float
    # Qualité minimale exigée d'une photo (sinon l'empreinte serait peu fiable).
    score_detection_min: float
    taille_visage_min: int
    # Taille maximale d'une image reçue (octets).
    taille_image_max: int

    # Géocodage (Nominatim/OpenStreetMap — gratuit, pas de clé, mais ~1 requête/seconde).
    nominatim_url: str
    nominatim_user_agent: str
    nominatim_delai_secondes: float
    # Planification : vitesse moyenne supposée pour estimer un temps de trajet à partir d'une
    # distance à vol d'oiseau (pas de moteur de routage réel) et marge par défaut quand une
    # adresse n'a pas pu être géocodée.
    vitesse_moyenne_kmh: float
    marge_defaut_minutes: int

    # Assistant IA (chat "Notes internes") : LLM Groq (gratuit, compatible API OpenAI), appelé avec
    # function calling pour que les réponses passent toujours par une vraie requête .NET (jamais
    # une donnée inventée). Clé perso de l'utilisateur, créée sur console.groq.com.
    groq_api_key: str
    groq_api_url: str
    groq_model: str

    @staticmethod
    def depuis_env() -> "Settings":
        return Settings(
            api_key=os.environ.get("AI_SERVICE_API_KEY", ""),
            model_name=os.environ.get("FACE_MODEL_NAME", "buffalo_l"),
            det_size=_entier("FACE_DET_SIZE", 640),
            seuil_similarite=_flottant("FACE_THRESHOLD", 0.45),
            score_detection_min=_flottant("FACE_MIN_DET_SCORE", 0.6),
            taille_visage_min=_entier("FACE_MIN_SIZE", 80),
            taille_image_max=_entier("FACE_MAX_IMAGE_BYTES", 5 * 1024 * 1024),
            nominatim_url=os.environ.get("NOMINATIM_URL", "https://nominatim.openstreetmap.org/search"),
            nominatim_user_agent=os.environ.get("NOMINATIM_USER_AGENT", "EpilobeAI-PFE/1.0"),
            nominatim_delai_secondes=_flottant("NOMINATIM_DELAI_SECONDES", 1.0),
            vitesse_moyenne_kmh=_flottant("VITESSE_MOYENNE_KMH", 30.0),
            marge_defaut_minutes=_entier("MARGE_DEFAUT_MINUTES", 30),
            groq_api_key=os.environ.get("GROQ_API_KEY", ""),
            groq_api_url=os.environ.get("GROQ_API_URL", "https://api.groq.com/openai/v1/chat/completions"),
            groq_model=os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b"),
        )
