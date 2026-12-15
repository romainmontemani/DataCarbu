#!/usr/bin/env bash
# Lance Plein Carbu : service Python des graphiques (port 5000) + site Next.js (port 3000), puis ouvre le navigateur.
# Usage : bash lancer_app.sh   (ou double-clic sur « Lancer Plein Carbu.command »)
set -euo pipefail
cd "$(dirname "$0")"
RACINE=$(pwd)
mkdir -p etl/logs

if curl -s -m 2 -o /dev/null http://127.0.0.1:5000/api/etat; then
  echo "Service Python : déjà lancé"
else
  echo "Service Python : démarrage…"
  (cd etl/app_flotte && nohup "$RACINE/.venv/bin/python" app.py > "$RACINE/etl/logs/app_flotte.log" 2>&1 &)
fi

if curl -s -m 2 -o /dev/null http://localhost:3000/api/v1/departements; then
  echo "Site : déjà lancé"
else
  cd web
  [ -f .env.local ] || { echo "Créer web/.env.local à partir de web/.env.example"; exit 1; }
  [ -d node_modules ] || npm install
  [ -d .next ] || npm run build
  echo "Site : démarrage…"
  nohup npm start > "$RACINE/etl/logs/site.log" 2>&1 &
  cd ..
fi

for i in $(seq 1 60); do curl -s -m 2 -o /dev/null http://localhost:3000/api/v1/departements && break; sleep 1; done
open http://localhost:3000
echo "Plein Carbu est ouvert : http://localhost:3000 (cette fenêtre peut être fermée)."
