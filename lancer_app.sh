#!/usr/bin/env bash
# Lance Plein Carbu en local : service Python des graphiques (5000), agents Mastra (4111), site Next.js (3000).
# Reconstruit le site et les agents si le code a changé depuis la dernière construction, puis ouvre le navigateur.
# Usage : bash lancer_app.sh   (ou double-clic sur « Lancer Plein Carbu.command »)
set -euo pipefail
cd "$(dirname "$0")"
RACINE=$(pwd)
mkdir -p etl/logs

ecoute() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }
# Vrai si un fichier source est plus récent que le témoin de construction (ou si le témoin manque)
perime() { local temoin="$1"; shift; [ ! -e "$temoin" ] || [ -n "$(find "$@" -newer "$temoin" -type f -not -path '*/node_modules/*' 2>/dev/null | head -1)" ]; }

# --- 1. Service Python des graphiques
if curl -s -m 2 -o /dev/null http://127.0.0.1:5000/api/etat; then
  echo "Service Python : déjà lancé"
else
  echo "Service Python : démarrage…"
  (cd etl/app_flotte && nohup "$RACINE/.venv/bin/python" app.py > "$RACINE/etl/logs/app_flotte.log" 2>&1 &)
fi

# --- 2. Site Next.js
cd web
[ -f .env.local ] || { echo "Créer web/.env.local à partir de web/.env.example"; exit 1; }
[ -d node_modules ] || npm ci
if perime .next/BUILD_ID app components lib proxy.ts next.config.ts package.json; then
  echo "Site : code modifié, reconstruction…"
  npm run build > "$RACINE/etl/logs/site_construction.log" 2>&1 || { echo "Échec de la construction : etl/logs/site_construction.log"; exit 1; }
  ANCIEN=$(ecoute 3000 || true)
  [ -n "$ANCIEN" ] && { echo "Site : arrêt de l'ancienne version"; kill "$ANCIEN"; sleep 2; }
fi
if [ -n "$(ecoute 3000 || true)" ]; then
  echo "Site : déjà lancé (à jour)"
else
  echo "Site : démarrage…"
  PORT=3000 nohup npm start > "$RACINE/etl/logs/site.log" 2>&1 &
fi
cd ..

# --- 3. Agents Mastra (assistant, bulle de discussion, workflows) : facultatif, le site fonctionne sans
if [ -f agents/.env ]; then
  cd agents
  [ -d node_modules ] || npm ci
  if perime .mastra/output/index.mjs src package.json; then
    echo "Agents : code modifié, reconstruction…"
    npx mastra build > "$RACINE/etl/logs/agents_construction.log" 2>&1 || { echo "Échec : etl/logs/agents_construction.log"; exit 1; }
    ANCIEN=$(ecoute 4111 || true)
    [ -n "$ANCIEN" ] && { kill "$ANCIEN"; sleep 2; }
  fi
  if [ -n "$(ecoute 4111 || true)" ]; then
    echo "Agents : déjà lancés (à jour)"
  else
    echo "Agents : démarrage…"
    PLATEFORME_URL=http://127.0.0.1:3000 nohup node --env-file=.env .mastra/output/index.mjs > "$RACINE/etl/logs/agents.log" 2>&1 &
  fi
  cd ..
else
  echo "Agents : agents/.env absent, assistant désactivé (copier agents/.env.example)"
fi

for i in $(seq 1 60); do curl -s -m 2 -o /dev/null http://localhost:3000/connexion && break; sleep 1; done
open http://localhost:3000
echo "Plein Carbu est ouvert : http://localhost:3000 (cette fenêtre peut être fermée)."
