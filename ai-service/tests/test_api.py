import json

from tests.conftest import autre_prise, jpeg


def _embed(client, en_tetes, image):
    return client.post("/v1/face/embed", headers=en_tetes, files={"image": ("v.jpg", jpeg(image), "image/jpeg")})


def test_sante_sans_cle(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["pret"] is True


def test_cle_obligatoire(client, visages):
    r = client.post("/v1/face/embed", files={"image": ("v.jpg", jpeg(visages[0]), "image/jpeg")})
    assert r.status_code == 401
    r = client.post(
        "/v1/face/embed", headers={"X-API-Key": "mauvaise"}, files={"image": ("v.jpg", jpeg(visages[0]), "image/jpeg")}
    )
    assert r.status_code == 401


def test_embed(client, en_tetes, visages):
    r = _embed(client, en_tetes, visages[0])
    assert r.status_code == 200
    corps = r.json()
    assert corps["dimension"] == 512 and len(corps["empreinte"]) == 512
    assert {"scoreDetection", "tailleVisage", "boite", "modele"} <= corps.keys()


def test_embed_erreurs_explicites(client, en_tetes, photo_groupe):
    r = _embed(client, en_tetes, photo_groupe)
    assert r.status_code == 422 and r.json()["code"] == "plusieurs_visages"
    r = client.post("/v1/face/embed", headers=en_tetes, files={"image": ("x.jpg", b"pas une image", "image/jpeg")})
    assert r.status_code == 400 and r.json()["code"] == "image_invalide"


def test_verify_meme_personne_et_intrus(client, en_tetes, visages):
    refs = [_embed(client, en_tetes, visages[0]).json()["empreinte"]]
    donnees = {"references": json.dumps(refs)}

    ok = client.post(
        "/v1/face/verify", headers=en_tetes, data=donnees,
        files={"image": ("v.jpg", jpeg(autre_prise(visages[0])), "image/jpeg")},
    ).json()
    assert ok["correspond"] is True and ok["score"] > ok["seuil"]

    intrus = client.post(
        "/v1/face/verify", headers=en_tetes, data=donnees,
        files={"image": ("v.jpg", jpeg(visages[1]), "image/jpeg")},
    ).json()
    assert intrus["correspond"] is False and intrus["score"] < intrus["seuil"]


def test_verify_references_invalides(client, en_tetes, visages):
    for mauvaises in ("pas du json", "[]", json.dumps([[0.1, 0.2]])):
        r = client.post(
            "/v1/face/verify", headers=en_tetes, data={"references": mauvaises},
            files={"image": ("v.jpg", jpeg(visages[0]), "image/jpeg")},
        )
        assert r.status_code == 400 and r.json()["code"] == "references_invalides"
