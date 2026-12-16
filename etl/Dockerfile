# Image Python unique : service des graphiques (gunicorn) et pipeline (planificateur).
# La commande est choisie par docker-compose.yml.
FROM python:3.14-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TZ=Europe/Paris PIP_NO_CACHE_DIR=1
# tzdata : la base et les horaires sont en heure de Paris
RUN apt-get update && apt-get install -y --no-install-recommends tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 datacarbu

WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY --chown=datacarbu:datacarbu . .
# Dossiers montés en volumes : créés ici pour appartenir à l'utilisateur non root
RUN mkdir -p data/raw logs synthese/cache && chown -R datacarbu:datacarbu data logs synthese
USER datacarbu

EXPOSE 5000
CMD ["gunicorn", "--chdir", "app_flotte", "--bind", "0.0.0.0:5000", "--workers", "1", "--threads", "4", \
     "--timeout", "600", "app:creer_app()"]
