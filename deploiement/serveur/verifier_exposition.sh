#!/usr/bin/env bash
# À lancer depuis un poste de l'équipe (PAS depuis le serveur), en IPv4 et en IPv6 :
#   bash deploiement/serveur/verifier_exposition.sh            (lit deploiement/.serveur.env)
# Attendu : seuls 22, 80 et 443 sont OUVERTS. Tout le reste : fermé ou filtré.
set -uo pipefail
cd "$(dirname "$0")/.."
[[ -f .serveur.env ]] && source .serveur.env   # fichier local, ignoré par Git : VPS_IPV4=..., VPS_IPV6=...
: "${VPS_IPV4:?définissez VPS_IPV4 dans deploiement/.serveur.env}"
PORTS="21 22 25 80 443 3000 5432 5433 6001 6002 8000 8080 9000"
ok=1
for cible in "$VPS_IPV4" ${VPS_IPV6:-}; do
  echo "== $cible"
  for p in $PORTS; do
    if nc -z -G 3 -w 3 "$cible" "$p" 2>/dev/null; then etat="OUVERT"; else etat="fermé"; fi
    attendu=$([[ " 22 80 443 " == *" $p "* ]] && echo OUVERT || echo fermé)
    marque=$([[ $etat == "$attendu" ]] && echo "conforme" || { ok=0; echo "NON CONFORME"; })
    printf "  port %-5s %-7s %s\n" "$p" "$etat" "$marque"
  done
done
[[ $ok == 1 ]] && echo "RÉSULTAT : conforme" || { echo "RÉSULTAT : NON CONFORME, corriger avant d'aller plus loin"; exit 1; }
