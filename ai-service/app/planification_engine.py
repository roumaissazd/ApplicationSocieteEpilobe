"""Signaux tirés de l'historique réel (db_mission, côté .NET), réutilisés par le séquenceur OR-Tools
(voir sequencement_engine.py) : le chauffeur favori de chaque client, et les types de véhicule que
chaque chauffeur a déjà conduits (aucun des deux n'est stocké comme attribut fixe en base).
"""

from __future__ import annotations

import unicodedata
from collections import Counter, defaultdict

from .schemas import CourseHistoriqueEntree


def normaliser(texte: str | None) -> str:
    """Compare les noms sans accents, casse ni espaces en trop (les exports ne sont jamais homogènes)."""
    if not texte or not texte.strip():
        return ""
    sans_accent = "".join(
        c for c in unicodedata.normalize("NFD", texte.strip().upper()) if unicodedata.category(c) != "Mn"
    )
    return " ".join(sans_accent.split())


def construire_favoris_par_client(historique: list[CourseHistoriqueEntree]) -> dict[str, Counter]:
    """nom de client normalisé -> compteur {nom chauffeur: nombre de courses}, toutes confondues."""
    par_client: dict[str, Counter] = defaultdict(Counter)
    for course in historique:
        chauffeur = course.chauffeur.strip()
        if chauffeur:
            par_client[normaliser(course.nom_client)][chauffeur] += 1
    return par_client


def construire_types_vehicule_par_chauffeur(historique: list[CourseHistoriqueEntree]) -> dict[str, set[str]]:
    """nom de chauffeur normalisé -> ensemble des types de véhicule qu'il a déjà conduits."""
    par_chauffeur: dict[str, set[str]] = defaultdict(set)
    for course in historique:
        chauffeur = course.chauffeur.strip()
        if chauffeur and course.type_vehicule and course.type_vehicule.strip():
            par_chauffeur[normaliser(chauffeur)].add(course.type_vehicule.strip())
    return par_chauffeur
