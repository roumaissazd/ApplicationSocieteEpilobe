"""Client Nominatim (OpenStreetMap) — transforme une adresse texte en coordonnées GPS.

Sans état comme le reste du service : rien n'est mis en cache ici, c'est l'API .NET qui garde les
résultats (table `db_geocode_cache`) pour ne jamais redemander deux fois la même adresse. On respecte
la politique d'usage de Nominatim : un `User-Agent` explicite et une requête à la fois, espacées d'un
délai (`nominatim_delai_secondes`), jamais en parallèle.
"""

from __future__ import annotations

import asyncio
import logging

import httpx

from .config import Settings

journal = logging.getLogger("ai-service.geocodage")


async def geocoder_adresses(adresses: list[str], reglages: Settings) -> dict[str, tuple[float, float] | None]:
    """Une adresse → (latitude, longitude), ou None si introuvable/erreur. Séquentiel, une requête à la fois."""
    resultats: dict[str, tuple[float, float] | None] = {}

    async with httpx.AsyncClient(headers={"User-Agent": reglages.nominatim_user_agent}, timeout=10.0) as client:
        for i, adresse in enumerate(adresses):
            if i > 0:
                await asyncio.sleep(reglages.nominatim_delai_secondes)
            resultats[adresse] = await _geocoder_une_adresse(client, adresse, reglages)

    return resultats


async def _geocoder_une_adresse(
    client: httpx.AsyncClient, adresse: str, reglages: Settings
) -> tuple[float, float] | None:
    if not adresse or not adresse.strip():
        return None

    try:
        reponse = await client.get(
            reglages.nominatim_url,
            params={"q": adresse, "format": "json", "limit": 1},
        )
        reponse.raise_for_status()
        resultats = reponse.json()
    except (httpx.HTTPError, ValueError) as erreur:
        journal.warning("Géocodage impossible pour %r : %s", adresse, erreur)
        return None

    if not resultats:
        return None

    try:
        return float(resultats[0]["lat"]), float(resultats[0]["lon"])
    except (KeyError, TypeError, ValueError):
        return None
