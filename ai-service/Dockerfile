# syntax=docker/dockerfile:1

FROM python:3.11-slim AS runtime
WORKDIR /app

# opencv-python (via insightface) a besoin de libGL au runtime (même paquets que la CI, voir
# .github/workflows/ci.yml).
RUN apt-get update \
    && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY app ./app

# Le modèle InsightFace (buffalo_l) se télécharge tout seul au premier appel de reconnaissance
# faciale (pas pré-embarqué ici) : nécessite un accès réseau sortant au premier usage.
EXPOSE 8001
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8001"]
