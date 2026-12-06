import httpx
import pytest

from app.config import Settings
from app.geocoding_client import geocoder_adresses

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
        nominatim_user_agent="EpilobeAI-Test/1.0",
        nominatim_delai_secondes=0.0,
        vitesse_moyenne_kmh=30.0,
        marge_defaut_minutes=30,
        groq_api_key="cle-groq-test",
        groq_api_url="https://groq.example.invalid/chat/completions",
        groq_model="modele-test",
    )


def _patcher_transport(monkeypatch, handler):
    """Remplace httpx.AsyncClient vu par geocoding_client par un client branché sur un transport factice."""
    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        "app.geocoding_client.httpx.AsyncClient",
        lambda **kwargs: ClientReel(transport=transport, **{k: v for k, v in kwargs.items() if k != "transport"}),
    )


@pytest.mark.anyio
async def test_geocode_adresse_trouvee(reglages, monkeypatch):
    def handler(requete: httpx.Request) -> httpx.Response:
        assert requete.headers["user-agent"] == "EpilobeAI-Test/1.0"
        return httpx.Response(200, json=[{"lat": "48.8440", "lon": "2.3739"}])

    _patcher_transport(monkeypatch, handler)

    resultats = await geocoder_adresses(["Gare de Lyon"], reglages)

    assert resultats["Gare de Lyon"] == (48.844, 2.3739)


@pytest.mark.anyio
async def test_geocode_adresse_introuvable(reglages, monkeypatch):
    _patcher_transport(monkeypatch, lambda requete: httpx.Response(200, json=[]))

    resultats = await geocoder_adresses(["Adresse inexistante xyz"], reglages)

    assert resultats["Adresse inexistante xyz"] is None


@pytest.mark.anyio
async def test_geocode_erreur_reseau_ne_leve_pas(reglages, monkeypatch):
    def handler(requete: httpx.Request) -> httpx.Response:
        raise httpx.ConnectTimeout("timeout")

    _patcher_transport(monkeypatch, handler)

    resultats = await geocoder_adresses(["Adresse"], reglages)

    assert resultats["Adresse"] is None


@pytest.mark.anyio
async def test_adresse_vide_ignoree_sans_appel(reglages, monkeypatch):
    appele = False

    def handler(requete: httpx.Request) -> httpx.Response:
        nonlocal appele
        appele = True
        return httpx.Response(200, json=[])

    _patcher_transport(monkeypatch, handler)

    resultats = await geocoder_adresses(["  "], reglages)

    assert resultats["  "] is None
    assert appele is False


@pytest.mark.anyio
async def test_geocode_resultat_malforme_renvoie_none(reglages, monkeypatch):
    _patcher_transport(monkeypatch, lambda requete: httpx.Response(200, json=[{"lat": "pas-un-nombre", "lon": "2.0"}]))

    resultats = await geocoder_adresses(["Adresse"], reglages)

    assert resultats["Adresse"] is None


@pytest.mark.anyio
async def test_plusieurs_adresses_respecte_le_delai(reglages, monkeypatch):
    appels = []

    def handler(requete: httpx.Request) -> httpx.Response:
        appels.append(str(requete.url))
        return httpx.Response(200, json=[{"lat": "1.0", "lon": "2.0"}])

    _patcher_transport(monkeypatch, handler)

    resultats = await geocoder_adresses(["A", "B"], reglages)

    assert resultats["A"] == (1.0, 2.0)
    assert resultats["B"] == (1.0, 2.0)
    assert len(appels) == 2
