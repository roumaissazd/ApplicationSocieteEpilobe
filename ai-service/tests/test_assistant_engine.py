import json

import httpx
import pytest

from app.assistant_engine import discuter
from app.config import Settings
from app.schemas import MessageConversation, OutilDisponible

ClientReel = httpx.AsyncClient


@pytest.fixture
def reglages() -> Settings:
    return Settings(
        api_key="x",
        model_name="buffalo_l",
        det_size=640,
        seuil_similarite=0.45,
        score_detection_min=0.6,
        taille_visage_min=80,
        taille_image_max=1,
        nominatim_url="https://nominatim.example.invalid/search",
        nominatim_user_agent="test",
        nominatim_delai_secondes=0.0,
        vitesse_moyenne_kmh=30.0,
        marge_defaut_minutes=30,
        groq_api_key="cle-groq-test",
        groq_api_url="https://groq.example.invalid/chat/completions",
        groq_model="modele-test",
    )


@pytest.fixture
def outil_contact() -> OutilDisponible:
    return OutilDisponible(
        nom="obtenir_contact_client",
        description="Renvoie le contact d'un client.",
        parametres={
            "type": "object",
            "properties": {"nom_client": {"type": "string"}},
            "required": ["nom_client"],
        },
    )


def _patcher_transport(monkeypatch, handler):
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.assistant_engine.httpx.AsyncClient",
        lambda **kwargs: ClientReel(transport=transport, **{k: v for k, v in kwargs.items() if k != "transport"}),
    )


@pytest.mark.anyio
async def test_demande_un_appel_outil(reglages, outil_contact, monkeypatch):
    def handler(requete: httpx.Request) -> httpx.Response:
        assert requete.headers["authorization"] == "Bearer cle-groq-test"
        corps = json.loads(requete.content)
        assert corps["model"] == "modele-test"
        assert corps["messages"][0]["role"] == "system"
        assert corps["tools"][0]["function"]["name"] == "obtenir_contact_client"
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "appel-1",
                                    "type": "function",
                                    "function": {
                                        "name": "obtenir_contact_client",
                                        "arguments": json.dumps({"nom_client": "Dupont"}),
                                    },
                                }
                            ],
                        }
                    }
                ]
            },
        )

    _patcher_transport(monkeypatch, handler)
    messages = [MessageConversation(role="user", contenu="donne-moi le contact de Dupont")]

    reponse = await discuter(messages, [outil_contact], reglages)

    assert reponse.type == "appel_outil"
    assert reponse.nom_outil == "obtenir_contact_client"
    assert reponse.arguments == {"nom_client": "Dupont"}
    assert reponse.id_appel == "appel-1"


@pytest.mark.anyio
async def test_renvoie_une_reponse_texte(reglages, outil_contact, monkeypatch):
    def handler(requete: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={"choices": [{"message": {"role": "assistant", "content": "Le contact de Dupont est ..."}}]},
        )

    _patcher_transport(monkeypatch, handler)
    messages = [
        MessageConversation(role="user", contenu="donne-moi le contact de Dupont"),
        MessageConversation(
            role="assistant", contenu=None, nom_outil="obtenir_contact_client", id_appel="appel-1"
        ),
        MessageConversation(role="tool", contenu='{"email": "a@b.fr"}', id_appel="appel-1"),
    ]

    reponse = await discuter(messages, [outil_contact], reglages)

    assert reponse.type == "reponse"
    assert reponse.texte == "Le contact de Dupont est ..."


@pytest.mark.anyio
async def test_arguments_illisibles_ne_leve_pas(reglages, outil_contact, monkeypatch):
    def handler(requete: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "message": {
                            "role": "assistant",
                            "content": None,
                            "tool_calls": [
                                {
                                    "id": "appel-1",
                                    "type": "function",
                                    "function": {"name": "obtenir_contact_client", "arguments": "pas du json"},
                                }
                            ],
                        }
                    }
                ]
            },
        )

    _patcher_transport(monkeypatch, handler)
    messages = [MessageConversation(role="user", contenu="donne-moi le contact de Dupont")]

    reponse = await discuter(messages, [outil_contact], reglages)

    assert reponse.type == "appel_outil"
    assert reponse.arguments == {}
