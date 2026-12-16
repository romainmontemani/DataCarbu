#!/usr/bin/env bash
# Migre la base locale (Mac) vers PostgreSQL dans Coolify, à travers un tunnel SSH déjà ouvert.
# 1. Ouvrir le tunnel dans un autre terminal (voir runbook, étape 5) :
#      ssh -N -L 15432:<ip_du_conteneur_postgres>:5432 <utilisateur>@<ip_du_vps>
# 2. Lancer, depuis la racine du projet :
#      bash deploiement/base/migrer_base.sh
# Variables lues dans deploiement/.base.env (ignoré par Git) :
#   URL_ADMIN=postgresql://postgres:<mdp_coolify>@localhost:15432/postgres   (superutilisateur créé par Coolify)
#   MDP_CHARGEUR=... MDP_LECTURE=... MDP_AUTH=... MDP_MASTRA=...           (générés : openssl rand -base64 32)
set -euo pipefail
cd "$(dirname "$0")/../.."
PG=/opt/homebrew/opt/postgresql@18/bin
source deploiement/.base.env
masque() { sed -E 's#(://[^:@/]*:)[^@]*@#\1[MASQUÉ]@#g'; }
URL_LOCALE=$(grep -E '^DATABASE_URL=' etl/.env | cut -d= -f2-)
BASE=datacarbu
URL_BASE_ADMIN="${URL_ADMIN%/*}/$BASE"
DUMP=$(mktemp -d)/datacarbu.dump

echo "== 0. Tunnel joignable ?"
$PG/psql "$URL_ADMIN" -tAc "select version()" | masque

echo "== 1. Base $BASE (créée si absente)"
$PG/psql "$URL_ADMIN" -tAc "select 1 from pg_database where datname='$BASE'" | grep -q 1 \
  || $PG/psql "$URL_ADMIN" -c "create database $BASE" | masque

echo "== 2. Rôles et schémas (001)"
$PG/psql "$URL_BASE_ADMIN" -v ON_ERROR_STOP=1 -q \
  -v mdp_chargeur="$MDP_CHARGEUR" -v mdp_lecture="$MDP_LECTURE" -v mdp_auth="$MDP_AUTH" -v mdp_mastra="$MDP_MASTRA" \
  -f etl/migrations/001_roles_schemas.sql 2>&1 | masque

echo "== 3. Sauvegarde de la base locale (schéma public)"
$PG/pg_dump -Fc -Z 6 --no-owner --no-acl -n public -d "$URL_LOCALE" -f "$DUMP" 2>&1 | masque
ls -lh "$DUMP" | awk '{print "  fichier :", $5}'

echo "== 4. Restauration dans Coolify, objets appartenant à datacarbu_chargeur"
$PG/pg_restore --no-owner --no-acl --role=datacarbu_chargeur --single-transaction --exit-on-error \
  -d "$URL_BASE_ADMIN" "$DUMP" 2>&1 | grep -v 'schema "public" already exists' | masque || true

echo "== 5. Droits de lecture (002)"
$PG/psql "$URL_BASE_ADMIN" -v ON_ERROR_STOP=1 -q -f etl/migrations/002_droits_lecture.sql 2>&1 | masque

echo "== 5 bis. Schémas des agents (003) et des comptes (004) : vides, idempotents"
for f in 003_assistant_mastra 004_auth; do
  $PG/psql "$URL_BASE_ADMIN" -v ON_ERROR_STOP=1 -q -f "etl/migrations/$f.sql" 2>&1 | masque
done

echo "== 6. Vérification"
$PG/psql "$URL_BASE_ADMIN" -f deploiement/base/verifier_base.sql 2>&1 | masque
rm -rf "$(dirname "$DUMP")"
echo "Fichier de sauvegarde temporaire supprimé."
