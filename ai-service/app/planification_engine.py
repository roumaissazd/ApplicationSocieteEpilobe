"""Signaux tirés de l'historique réel (db_mission, côté .NET), réutilisés par le séquenceur OR-Tools
(voir sequencement_engine.py) : le chauffeur favori de chaque client, et les types de véhicule que
chaque chauffeur a déjà conduits (aucun des deux n'est stocké comme attribut fixe en base).
"""

from __future__ import annotations

import re
import unicodedata
from collections import Counter, defaultdict
from datetime import time

from .schemas import CourseHistoriqueEntree

# N'importe quel caractère qui n'est pas une lettre (déjà passée en majuscule sans accent) ou un
# chiffre : apostrophes (droite, typographique...), tirets, points, virgules, parenthèses, etc.
# Deux exports du même client n'utilisent jamais forcément la même ponctuation d'un import à
# l'autre (ex. "CROUS DE L'ACADEMIE" vs "CROUS DE L’ACADEMIE", ou "DUPONT-MARTIN" vs
# "DUPONT MARTIN") — sans ignorer tout ça, un historique pourtant identique ne serait jamais
# reconnu comme favori.
_NON_ALPHANUMERIQUE = re.compile(r"[^A-Z0-9]+")


def normaliser(texte: str | None) -> str:
    """Compare les noms sans accents, casse, ponctuation ni espaces en trop (les exports ne sont
    jamais homogènes d'un import à l'autre)."""
    if not texte or not texte.strip():
        return ""
    sans_accent = "".join(
        c for c in unicodedata.normalize("NFD", texte.strip().upper()) if unicodedata.category(c) != "Mn"
    )
    sans_ponctuation = _NON_ALPHANUMERIQUE.sub(" ", sans_accent)
    return " ".join(sans_ponctuation.split())


def construire_favoris_par_client(historique: list[CourseHistoriqueEntree]) -> dict[str, Counter]:
    """nom de client normalisé -> compteur {nom chauffeur: nombre de courses}, toutes confondues."""
    par_client: dict[str, Counter] = defaultdict(Counter)
    for course in historique:
        chauffeur = course.chauffeur.strip()
        if chauffeur:
            par_client[normaliser(course.nom_client)][chauffeur] += 1
    return par_client


def creneau(heure: time | None) -> str:
    """Repère grossier matin / après-midi : un même client peut être suivi par un chauffeur
    différent selon le moment de la journée (ex. l'aller le matin, le retour le soir par un
    autre chauffeur) — un favori calculé toutes heures confondues raterait ce genre de partage."""
    if heure is None:
        return "indetermine"
    return "matin" if heure.hour < 12 else "apres_midi"


def construire_favoris_par_client_et_creneau(
    historique: list[CourseHistoriqueEntree],
) -> dict[str, dict[str, Counter]]:
    """(client normalisé, créneau) -> compteur {nom chauffeur: nombre de courses} — même principe
    que construire_favoris_par_client, mais distingue matin et après-midi/soir pour un même
    client."""
    par_client: dict[str, dict[str, Counter]] = defaultdict(lambda: defaultdict(Counter))
    for course in historique:
        chauffeur = course.chauffeur.strip()
        if chauffeur:
            par_client[normaliser(course.nom_client)][creneau(course.heure_debut)][chauffeur] += 1
    return par_client


def construire_types_vehicule_par_chauffeur(historique: list[CourseHistoriqueEntree]) -> dict[str, set[str]]:
    """nom de chauffeur normalisé -> ensemble des types de véhicule (eux aussi normalisés) qu'il a
    déjà conduits — même logique que pour les noms de client : "Rampe" et "RAMPE" ne doivent pas
    être vus comme deux types différents."""
    par_chauffeur: dict[str, set[str]] = defaultdict(set)
    for course in historique:
        chauffeur = course.chauffeur.strip()
        if chauffeur and course.type_vehicule and course.type_vehicule.strip():
            par_chauffeur[normaliser(chauffeur)].add(normaliser(course.type_vehicule))
    return par_chauffeur
