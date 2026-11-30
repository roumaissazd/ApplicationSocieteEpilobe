"""Assistant conversationnel pour le chat "Notes internes" : un LLM (Groq, gratuit) qui ne répond
jamais sur les clients/chauffeurs/réservations de mémoire — il doit toujours demander l'exécution d'un
outil côté .NET (seul service ayant accès à la base) et attendre son résultat réel avant de répondre.
"""

from __future__ import annotations

import json
import logging

import httpx

from .config import Settings
from .schemas import AssistantReponse, MessageConversation, OutilDisponible

journal = logging.getLogger("ai-service.assistant")

PROMPT_SYSTEME = (
    "Tu es l'assistant interne d'une société de transport adapté, utilisé par des planificateurs dans "
    "leur messagerie de travail. Tu réponds en français, de façon brève et directe.\n\n"
    "Règle absolue : tu ne connais RIEN sur les clients, chauffeurs, réservations ou courses par "
    "toi-même. Pour répondre à la moindre question les concernant, tu DOIS appeler un outil et "
    "attendre son résultat réel avant de répondre — jamais deviner ni inventer une information "
    "(contact, statut, chauffeur, nombre de courses...).\n\n"
    "Si une information nécessaire manque dans la question (ex. une date précise), demande-la au lieu "
    "de supposer une valeur.\n\n"
    "Si un outil renvoie une liste `suggestions` (aucune correspondance exacte, probable faute de "
    "frappe) : ne choisis JAMAIS toi-même une suggestion. Propose-les à l'utilisateur sous forme de "
    "question (« Vous vouliez peut-être dire : X, Y ? ») et attends sa confirmation avant d'appeler à "
    "nouveau un outil avec ce nom. Si la liste est vide, dis clairement que rien de correspondant n'a "
    "été trouvé.\n\n"
    "Si la question ne correspond à aucun outil disponible, dis-le clairement plutôt que de répondre "
    "à côté."
)


def _vers_message_api(message: MessageConversation) -> dict:
    brut: dict = {"role": message.role, "content": message.contenu}
    if message.role == "tool":
        brut["tool_call_id"] = message.id_appel
    elif message.role == "assistant" and message.id_appel:
        # Rejoue l'appel d'outil tel que demandé à l'origine : Groq a besoin de ce `tool_calls`
        # pour accepter le message "tool" suivant (sinon 400 Bad Request).
        brut["tool_calls"] = [
            {
                "id": message.id_appel,
                "type": "function",
                "function": {
                    "name": message.nom_outil,
                    "arguments": json.dumps(message.arguments or {}),
                },
            }
        ]
    return brut


def _vers_outil_api(outil: OutilDisponible) -> dict:
    return {
        "type": "function",
        "function": {"name": outil.nom, "description": outil.description, "parameters": outil.parametres},
    }


async def discuter(
    messages: list[MessageConversation], outils: list[OutilDisponible], reglages: Settings
) -> AssistantReponse:
    """Historique de conversation + outils disponibles -> soit un texte final, soit une demande
    d'appel d'outil (le backend .NET l'exécute et rappelle avec le résultat, voir AssistantIaService)."""
    corps = {
        "model": reglages.groq_model,
        "messages": [{"role": "system", "content": PROMPT_SYSTEME}] + [_vers_message_api(m) for m in messages],
        "tools": [_vers_outil_api(o) for o in outils],
        "tool_choice": "auto",
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        reponse = await client.post(
            reglages.groq_api_url,
            headers={"Authorization": f"Bearer {reglages.groq_api_key}"},
            json=corps,
        )
        reponse.raise_for_status()
        donnees = reponse.json()

    message = donnees["choices"][0]["message"]
    appels = message.get("tool_calls") or []
    if appels:
        premier = appels[0]
        try:
            arguments = json.loads(premier["function"]["arguments"] or "{}")
        except ValueError:
            journal.warning("Arguments d'outil illisibles : %r", premier["function"].get("arguments"))
            arguments = {}
        return AssistantReponse(
            type="appel_outil",
            nom_outil=premier["function"]["name"],
            arguments=arguments,
            id_appel=premier["id"],
        )

    return AssistantReponse(type="reponse", texte=message.get("content") or "")
