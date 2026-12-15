#!/bin/bash
# Programme les mises à jour automatiques de DataCarbu avec launchd (le planificateur de macOS).
#
#   ./installer_macos.sh              installe (ou réinstalle) les deux tâches
#   ./installer_macos.sh desinstaller retire les deux tâches
#   ./installer_macos.sh etat         affiche l'état des tâches et la fin du journal
#   ./installer_macos.sh lancer quotidienne|hebdomadaire|temps_reel   lance une tâche tout de suite
#
# Horaires (modifiables ci-dessous) :
#   - chaque jour à 7 h 00        : chargement des nouveaux prix
#   - chaque lundi à 8 h 00       : recalcul du notebook et des prévisions
#   - toutes les 10 minutes       : flux temps réel officiel chargé dans la base
# Si le Mac est en veille à l'heure prévue, la tâche se lance à son réveil. S'il est éteint, elle est sautée
# (celle du lendemain rattrape les prix : le fichier annuel contient toute l'année).
set -euo pipefail

HEURE_QUOTIDIENNE=7;  MINUTE_QUOTIDIENNE=0
JOUR_HEBDO=1;         HEURE_HEBDO=8; MINUTE_HEBDO=0      # 1 = lundi … 7 = dimanche

ICI="$(cd "$(dirname "$0")" && pwd)"
ETL="$(dirname "$ICI")"
RACINE="$(dirname "$ETL")"
PYTHON="$RACINE/.venv/bin/python"
AGENTS="$HOME/Library/LaunchAgents"
DOMAINE="gui/$(id -u)"
TACHES=(quotidienne hebdomadaire temps_reel)
INTERVALLE_TEMPS_REEL=600   # secondes

label() { echo "com.datacarbu.maj-$1"; }
plist() { echo "$AGENTS/$(label "$1").plist"; }

ecrire_plist() {   # $1 = type, $2 = clé de planification et sa valeur
  cat > "$(plist "$1")" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$(label "$1")</string>
  <key>ProgramArguments</key>
  <array>
    <string>$PYTHON</string>
    <string>$ICI/mise_a_jour.py</string>
    <string>$1</string>
  </array>
  <key>WorkingDirectory</key><string>$ETL</string>
  $2
  <key>StandardOutPath</key><string>$ETL/logs/launchd_$1.log</string>
  <key>StandardErrorPath</key><string>$ETL/logs/launchd_$1.log</string>
  <key>ProcessType</key><string>Background</string>
  <key>LowPriorityIO</key><true/>
</dict>
</plist>
EOF
  plutil -lint "$(plist "$1")" >/dev/null
}

desinstaller() {
  for t in "${TACHES[@]}"; do
    launchctl bootout "$DOMAINE/$(label "$t")" 2>/dev/null || true
    rm -f "$(plist "$t")"
  done
}

case "${1:-installer}" in
  installer)
    [ -x "$PYTHON" ] || { echo "Python introuvable : $PYTHON (créez d'abord l'environnement .venv)"; exit 1; }
    [ -f "$ETL/.env" ] || { echo "Fichier $ETL/.env absent : la base ne serait pas trouvée"; exit 1; }
    mkdir -p "$AGENTS" "$ETL/logs"
    desinstaller
    ecrire_plist quotidienne "<key>StartCalendarInterval</key><dict><key>Hour</key><integer>$HEURE_QUOTIDIENNE</integer><key>Minute</key><integer>$MINUTE_QUOTIDIENNE</integer></dict>"
    ecrire_plist hebdomadaire "<key>StartCalendarInterval</key><dict><key>Weekday</key><integer>$JOUR_HEBDO</integer><key>Hour</key><integer>$HEURE_HEBDO</integer><key>Minute</key><integer>$MINUTE_HEBDO</integer></dict>"
    ecrire_plist temps_reel "<key>StartInterval</key><integer>$INTERVALLE_TEMPS_REEL</integer><key>RunAtLoad</key><true/>"
    for t in "${TACHES[@]}"; do launchctl bootstrap "$DOMAINE" "$(plist "$t")"; done
    printf "Installé :\n  - chargement des prix tous les jours à %dh%02d\n  - prévisions tous les lundis à %dh%02d\n  - flux temps réel toutes les %d minutes\n" \
      $HEURE_QUOTIDIENNE $MINUTE_QUOTIDIENNE $HEURE_HEBDO $MINUTE_HEBDO $((INTERVALLE_TEMPS_REEL / 60))
    echo "Journal : $ETL/logs/automatisation.log"
    ;;
  desinstaller)
    desinstaller; echo "Tâches retirées." ;;
  etat)
    for t in "${TACHES[@]}"; do
      if launchctl print "$DOMAINE/$(label "$t")" >/dev/null 2>&1; then
        code=$(launchctl print "$DOMAINE/$(label "$t")" | awk -F'= ' '/last exit code/{print $2; exit}')
        echo "$t : programmée (dernier code de sortie : ${code:-jamais lancée})"
      else
        echo "$t : non installée"
      fi
    done
    echo "--- fin du journal ---"; tail -n 15 "$ETL/logs/automatisation.log" 2>/dev/null || echo "(vide)"
    echo "--- temps réel ---"; tail -n 4 "$ETL/logs/temps_reel.log" 2>/dev/null || echo "(vide)"
    ;;
  lancer)
    t="${2:?préciser quotidienne, hebdomadaire ou temps_reel}"
    launchctl kickstart "$DOMAINE/$(label "$t")" && echo "Tâche $t lancée en arrière-plan : suivez $ETL/logs/automatisation.log"
    ;;
  *) echo "usage : $0 [installer|desinstaller|etat|lancer quotidienne|hebdomadaire|temps_reel]"; exit 1 ;;
esac
