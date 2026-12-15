#!/bin/bash
# Double-cliquez sur ce fichier pour démarrer le site du gestionnaire de flotte (Flask)
# et l'ouvrir dans le navigateur. Pour l'arrêter : fermez cette fenêtre ou faites Ctrl+C.
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-5000}"
ADRESSE="http://127.0.0.1:$PORT"

if curl -s -o /dev/null "$ADRESSE/api/etat"; then
  echo "Le site tourne déjà : ouverture de $ADRESSE"
  open "$ADRESSE"; exit 0
fi

source .venv/bin/activate || { echo "Environnement .venv introuvable."; read -r -p "Entrée pour fermer"; exit 1; }
cd etl/app_flotte || exit 1

# ouvre le navigateur dès que le serveur répond
( for _ in $(seq 1 60); do
    curl -s -o /dev/null "$ADRESSE/api/etat" && { open "$ADRESSE"; break; }
    sleep 1
  done ) &

echo "Démarrage du site sur $ADRESSE (laissez cette fenêtre ouverte)…"
python app.py --port "$PORT"
echo
echo "Le site s'est arrêté. En cas de problème : python etl/verifier_installation.py"
read -r -p "Appuyez sur Entrée pour fermer cette fenêtre"
