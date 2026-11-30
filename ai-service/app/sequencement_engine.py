"""Séquencement OR-Tools : affecte un chauffeur à chaque réservation, en tenant compte du chauffeur
favori du client (historique), de l'enchaînement géographique des courses d'un même chauffeur dans
une même journée (temps de trajet estimé entre la fin d'une course et le début de la suivante), et
du type de véhicule demandé (contrainte stricte — transport adapté — sauf exception pour un client
régulier déjà conduit plusieurs fois par ce chauffeur, voir SEUIL_COURSES_CLIENT_EXCEPTION_VEHICULE).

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
from .planification_engine import (
    construire_favoris_par_client,
    construire_favoris_par_client_et_creneau,
    construire_types_vehicule_par_chauffeur,
    creneau,
    normaliser,
)
from .schemas import (
    AffectationReponse,
    ChauffeurCandidatEntree,
    CourseHistoriqueEntree,
    ReservationSequencage,
    SequencementReponse,
)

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
# Nombre de courses communes (client, chauffeur) à partir duquel on fait exception à la contrainte
# stricte de type de véhicule — un client régulier déjà conduit plusieurs fois par ce chauffeur,
# quel que soit l'intitulé exact du véhicule enregistré. Sous ce seuil (une seule course, par
# exemple), pas d'exception : trop peu pour en tirer une conclusion fiable.
SEUIL_COURSES_CLIENT_EXCEPTION_VEHICULE = 3


def sequencer(
    reservations: list[ReservationSequencage],
    historique: list[CourseHistoriqueEntree],
    chauffeurs: list[ChauffeurCandidatEntree],
    reglages: Settings,
) -> SequencementReponse:
    favoris_par_client = construire_favoris_par_client(historique)
    favoris_par_client_et_creneau = construire_favoris_par_client_et_creneau(historique)
    types_par_chauffeur = construire_types_vehicule_par_chauffeur(historique)

    resultats: dict[int, AffectationReponse] = {}
    km_optimise_total = 0.0
    km_naif_total = 0.0
    reservations_triees = sorted(reservations, key=lambda r: r.date_course)
    for _, groupe in groupby(reservations_triees, key=lambda r: r.date_course):
        affectations_jour, km_optimise_jour, km_naif_jour = _sequencer_un_jour(
            list(groupe), chauffeurs, favoris_par_client, favoris_par_client_et_creneau, types_par_chauffeur, reglages
        )
        for affectation in affectations_jour:
            resultats[affectation.id_reservation] = affectation
        km_optimise_total += km_optimise_jour
        km_naif_total += km_naif_jour

    gain_pourcentage = (
        round(100 * (1 - km_optimise_total / km_naif_total), 1) if km_naif_total > 0 else 0.0
    )

    return SequencementReponse(
        affectations=[resultats[r.id_reservation] for r in reservations],
        km_total_optimise=round(km_optimise_total, 2),
        km_total_naif=round(km_naif_total, 2),
        gain_pourcentage=gain_pourcentage,
    )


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


def _affectation_naive(
    n: int,
    heure_minutes: list[int],
    duree_minutes: list[int],
    compat: list[list[bool]],
    chauffeurs_indices_valides: list[int],
    favoris_resolus: list[Counter | None],
    chauffeurs_valides: list[ChauffeurCandidatEntree],
) -> list[int | None]:
    """Dispatch "à la main", sans réflexion sur l'enchaînement géographique de la journée : pour
    chaque réservation, dans l'ordre chronologique, le chauffeur favori du client s'il est libre et
    compatible, sinon le premier chauffeur compatible libre. Sert uniquement de référence de
    comparaison (voir km_total_naif) — jamais proposé comme affectation réelle."""
    ordre = sorted(range(n), key=lambda i: heure_minutes[i])
    occupations: list[list[tuple[int, int]]] = [[] for _ in chauffeurs_valides]
    affectation: list[int | None] = [None] * n

    def libre(v: int, i: int) -> bool:
        return not any(
            heure_minutes[i] < debut + duree and debut < heure_minutes[i] + duree_minutes[i]
            for debut, duree in occupations[v]
        )

    for i in ordre:
        candidats = [
            v for v in range(len(chauffeurs_valides)) if compat[i][chauffeurs_indices_valides[v]] and libre(v, i)
        ]
        if not candidats:
            continue

        favoris = favoris_resolus[i]
        favori_nom = normaliser(favoris.most_common(1)[0][0]) if favoris else None
        choix = (
            next((v for v in candidats if normaliser(chauffeurs_valides[v].nom) == favori_nom), None)
            if favori_nom
            else None
        )
        if choix is None:
            choix = candidats[0]

        occupations[choix].append((heure_minutes[i], duree_minutes[i]))
        affectation[i] = choix

    return affectation


def _distance_totale_km(
    affectation: list[int | None],
    nb_vehicules: int,
    heure_minutes: list[int],
    pickup: list[tuple[float, float] | None],
    dropoff: list[tuple[float, float] | None],
) -> float:
    """Somme des distances entre la fin d'une course et le début de la suivante, pour un même
    chauffeur, dans l'ordre chronologique de ses courses ce jour-là."""
    par_chauffeur: list[list[int]] = [[] for _ in range(nb_vehicules)]
    for i, v in enumerate(affectation):
        if v is not None:
            par_chauffeur[v].append(i)

    total = 0.0
    for indices in par_chauffeur:
        indices.sort(key=lambda i: heure_minutes[i])
        for precedent, courant in zip(indices, indices[1:]):
            d = _distance_km(dropoff[precedent], pickup[courant])
            if d is not None:
                total += d
    return total


def _sequencer_un_jour(
    reservations: list[ReservationSequencage],
    chauffeurs: list[ChauffeurCandidatEntree],
    favoris_par_client: dict[str, Counter],
    favoris_par_client_et_creneau: dict[str, dict[str, Counter]],
    types_par_chauffeur: dict[str, set[str]],
    reglages: Settings,
) -> tuple[list[AffectationReponse], float, float]:
    n = len(reservations)
    favoris_resolus = [favoris_par_client.get(normaliser(r.nom_client)) for r in reservations]
    # Favori du même créneau (matin/après-midi) que cette réservation précise — un client suivi par
    # un chauffeur le matin et un autre le soir ne doit pas être vu comme "50/50" pour une réservation
    # du matin : on retombe sur le favori toutes heures confondues seulement si ce créneau précis
    # n'a pas d'historique propre pour ce client.
    favoris_creneau_resolus = [
        favoris_par_client_et_creneau.get(normaliser(r.nom_client), {}).get(creneau(r.heure_debut))
        or favoris_resolus[i]
        for i, r in enumerate(reservations)
    ]

    def nombre_courses_ensemble(favoris_client: Counter | None, chauffeur: ChauffeurCandidatEntree) -> int:
        if not favoris_client:
            return 0
        nom_normalise = normaliser(chauffeur.nom)
        return sum(n for nom, n in favoris_client.items() if normaliser(nom) == nom_normalise)

    def vehicule_compatible(
        chauffeur: ChauffeurCandidatEntree, type_demande: str | None, favoris_client: Counter | None
    ) -> bool:
        if not type_demande or not type_demande.strip():
            return True
        types_connus = types_par_chauffeur.get(normaliser(chauffeur.nom))
        if types_connus and normaliser(type_demande) in types_connus:
            return True
        # Exception : ce chauffeur a déjà fait plusieurs courses pour ce client précis (client
        # régulier) — on fait confiance à cette relation déjà établie plutôt que de rejeter sur un
        # intitulé de véhicule qui ne correspond pas mot pour mot à ce qui est enregistré dans
        # l'historique (ex. "Rampe" côté historique vs "RAMPE" ou un autre libellé côté réservation).
        return nombre_courses_ensemble(favoris_client, chauffeur) >= SEUIL_COURSES_CLIENT_EXCEPTION_VEHICULE

    compat = [
        [vehicule_compatible(c, r.type_vehicule_demande, favoris_resolus[i]) for c in chauffeurs]
        for i, r in enumerate(reservations)
    ]
    chauffeurs_indices_valides = [j for j in range(len(chauffeurs)) if any(compat[i][j] for i in range(n))]

    if not chauffeurs_indices_valides:
        return (
            [
                _sans_proposition(r, favoris_resolus[i], "Aucun chauffeur compatible (véhicule demandé) — affectation manuelle requise.")
                for i, r in enumerate(reservations)
            ],
            0.0,
            0.0,
        )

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
    # temps + une pénalité selon la part des courses de ce client, à ce créneau (matin/après-midi),
    # que ce chauffeur a faites). Un client suivi par un chauffeur le matin et un autre le soir ne
    # doit pas pénaliser l'un comme un parfait inconnu sur le créneau de l'autre — seul le partage
    # réel entre PLUSIEURS chauffeurs compte, pas juste "est-ce LE favori n°1 toutes heures confondues".
    #
    # Calculée une seule fois par (réservation, chauffeur) ici, avant de lancer le solveur — pas à
    # chaque évaluation d'arc. normaliser() (accents/ponctuation) est trop coûteux pour la boucle
    # chaude du solveur : le recalculer à chaque appel a fait passer une grosse journée (centaines de
    # réservations x candidats) bien au-delà du budget temps, au point de ne plus rien affecter du
    # tout (constaté : 115 réservations/240 chauffeurs candidats → 0 affectation en 5 s).
    penalite_non_favori = [[0] * nb_vehicules for _ in range(n)]
    noms_chauffeurs_normalises = [normaliser(c.nom) for c in chauffeurs_valides]
    for i in range(n):
        favoris = favoris_creneau_resolus[i]
        if not favoris:
            for v in range(nb_vehicules):
                penalite_non_favori[i][v] = PENALITE_NON_FAVORI
            continue
        total_client = sum(favoris.values())
        courses_normalisees: dict[str, int] = {}
        for nom, nombre in favoris.items():
            cle = normaliser(nom)
            courses_normalisees[cle] = courses_normalisees.get(cle, 0) + nombre
        for v in range(nb_vehicules):
            courses_ce_chauffeur = courses_normalisees.get(noms_chauffeurs_normalises[v], 0)
            part = courses_ce_chauffeur / total_client if total_client else 0.0
            penalite_non_favori[i][v] = round(PENALITE_NON_FAVORI * (1 - part))

    for v in range(nb_vehicules):
        def cout_vehicule(de_index: int, vers_index: int, v=v) -> int:
            base = temps_transit(de_index, vers_index)
            vers = noeud(vers_index)
            if vers >= n:
                return base
            return base + penalite_non_favori[vers][v]

        callback_vehicule = routing.RegisterTransitCallback(cout_vehicule)
        routing.SetArcCostEvaluatorOfVehicle(callback_vehicule, v)

    parametres = pywrapcp.DefaultRoutingSearchParameters()
    parametres.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    parametres.time_limit.FromSeconds(5)

    solution = routing.SolveWithParameters(parametres)
    if solution is None:
        return (
            [
                _sans_proposition(r, favoris_resolus[i], "Aucune affectation faisable trouvée pour cette journée — affectation manuelle requise.")
                for i, r in enumerate(reservations)
            ],
            0.0,
            0.0,
        )

    affectations = _extraire_affectations(
        reservations, chauffeurs_valides, favoris_resolus, pickup, dropoff, gestionnaire, routing, solution, n
    )
    km_optimise = sum(a.distance_km_precedente or 0.0 for a in affectations)

    # Référence de comparaison : un dispatch "à la main" (favori du client si libre, sinon premier
    # chauffeur compatible libre), sans réflexion sur l'enchaînement géographique de la journée d'un
    # chauffeur — sert à chiffrer l'apport réel de l'optimisation OR-Tools (voir gain_pourcentage).
    duree_minutes = [duree_course(i) for i in range(n)]
    affectation_naive = _affectation_naive(n, heure_minutes, duree_minutes, compat, chauffeurs_indices_valides, favoris_resolus, chauffeurs_valides)
    km_naif = _distance_totale_km(affectation_naive, nb_vehicules, heure_minutes, pickup, dropoff)

    return affectations, km_optimise, km_naif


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
