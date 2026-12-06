"""Résumé IA de la journée (e-mail du soir aux planificateurs) : le backend .NET calcule les vrais
chiffres de la journée à venir depuis la base, le LLM (Groq) se contente de les rédiger en quelques
phrases claires. Il ne reçoit aucune donnée brute et n'a pas le droit d'ajouter un chiffre.
"""

from __future__ import annotations

import httpx

from .config import Settings
from .schemas import ResumeJourneeRequete

PROMPT_SYSTEME = (
    "Tu rédiges le résumé d'une journée de courses pour les planificateurs d'une société de transport "
    "adapté (personnes à mobilité réduite). Tu écris en français, ton professionnel et direct, "
    "en 3 à 5 phrases, sans titre, sans liste, sans markdown.\n\n"
    "Règles absolues :\n"
    "- Utilise UNIQUEMENT les chiffres fournis, tels quels. N'invente, n'arrondis et ne calcule aucun "
    "autre chiffre.\n"
    "- Si la journée est antérieure à aujourd'hui, c'est un bilan : écris au passé. Si c'est aujourd'hui "
    "ou plus tard, écris au présent ou au futur.\n"
    "- Commence par le volume de courses de la journée.\n"
    "- Mets en avant ce qui a demandé ou demande une action (courses sans chauffeur, courses en attente, "
    "annulations), en t'appuyant sur les points d'attention fournis.\n"
    "- Termine par l'enseignement principal à retenir (bilan) ou la priorité à traiter (journée à venir).\n"
    "- Si tous les indicateurs sont à zéro, dis simplement qu'aucune course n'est enregistrée."
)


def _message_utilisateur(requete: ResumeJourneeRequete) -> str:
    lignes = [f"Jour concerné : {requete.jour}"]
    if requete.aujourd_hui:
        lignes.append(f"Aujourd'hui : {requete.aujourd_hui}")
    lignes += ["", "Indicateurs :"]
    lignes += [f"- {i.libelle} : {i.valeur}" for i in requete.indicateurs]
    if requete.points_attention:
        lignes += ["", "Points d'attention :"]
        lignes += [f"- {p}" for p in requete.points_attention]
    return "\n".join(lignes)


async def rediger_resume(requete: ResumeJourneeRequete, reglages: Settings) -> str:
    """Chiffres de la journée -> paragraphe de synthèse rédigé par le LLM."""
    corps = {
        "model": reglages.groq_model,
        "temperature": 0.3,
        "messages": [
            {"role": "system", "content": PROMPT_SYSTEME},
            {"role": "user", "content": _message_utilisateur(requete)},
        ],
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        reponse = await client.post(
            reglages.groq_api_url,
            headers={"Authorization": f"Bearer {reglages.groq_api_key}"},
            json=corps,
        )
        reponse.raise_for_status()
        donnees = reponse.json()

    texte = (donnees["choices"][0]["message"].get("content") or "").strip()
    if not texte:
        raise ValueError("Réponse vide du LLM.")
    return texte
