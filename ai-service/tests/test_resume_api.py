def test_resume_cle_obligatoire(client):
    r = client.post("/v1/resume/journee", json={"jour": "lundi 1 décembre 2026", "indicateurs": []})
    assert r.status_code == 401


def test_resume_bout_en_bout(client, en_tetes, monkeypatch):
    async def faux_rediger_resume(requete, reglages):
        return "Résumé rédigé par le LLM."

    monkeypatch.setattr("app.main.rediger_resume", faux_rediger_resume)

    corps = {"jour": "lundi 1 décembre 2026", "indicateurs": [{"libelle": "Missions", "valeur": "12"}]}
    r = client.post("/v1/resume/journee", headers=en_tetes, json=corps)

    assert r.status_code == 200
    assert r.json() == {"texte": "Résumé rédigé par le LLM."}


def test_resume_erreur_llm_renvoie_503(client, en_tetes, monkeypatch):
    async def faux_rediger_resume_erreur(requete, reglages):
        raise KeyError("Groq indisponible")

    monkeypatch.setattr("app.main.rediger_resume", faux_rediger_resume_erreur)

    corps = {"jour": "lundi 1 décembre 2026", "indicateurs": []}
    r = client.post("/v1/resume/journee", headers=en_tetes, json=corps)

    assert r.status_code == 503
