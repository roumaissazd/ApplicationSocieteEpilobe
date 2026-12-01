# Service IA — reconnaissance faciale (Face ID)

Microservice Python (FastAPI) appelé **uniquement par l'API .NET**, jamais par le navigateur.
Il est **sans état** : il ne stocke ni photo ni empreinte ; l'API .NET garde les données (empreintes chiffrées
AES-256-GCM) et prend les décisions.

## Pipeline
1. détection du visage + 5 points clés (SCRFD) ;
2. alignement sur un gabarit 112×112 ;
3. empreinte de 512 nombres normalisée (ArcFace ResNet-50, InsightFace `buffalo_l`, ONNX Runtime) ;
4. comparaison par similarité cosinus ; seuil par défaut 0,45 (à calibrer, voir l'évaluation).

Une photo est refusée avec un code explicite si elle ne contient pas **un seul** visage net
(`aucun_visage`, `plusieurs_visages`, `visage_peu_net`, `visage_trop_petit`).

## Lancer
```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
copy .env.example .env        # puis renseigner AI_SERVICE_API_KEY (même valeur que AiService:ApiKey côté .NET)
.\run.ps1                     # http://127.0.0.1:8001
```
Au premier lancement InsightFace télécharge ses modèles (~280 Mo) dans `~/.insightface/models/`.
Licence : les modèles pré-entraînés `buffalo_l` sont réservés à la recherche / usage non commercial.

## API (en-tête `X-API-Key` obligatoire, sauf `/health`)
| Route | Rôle |
|---|---|
| `GET /health` | état du service et du modèle |
| `POST /v1/face/embed` | image → empreinte (512 nombres) + qualité + orientation de la tête (`yaw`, `pitch`) |
| `POST /v1/face/verify` | image + empreintes de référence → `correspond`, `score`, `seuil` |

## Tests
```powershell
.\.venv\Scripts\python.exe -m pytest -q     # 17 tests
```
