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
