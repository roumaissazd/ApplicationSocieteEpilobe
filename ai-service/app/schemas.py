"""Formats JSON échangés avec l'API .NET (clés en camelCase, comme le reste de l'application)."""

from datetime import date, time

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class Base(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class SanteReponse(Base):
    statut: str
    pret: bool
    modele: str
    version: str


class EmpreinteReponse(Base):
    empreinte: list[float]
    dimension: int
    modele: str
    score_detection: float
    taille_visage: int
    boite: list[int]
    yaw: float
    pitch: float


class VerificationReponse(Base):
    correspond: bool
    score: float
    seuil: float
    indice_meilleure_reference: int
    modele: str
    yaw: float
    pitch: float


class ErreurReponse(Base):
    code: str
    message: str


class GeocodageRequete(Base):
    adresses: list[str]


class ResultatGeocodage(Base):
    adresse: str
    latitude: float | None
    longitude: float | None
    trouve: bool


class GeocodageReponse(Base):
    resultats: list[ResultatGeocodage]


class CourseHistoriqueEntree(Base):
    nom_client: str
    chauffeur: str
    # Type de véhicule réellement utilisé pour cette course passée (ex: "Berline", "PMR") —
    # sert à déduire les types que chaque chauffeur sait conduire (pas de valeur fixe en base).
    type_vehicule: str | None = None
    # Heure de départ de cette course passée — sert à distinguer un favori du matin d'un favori du
    # soir pour un même client (voir planification_engine._creneau), un même client pouvant être
    # suivi par un chauffeur différent selon le moment de la journée.
    heure_debut: time | None = None


class ChauffeurCandidatEntree(Base):
    id_dossier: int
    nom: str
    # Position de départ supposée pour la journée (adresse du dossier chauffeur, géocodée côté .NET).
    latitude: float | None = None
    longitude: float | None = None


class ReservationSequencage(Base):
    id_reservation: int
    nom_client: str
    date_course: date
    heure_debut: time | None
    latitude_prise_en_charge: float | None = None
    longitude_prise_en_charge: float | None = None
    latitude_destination: float | None = None
    longitude_destination: float | None = None
    type_vehicule_demande: str | None = None


class SequencementRequete(Base):
    reservations: list[ReservationSequencage]
    historique: list[CourseHistoriqueEntree]
    chauffeurs: list[ChauffeurCandidatEntree]


class AffectationReponse(Base):
    id_reservation: int
    statut: str
    id_dossier_propose: int | None
    chauffeur_propose: str | None
    nombre_courses_historique: int | None
    favoris_historique: str | None
    raison_ia: str
    # Distance (km, à vol d'oiseau) entre la fin de la course précédente du même chauffeur ce
    # jour-là et la prise en charge de cette réservation — None si pas de course précédente ce
    # jour-là, ou si une des deux adresses n'a pas pu être géocodée.
    distance_km_precedente: float | None = None


class SequencementReponse(Base):
    affectations: list[AffectationReponse]
    # Chiffre l'apport de l'optimisation géographique OR-Tools : km total de trajets à vide (entre
    # deux courses d'un même chauffeur) avec l'affectation optimisée, contre une affectation "à la
    # main" (favori du client si libre, sinon premier chauffeur compatible libre — sans réflexion sur
    # l'enchaînement géographique). Voir sequencement_engine._affectation_naive.
    km_total_optimise: float
    km_total_naif: float
    gain_pourcentage: float


class MessageConversation(Base):
    # "system" | "user" | "assistant" | "tool" (voir assistant_engine.discuter).
    role: str
    contenu: str | None = None
    # Présents uniquement sur un message role="assistant" qui demandait un appel d'outil, ou sur le
    # message role="tool" qui renvoie son résultat — relient la demande à sa réponse. `arguments` doit
    # reprendre exactement ce que l'IA avait demandé : Groq rejette (400) un historique où le message
    # "assistant" ayant déclenché l'appel n'a pas son `tool_calls` d'origine.
    nom_outil: str | None = None
    id_appel: str | None = None
    arguments: dict | None = None


class OutilDisponible(Base):
    nom: str
    description: str
    # JSON Schema des paramètres (format attendu par l'API Groq/OpenAI "tools").
    parametres: dict


class AssistantRequete(Base):
    messages: list[MessageConversation]
    outils: list[OutilDisponible]


class AssistantReponse(Base):
    # "reponse" (texte final) ou "appel_outil" (le backend .NET doit exécuter une vraie requête).
    type: str
    texte: str | None = None
    nom_outil: str | None = None
    arguments: dict | None = None
    id_appel: str | None = None


class PointHistoriqueEntree(Base):
    date: date
    nombre: int


class PrevisionRequete(Base):
    historique: list[PointHistoriqueEntree]
    horizon_jours: int = 14


class PointValidationReponse(Base):
    date: date
    reel: int
    base: float
    predit: float


class PointPrevisionReponse(Base):
    date: date
    predit: float


class ComparaisonModeleReponse(Base):
    nom: str
    mae: float


class PrevisionReponse(Base):
    validation: list[PointValidationReponse]
    previsions: list[PointPrevisionReponse]
    mae_modele: float
    mae_base: float
    # 100 - l'erreur moyenne du modèle rapportée au volume réel moyen de la validation — une façon
    # plus parlante qu'une erreur absolue d'exprimer la fiabilité du modèle. Voir prevision_engine.prevoir.
    precision_pourcentage: float
    # Classement de plusieurs modèles sur la même validation (même découpe train/test, mêmes
    # features), du meilleur au moins bon — permet de vérifier que le modèle utilisé n'est pas
    # arbitraire. Voir prevision_engine.comparer_modeles.
    comparaison_modeles: list[ComparaisonModeleReponse]


class IndicateurJournee(Base):
    libelle: str
    valeur: str


class ResumeJourneeRequete(Base):
    # Jour résumé, déjà écrit en toutes lettres par le backend (ex. « vendredi 5 décembre 2026 »).
    jour: str
    # Date du jour réel (même format) : permet au LLM de savoir si la journée est passée (bilan) ou à venir.
    aujourd_hui: str | None = None
    # Chiffres réels calculés par le backend .NET depuis la base : le LLM ne fait que les rédiger.
    indicateurs: list[IndicateurJournee]
    points_attention: list[str] = []


class ResumeJourneeReponse(Base):
    texte: str
