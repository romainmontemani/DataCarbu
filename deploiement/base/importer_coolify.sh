#!/usr/bin/env bash
# Charge deploiement/base/import_coolify.local.sql.gz (fabriqué par preparer_import.sh) dans la PostgreSQL de Coolify,
# à travers un tunnel SSH : le port de la base n'est jamais ouvert sur Internet.
#
# 1. Dans un autre terminal, ouvrir le tunnel (runbook § 5.2) :
#      ssh -N -L 15432:<ip_du_conteneur_postgres>:5432 <utilisateur>@<ip_du_vps>
# 2. Dans deploiement/.base.env, remplacer MOT_DE_PASSE_COOLIFY dans URL_ADMIN par le mot de passe « postgres »
#    affiché par Coolify (ressource plein-carbu-db).
# 3. Depuis la racine du projet :  bash deploiement/base/importer_coolify.sh
#
# Sécurité : refuse de charger si la base « datacarbu » contient déjà des tables (pas de double import).
set -euo pipefail
cd "$(dirname "$0")/../.."
PG=${PG:-/opt/homebrew/opt/postgresql@18/bin}
FICHIER=deploiement/base/import_coolify.local.sql.gz
masque() { sed -E 's#(://[^:@/]*:)[^@]*@#\1[MASQUÉ]@#g'; }

[[ -f "$FICHIER" ]] || { echo "Fichier absent : lancer d'abord bash deploiement/base/preparer_import.sh" >&2; exit 1; }
source deploiement/.base.env
[[ "${URL_ADMIN:-}" != *MOT_DE_PASSE_COOLIFY* ]] || { echo "Renseigner le mot de passe postgres de Coolify dans URL_ADMIN (deploiement/.base.env)" >&2; exit 1; }
URL_BASE="${URL_ADMIN%/*}/datacarbu"

echo "== Tunnel et serveur : $(echo "$URL_ADMIN" | masque)"
"$PG/psql" "$URL_ADMIN" -Atc "SELECT 'PostgreSQL ' || current_setting('server_version')" \
  || { echo "Serveur injoignable : le tunnel SSH est-il ouvert ?" >&2; exit 1; }

echo "== Base datacarbu"
if [[ "$("$PG/psql" "$URL_ADMIN" -Atc "SELECT count(*) FROM pg_database WHERE datname = 'datacarbu'")" == 0 ]]; then
  "$PG/psql" "$URL_ADMIN" -qc "CREATE DATABASE datacarbu" && echo "créée"
else
  N=$("$PG/psql" "$URL_BASE" -Atc "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public', 'auth', 'mastra')")
  [[ "$N" == 0 ]] || { echo "La base datacarbu contient déjà $N tables : import refusé (déjà fait ?)." >&2; exit 1; }
  echo "existe, vide"
fi

echo "== Import ($(du -h "$FICHIER" | cut -f1) compressés, quelques minutes selon la connexion)"
gunzip -c "$FICHIER" | "$PG/psql" "$URL_BASE" -q 2>&1 | grep -vE '^ set_config|^-+$|^\(1 row\)$|^ *$' | masque
echo "Toutes les lignes du contrôle doivent afficher « conforme »."
echo "Ensuite : bash deploiement/coolify/generer_variables.sh <staging|production> <hote_interne>"
