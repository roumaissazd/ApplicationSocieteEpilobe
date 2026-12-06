import json

import httpx
import pytest

from app.config import Settings
from app.resume_engine import rediger_resume
from app.schemas import IndicateurJournee, ResumeJourneeRequete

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
def requete() -> ResumeJourneeRequete:
    return ResumeJourneeRequete(
        jour="vendredi 5 décembre 2026",
        aujourd_hui="jeudi 4 décembre 2026",
        indicateurs=[
            IndicateurJournee(libelle="Courses prévues", valeur="210"),
            IndicateurJournee(libelle="Sans chauffeur", valeur="12"),
        ],
        points_attention=["12 courses n'ont encore aucun chauffeur."],
    )


def _patcher_transport(monkeypatch, handler):
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.resume_engine.httpx.AsyncClient",
        lambda **kwargs: ClientReel(transport=transport, **{k: v for k, v in kwargs.items() if k != "transport"}),
    )


@pytest.mark.anyio
async def test_envoie_les_vrais_chiffres_et_renvoie_le_texte(reglages, requete, monkeypatch):
    def handler(req: httpx.Request) -> httpx.Response:
        assert req.headers["authorization"] == "Bearer cle-groq-test"
        corps = json.loads(req.content)
        assert corps["model"] == "modele-test"
        assert corps["messages"][0]["role"] == "system"
        contenu = corps["messages"][1]["content"]
        assert "vendredi 5 décembre 2026" in contenu
        assert "Aujourd'hui : jeudi 4 décembre 2026" in contenu
        assert "- Courses prévues : 210" in contenu
        assert "12 courses n'ont encore aucun chauffeur." in contenu
        return httpx.Response(200, json={"choices": [{"message": {"content": "  210 courses demain.  "}}]})

    _patcher_transport(monkeypatch, handler)

    assert await rediger_resume(requete, reglages) == "210 courses demain."


@pytest.mark.anyio
async def test_reponse_vide_leve_une_erreur(reglages, requete, monkeypatch):
    _patcher_transport(monkeypatch, lambda req: httpx.Response(200, json={"choices": [{"message": {"content": ""}}]}))

    with pytest.raises(ValueError):
        await rediger_resume(requete, reglages)


@pytest.mark.anyio
async def test_erreur_groq_remonte(reglages, requete, monkeypatch):
    _patcher_transport(monkeypatch, lambda req: httpx.Response(500))

    with pytest.raises(httpx.HTTPStatusError):
        await rediger_resume(requete, reglages)
