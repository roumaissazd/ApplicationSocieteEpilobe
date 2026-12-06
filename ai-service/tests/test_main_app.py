import dataclasses

import pytest
from fastapi.testclient import TestClient

from app.main import creer_application


def test_demarrage_echoue_sans_cle(reglages, moteur):
    reglages_sans_cle = dataclasses.replace(reglages, api_key="")

    with pytest.raises(RuntimeError):
        with TestClient(creer_application(reglages_sans_cle, moteur)):
            pass
