def test_sequencer_cle_obligatoire(client):
    r = client.post("/v1/planification/sequencer", json={"reservations": [], "historique": [], "chauffeurs": []})
    assert r.status_code == 401


def test_sequencer_bout_en_bout(client, en_tetes):
    corps = {
        "reservations": [
            {
                "idReservation": 1,
                "nomClient": "Jean Dupont",
                "dateCourse": "2026-01-05",
                "heureDebut": "09:00:00",
                "latitudePriseEnCharge": 48.80,
                "longitudePriseEnCharge": 2.30,
                "latitudeDestination": 48.80,
                "longitudeDestination": 2.30,
            }
        ],
        "historique": [
            {"nomClient": "Jean Dupont", "chauffeur": "Ali Ben Salah"},
            {"nomClient": "Jean Dupont", "chauffeur": "Ali Ben Salah"},
        ],
        "chauffeurs": [{"idDossier": 10, "nom": "Ali Ben Salah"}],
    }
    r = client.post("/v1/planification/sequencer", headers=en_tetes, json=corps)
    assert r.status_code == 200
    affectation = r.json()["affectations"][0]
    assert affectation["statut"] == "Proposee"
    assert affectation["idDossierPropose"] == 10


def test_geocodage_cle_obligatoire(client):
    r = client.post("/v1/geocodage/resoudre", json={"adresses": []})
    assert r.status_code == 401


def test_geocodage_bout_en_bout(client, en_tetes, monkeypatch):
    async def fausse_geocodage(adresses, reglages):
        return {a: None for a in adresses}

    monkeypatch.setattr("app.main.geocoder_adresses", fausse_geocodage)

    r = client.post("/v1/geocodage/resoudre", headers=en_tetes, json={"adresses": ["Adresse inconnue"]})
    assert r.status_code == 200
    resultat = r.json()["resultats"][0]
    assert resultat["adresse"] == "Adresse inconnue"
    assert resultat["trouve"] is False


def test_geocodage_adresse_trouvee(client, en_tetes, monkeypatch):
    async def fausse_geocodage(adresses, reglages):
        return {a: (48.85, 2.35) for a in adresses}

    monkeypatch.setattr("app.main.geocoder_adresses", fausse_geocodage)

    r = client.post("/v1/geocodage/resoudre", headers=en_tetes, json={"adresses": ["Tour Eiffel"]})
    assert r.status_code == 200
    resultat = r.json()["resultats"][0]
    assert resultat["trouve"] is True
    assert resultat["latitude"] == 48.85
    assert resultat["longitude"] == 2.35
