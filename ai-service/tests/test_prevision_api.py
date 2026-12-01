from datetime import date, timedelta


def _historique_json(nombre_jours, depart=date(2024, 1, 1)):
    return [
        {"date": (depart + timedelta(days=i)).isoformat(), "nombre": 10 + (i % 7)} for i in range(nombre_jours)
    ]


def test_prevision_cle_obligatoire(client):
    r = client.post("/v1/prevision/demande", json={"historique": [], "horizonJours": 7})
    assert r.status_code == 401


def test_prevision_bout_en_bout(client, en_tetes):
    corps = {"historique": _historique_json(120), "horizonJours": 7}
    r = client.post("/v1/prevision/demande", headers=en_tetes, json=corps)
    assert r.status_code == 200
    donnees = r.json()
    assert len(donnees["previsions"]) == 7
    assert len(donnees["validation"]) == 30
    assert "maeModele" in donnees and "maeBase" in donnees
