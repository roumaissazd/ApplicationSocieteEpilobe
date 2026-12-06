"""Service IA d'EpilobeAI — reconnaissance faciale (Face ID).

Appelé uniquement par l'API .NET (jamais par le navigateur), avec une clé partagée dans `X-API-Key`.
Il est sans état : il ne stocke ni photo ni empreinte, l'API .NET garde les données et prend les décisions.
Lancer : `uvicorn app.main:app --host 127.0.0.1 --port 8001`.
"""

from __future__ import annotations

import json
import logging
import secrets
from contextlib import asynccontextmanager

import httpx
import numpy as np
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse

from .assistant_engine import discuter
from .config import Settings
from .face_engine import DIMENSION_EMPREINTE, ErreurVisage, FaceEngine
from .geocoding_client import geocoder_adresses
from .prevision_engine import prevoir
from .resume_engine import rediger_resume
from .sequencement_engine import sequencer
from .schemas import (
    AssistantRequete,
    AssistantReponse,
    EmpreinteReponse,
    ErreurReponse,
    GeocodageReponse,
    GeocodageRequete,
    PrevisionReponse,
    PrevisionRequete,
    ResultatGeocodage,
    ResumeJourneeReponse,
    ResumeJourneeRequete,
    SanteReponse,
    SequencementRequete,
    SequencementReponse,
    VerificationReponse,
)

VERSION = "0.1.0"
journal = logging.getLogger("ai-service")


def creer_application(settings: Settings | None = None, moteur: FaceEngine | None = None) -> FastAPI:
    """Fabrique l'application (paramétrable pour les tests : faux réglages, moteur déjà chargé)."""
    reglages = settings or Settings.depuis_env()

    @asynccontextmanager
    async def cycle_de_vie(app: FastAPI):
        if not reglages.api_key:
            raise RuntimeError("AI_SERVICE_API_KEY est obligatoire : le service refuse de démarrer sans clé.")
        if moteur is None:
            app.state.moteur = FaceEngine(reglages)
            app.state.moteur.charger()
            journal.info("Modèle %s chargé.", reglages.model_name)
        else:
            app.state.moteur = moteur
        yield

    app = FastAPI(title="EpilobeAI — service IA", version=VERSION, lifespan=cycle_de_vie)
    app.state.reglages = reglages

    def verifier_cle(x_api_key: str = Header(default="")) -> None:
        # Comparaison en temps constant (évite de deviner la clé par mesure du temps de réponse).
        if not secrets.compare_digest(x_api_key.encode(), reglages.api_key.encode()):
            raise HTTPException(status_code=401, detail="Clé d'API invalide.")

    def le_moteur(requete: Request) -> FaceEngine:
        return requete.app.state.moteur

    @app.exception_handler(ErreurVisage)
    async def erreur_visage(_: Request, erreur: ErreurVisage) -> JSONResponse:
        corps = ErreurReponse(code=erreur.code, message=erreur.message)
        return JSONResponse(status_code=erreur.statut, content=corps.model_dump(by_alias=True))

    @app.get("/health", response_model=SanteReponse, response_model_by_alias=True)
    def sante(moteur_: FaceEngine = Depends(le_moteur)) -> SanteReponse:
        return SanteReponse(statut="ok", pret=moteur_.pret, modele=reglages.model_name, version=VERSION)

    @app.post(
        "/v1/face/embed",
        response_model=EmpreinteReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def calculer_empreinte(
        image: UploadFile = File(...), moteur_: FaceEngine = Depends(le_moteur)
    ) -> EmpreinteReponse:
        """Photo → empreinte de 512 nombres. Une seule personne, bien visible, sinon erreur explicite."""
        analyse = moteur_.analyser(moteur_.decoder(await image.read()))
        return EmpreinteReponse(
            empreinte=[float(v) for v in analyse.empreinte],
            dimension=DIMENSION_EMPREINTE,
            modele=reglages.model_name,
            score_detection=round(analyse.score_detection, 4),
            taille_visage=analyse.taille,
            boite=list(analyse.boite),
            yaw=round(analyse.yaw, 4),
            pitch=round(analyse.pitch, 4),
        )

    @app.post(
        "/v1/face/verify",
        response_model=VerificationReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def verifier(
        image: UploadFile = File(...),
        references: str = Form(..., description="JSON : liste d'empreintes (512 nombres chacune)."),
        seuil: float | None = Form(default=None),
        moteur_: FaceEngine = Depends(le_moteur),
    ) -> VerificationReponse:
        """Photo présentée + empreintes enregistrées → est-ce la même personne ?"""
        try:
            liste = json.loads(references)
            matrice = np.asarray(liste, dtype=np.float32)
        except (ValueError, TypeError):
            raise ErreurVisage("references_invalides", "Les empreintes de référence sont illisibles.", 400)
        if matrice.ndim != 2 or matrice.shape[0] == 0 or matrice.shape[1] != DIMENSION_EMPREINTE:
            raise ErreurVisage(
                "references_invalides", f"Il faut au moins une empreinte de {DIMENSION_EMPREINTE} nombres.", 400
            )

        seuil_utilise = reglages.seuil_similarite if seuil is None else seuil
        analyse = moteur_.analyser(moteur_.decoder(await image.read()))
        score, indice = moteur_.comparer(analyse.empreinte, list(matrice))

        return VerificationReponse(
            correspond=score >= seuil_utilise,
            score=round(score, 4),
            seuil=seuil_utilise,
            indice_meilleure_reference=indice,
            modele=reglages.model_name,
            yaw=round(analyse.yaw, 4),
            pitch=round(analyse.pitch, 4),
        )

    @app.post(
        "/v1/geocodage/resoudre",
        response_model=GeocodageReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def resoudre_geocodage(requete: GeocodageRequete) -> GeocodageReponse:
        """Adresses texte → coordonnées GPS (Nominatim). Sans état : rien n'est mis en cache ici."""
        resultats = await geocoder_adresses(requete.adresses, reglages)
        return GeocodageReponse(
            resultats=[
                ResultatGeocodage(
                    adresse=adresse,
                    latitude=coords[0] if coords else None,
                    longitude=coords[1] if coords else None,
                    trouve=coords is not None,
                )
                for adresse, coords in resultats.items()
            ]
        )

    @app.post(
        "/v1/planification/sequencer",
        response_model=SequencementReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def sequencer_affectations(requete: SequencementRequete) -> SequencementReponse:
        """Réservations + historique + chauffeurs candidats → affectation par jour (voir sequencement_engine)."""
        return sequencer(requete.reservations, requete.historique, requete.chauffeurs, reglages)

    @app.post(
        "/v1/prevision/demande",
        response_model=PrevisionReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def prevoir_demande(requete: PrevisionRequete) -> PrevisionReponse:
        """Historique quotidien de missions → prévision du volume à venir (voir prevision_engine)."""
        return prevoir(requete.historique, requete.horizon_jours)

    @app.post(
        "/v1/assistant/discuter",
        response_model=AssistantReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def discuter_assistant(requete: AssistantRequete) -> AssistantReponse:
        """Conversation + outils disponibles → texte final ou demande d'appel d'outil (voir
        assistant_engine). Le LLM (Groq) n'a jamais d'accès direct à la base."""
        try:
            return await discuter(requete.messages, requete.outils, reglages)
        except (httpx.HTTPError, ValueError, KeyError, IndexError) as erreur:
            journal.error("Assistant IA indisponible : %s", erreur)
            raise HTTPException(status_code=503, detail="L'assistant IA (Groq) est indisponible.")

    @app.post(
        "/v1/resume/journee",
        response_model=ResumeJourneeReponse,
        response_model_by_alias=True,
        dependencies=[Depends(verifier_cle)],
    )
    async def resumer_journee(requete: ResumeJourneeRequete) -> ResumeJourneeReponse:
        """Chiffres réels de la journée (calculés par .NET) → résumé rédigé par le LLM (voir
        resume_engine), pour l'e-mail du soir aux planificateurs."""
        try:
            return ResumeJourneeReponse(texte=await rediger_resume(requete, reglages))
        except (httpx.HTTPError, ValueError, KeyError, IndexError) as erreur:
            journal.error("Résumé IA indisponible : %s", erreur)
            raise HTTPException(status_code=503, detail="Le résumé IA (Groq) est indisponible.")

    return app


app = creer_application()
