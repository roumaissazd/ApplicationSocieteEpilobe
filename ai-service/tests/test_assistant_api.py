from app.schemas import AssistantReponse


def test_assistant_cle_obligatoire(client):
    r = client.post("/v1/assistant/discuter", json={"messages": [], "outils": []})
    assert r.status_code == 401


def test_assistant_bout_en_bout(client, en_tetes, monkeypatch):
    async def fausse_discuter(messages, outils, reglages):
        return AssistantReponse(type="reponse", texte="Voici la réponse")

    monkeypatch.setattr("app.main.discuter", fausse_discuter)

    corps = {"messages": [{"role": "user", "contenu": "Bonjour"}], "outils": []}
    r = client.post("/v1/assistant/discuter", headers=en_tetes, json=corps)

    assert r.status_code == 200
    assert r.json() == {"type": "reponse", "texte": "Voici la réponse", "nomOutil": None, "arguments": None, "idAppel": None}


def test_assistant_erreur_llm_renvoie_503(client, en_tetes, monkeypatch):
    async def fausse_discuter_erreur(messages, outils, reglages):
        raise ValueError("Groq indisponible")

    monkeypatch.setattr("app.main.discuter", fausse_discuter_erreur)

    corps = {"messages": [{"role": "user", "contenu": "Bonjour"}], "outils": []}
    r = client.post("/v1/assistant/discuter", headers=en_tetes, json=corps)

    assert r.status_code == 503
