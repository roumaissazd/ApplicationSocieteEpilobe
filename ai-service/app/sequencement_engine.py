"""Séquencement OR-Tools : affecte un chauffeur à chaque réservation, en tenant compte du chauffeur
favori du client (historique), de l'enchaînement géographique des courses d'un même chauffeur dans
une même journée (temps de trajet estimé entre la fin d'une course et le début de la suivante), et
du type de véhicule demandé (contrainte stricte — transport adapté, jamais de proposition si le
véhicule ne correspond pas).

C'est un problème de recherche opérationnelle (VRPTW — Vehicle Routing Problem with Time Windows),
pas un modèle entraîné : l'heure de chaque réservation est fixée par le client, seul le chauffeur
assigné à chacune reste à déterminer. Résolu avec OR-Tools (`ortools.constraint_solver.routing`),
un jour à la fois (l'enchaînement n'a de sens qu'à l'intérieur d'une même journée).

Simplification assumée (comme documenté côté .NET) : les temps de trajet sont estimés à partir de la
distance à vol d'oiseau entre coordonnées géocodées et d'une vitesse moyenne — pas un vrai moteur de
routage (OSRM/Google) — et une marge par défaut est utilisée quand une adresse n'a pas pu être géocodée.
"""

from __future__ import annotations

import math
from collections import Counter
from itertools import groupby

from ortools.constraint_solver import pywrapcp, routing_enums_pb2

from .config import Settings
from .planification_engine import construire_favoris_par_client, construire_types_vehicule_par_chauffeur, normaliser
from .schemas import AffectationReponse, ChauffeurCandidatEntree, CourseHistoriqueEntree, ReservationSequencage

# Coût additionnel (en "minutes équivalentes") quand le chauffeur choisi n'est pas le favori
# historique du client : assez grand pour influencer le choix, pas assez pour jamais l'imposer
# si la contrainte de temps/véhicule ne laisse pas d'alternative.
PENALITE_NON_FAVORI = 180
# Coût d'abandon d'une réservation (reste non affectée → affectation manuelle) : nettement plus
# élevé que n'importe quelle combinaison de pénalités normales, pour que le solveur n'y recoure
# que si vraiment personne ne peut la prendre.
PENALITE_ABANDON = 100_000
TOLERANCE_HORAIRE_MINUTES = 2
DUREE_COURSE_PAR_DEFAUT_MINUTES = 15


def sequencer(
    reservations: list[ReservationSequencage],
    historique: list[CourseHistoriqueEntree],
    chauffeurs: list[ChauffeurCandidatEntree],
    reglages: Settings,
) -> list[AffectationReponse]:
    favoris_par_client = construire_favoris_par_client(historique)
    types_par_chauffeur = construire_types_vehicule_par_chauffeur(historique)

    resultats: dict[int, AffectationReponse] = {}
    reservations_triees = sorted(reservations, key=lambda r: r.date_course)
    for _, groupe in groupby(reservations_triees, key=lambda r: r.date_course):
        for affectation in _sequencer_un_jour(
            list(groupe), chauffeurs, favoris_par_client, types_par_chauffeur, reglages
        ):
            resultats[affectation.id_reservation] = affectation

    return [resultats[r.id_reservation] for r in reservations]


def _distance_km(a: tuple[float, float] | None, b: tuple[float, float] | None) -> float | None:
    if a is None or b is None:
        return None
    lat1, lon1, lat2, lon2 = math.radians(a[0]), math.radians(a[1]), math.radians(b[0]), math.radians(b[1])
    d_lat, d_lon = lat2 - lat1, lon2 - lon1
    h = math.sin(d_lat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(d_lon / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def _coords(lat: float | None, lon: float | None) -> tuple[float, float] | None:
    return (lat, lon) if lat is not None and lon is not None else None


def _sans_proposition(reservation: ReservationSequencage, favoris: Counter | None, raison: str) -> AffectationReponse:
    top = favoris.most_common(3) if favoris else []
    return AffectationReponse(
        id_reservation=reservation.id_reservation,
        statut="NouveauClient",
        id_dossier_propose=None,
        chauffeur_propose=None,
        nombre_courses_historique=None,
        favoris_historique=" · ".join(f"{nom} ({n})" for nom, n in top) or None,
        raison_ia=raison,
        distance_km_precedente=None,
    )


def _sequencer_un_jour(
    reservations: list[ReservationSequencage],
    chauffeurs: list[ChauffeurCandidatEntree],
    favoris_par_client: dict[str, Counter],
    types_par_chauffeur: dict[str, set[str]],
    reglages: Settings,
) -> list[AffectationReponse]:
    n = len(reservations)
    favoris_resolus = [favoris_par_client.get(normaliser(r.nom_client)) for r in reservations]

    def vehicule_compatible(chauffeur: ChauffeurCandidatEntree, type_demande: str | None) -> bool:
        if not type_demande or not type_demande.strip():
            return True
        types_connus = types_par_chauffeur.get(normaliser(chauffeur.nom))
        return bool(types_connus) and type_demande.strip() in types_connus

    compat = [[vehicule_compatible(c, r.type_vehicule_demande) for c in chauffeurs] for r in reservations]
    chauffeurs_indices_valides = [j for j in range(len(chauffeurs)) if any(compat[i][j] for i in range(n))]

    if not chauffeurs_indices_valides:
        return [
            _sans_proposition(r, favoris_resolus[i], "Aucun chauffeur compatible (véhicule demandé) — affectation manuelle requise.")
            for i, r in enumerate(reservations)
        ]

    chauffeurs_valides = [chauffeurs[j] for j in chauffeurs_indices_valides]
    nb_vehicules = len(chauffeurs_valides)

    pickup = [_coords(r.latitude_prise_en_charge, r.longitude_prise_en_charge) for r in reservations]
    dropoff = [_coords(r.latitude_destination, r.longitude_destination) for r in reservations]
    heure_minutes = [
        (r.heure_debut.hour * 60 + r.heure_debut.minute) if r.heure_debut else 0 for r in reservations
    ]

    def duree_course(i: int) -> int:
        d = _distance_km(pickup[i], dropoff[i])
        if d is None:
            return DUREE_COURSE_PAR_DEFAUT_MINUTES
        return max(1, round(d / reglages.vitesse_moyenne_kmh * 60))

    def trajet_minutes(a: tuple[float, float] | None, b: tuple[float, float] | None) -> int:
        d = _distance_km(a, b)
        if d is None:
            return reglages.marge_defaut_minutes
        return max(0, round(d / reglages.vitesse_moyenne_kmh * 60))

    # n réservations (index 0..n-1) + un nœud dépôt par chauffeur candidat (départ = arrivée, la
    # journée ne nécessite pas de retour facturé au dépôt — voir le callback de temps ci-dessous).
    departs = [n + v for v in range(nb_vehicules)]
    gestionnaire = pywrapcp.RoutingIndexManager(n + nb_vehicules, nb_vehicules, departs, departs)
    routing = pywrapcp.RoutingModel(gestionnaire)

    def noeud(index: int) -> int:
        return gestionnaire.IndexToNode(index)

    def temps_transit(de_index: int, vers_index: int) -> int:
        de, vers = noeud(de_index), noeud(vers_index)
        if vers >= n:
            return 0  # retour au "dépôt" en fin de journée : pas facturé, peu importe où
        if de >= n:
            vehicule = de - n
            depot_coords = _coords(chauffeurs_valides[vehicule].latitude, chauffeurs_valides[vehicule].longitude)
            return trajet_minutes(depot_coords, pickup[vers]) if depot_coords else 0
        return duree_course(de) + trajet_minutes(dropoff[de], pickup[vers])

    temps_callback = routing.RegisterTransitCallback(temps_transit)
    routing.SetArcCostEvaluatorOfAllVehicles(temps_callback)

    routing.AddDimension(temps_callback, 1440, 1440, False, "Temps")
    dimension_temps = routing.GetDimensionOrDie("Temps")

    for i in range(n):
        idx = gestionnaire.NodeToIndex(i)
        debut = max(0, heure_minutes[i] - TOLERANCE_HORAIRE_MINUTES)
        fin = heure_minutes[i] + TOLERANCE_HORAIRE_MINUTES
        dimension_temps.CumulVar(idx).SetRange(debut, fin)
        routing.AddDisjunction([idx], PENALITE_ABANDON)

        autorises = [v for v in range(nb_vehicules) if compat[i][chauffeurs_indices_valides[v]]]
        routing.SetAllowedVehiclesForIndex(autorises, idx)

    # Pénalité "pas le chauffeur favori" : un coût d'arc différent par véhicule (le même critère
    # temps + une pénalité si la destination de l'arc n'est pas sa réservation favorite).
    for v in range(nb_vehicules):
        nom_normalise = normaliser(chauffeurs_valides[v].nom)

        def cout_vehicule(de_index: int, vers_index: int, v=v, nom_normalise=nom_normalise) -> int:
            base = temps_transit(de_index, vers_index)
            vers = noeud(vers_index)
            if vers >= n:
                return base
            favoris = favoris_resolus[vers]
            est_favori = bool(favoris) and favoris.most_common(1)[0][0] and normaliser(favoris.most_common(1)[0][0]) == nom_normalise
            return base if est_favori else base + PENALITE_NON_FAVORI

        callback_vehicule = routing.RegisterTransitCallback(cout_vehicule)
        routing.SetArcCostEvaluatorOfVehicle(callback_vehicule, v)

    parametres = pywrapcp.DefaultRoutingSearchParameters()
    parametres.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    parametres.time_limit.FromSeconds(5)

    solution = routing.SolveWithParameters(parametres)
    if solution is None:
        return [
            _sans_proposition(r, favoris_resolus[i], "Aucune affectation faisable trouvée pour cette journée — affectation manuelle requise.")
            for i, r in enumerate(reservations)
        ]

    return _extraire_affectations(
        reservations, chauffeurs_valides, favoris_resolus, pickup, dropoff, gestionnaire, routing, solution, n
    )


def _extraire_affectations(
    reservations: list[ReservationSequencage],
    chauffeurs_valides: list[ChauffeurCandidatEntree],
    favoris_resolus: list[Counter | None],
    pickup: list[tuple[float, float] | None],
    dropoff: list[tuple[float, float] | None],
    gestionnaire: "pywrapcp.RoutingIndexManager",
    routing: "pywrapcp.RoutingModel",
    solution: "pywrapcp.Assignment",
    n: int,
) -> list[AffectationReponse]:
    resultats: list[AffectationReponse | None] = [None] * n

    for v, chauffeur in enumerate(chauffeurs_valides):
        index = routing.Start(v)
        precedent: int | None = None
        while not routing.IsEnd(index):
            noeud_i = gestionnaire.IndexToNode(index)
            if noeud_i < n:
                i = noeud_i
                favoris = favoris_resolus[i]
                top = favoris.most_common(3) if favoris else []
                nombre = next((c for nom, c in top if normaliser(nom) == normaliser(chauffeur.nom)), None)
                resultats[i] = AffectationReponse(
                    id_reservation=reservations[i].id_reservation,
                    statut="Proposee",
                    id_dossier_propose=chauffeur.id_dossier,
                    chauffeur_propose=chauffeur.nom,
                    nombre_courses_historique=nombre,
                    favoris_historique=" · ".join(f"{nom} ({c})" for nom, c in top) or None,
                    raison_ia=_raison(chauffeur.nom, nombre, top),
                    distance_km_precedente=_distance_km(dropoff[precedent], pickup[i]) if precedent is not None else None,
                )
                precedent = i
            index = solution.Value(routing.NextVar(index))

    for i, r in enumerate(reservations):
        if resultats[i] is None:
            resultats[i] = _sans_proposition(
                r, favoris_resolus[i], "Non retenu par le solveur (horaire/véhicule) — affectation manuelle requise."
            )

    return resultats  # type: ignore[return-value]


def _raison(nom_chauffeur: str, nombre: int | None, top: list[tuple[str, int]]) -> str:
    if nombre is None:
        return f"Chauffeur le plus cohérent géographiquement/temporellement ce jour-là (pas d'historique avec ce client pour {nom_chauffeur})."
    if len(top) == 1:
        return f"Seul chauffeur de l'historique pour ce client ({nombre} course(s))."
    if normaliser(top[0][0]) == normaliser(nom_chauffeur):
        return f"Chauffeur le plus fréquent pour ce client ({nombre} course(s)) et compatible avec le planning du jour."
    return f"{nombre} course(s) historique(s) avec ce client ; retenu pour la cohérence du planning du jour (horaire/trajet)."
