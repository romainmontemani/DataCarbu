#!/usr/bin/env bash
# Fabrique le fichier d'import de la base de production, à charger UNE fois dans la PostgreSQL 18 vide de Coolify :
#   deploiement/base/import_coolify.local.sql.gz   (ignoré par Git, droits 600 : il contient les mots de passe des rôles)
#
# Contenu, dans l'ordre (un seul fichier, à exécuter en superutilisateur « postgres » dans la base « datacarbu ») :
#   1. rôles datacarbu_* et schémas (migration 001), mots de passe de deploiement/.base.env
#   2. données carburant : schéma public seulement, objets appartenant à datacarbu_chargeur
#      (PAS les schémas auth et mastra de la base locale : comptes de test, jetons de session, traces d'essai)
#   3. droits de lecture (002), tables vides des agents (003) et des comptes (004)
#   4. contrôle : nombre de lignes de chaque table comparé à la base locale au moment de l'export
#
# Usage, depuis la racine du projet :  bash deploiement/base/preparer_import.sh
# Si deploiement/.base.env n'existe pas, il est créé avec des mots de passe aléatoires (jamais affichés).
set -euo pipefail
cd "$(dirname "$0")/../.."
PG=${PG:-/opt/homebrew/opt/postgresql@18/bin}
SORTIE=deploiement/base/import_coolify.local.sql.gz
masque() { sed -E 's#(://[^:@/]*:)[^@]*@#\1[MASQUÉ]@#g'; }

# 1. Mots de passe des rôles de production
if [[ ! -f deploiement/.base.env ]]; then
  gen() { openssl rand -base64 48 | tr -d '/+=\n' | cut -c1-32; }
  ( umask 077
    { echo "# Créé par preparer_import.sh — mots de passe des rôles de PRODUCTION (ne jamais commiter)"
      echo "URL_ADMIN=postgresql://postgres:MOT_DE_PASSE_COOLIFY@localhost:15432/postgres"
      for r in CHARGEUR LECTURE AUTH MASTRA; do echo "MDP_$r=$(gen)"; done
    } > deploiement/.base.env )
  echo "Créé : deploiement/.base.env (mots de passe aléatoires, droits 600)"
fi
source deploiement/.base.env
for v in MDP_CHARGEUR MDP_LECTURE MDP_AUTH MDP_MASTRA; do
  [[ "${!v:-}" =~ ^[A-Za-z0-9]{16,}$ ]] || { echo "$v absent ou invalide (lettres et chiffres, 16 au moins)" >&2; exit 1; }
done

# 2. Base locale (source)
URL_LOCALE=$(grep -E '^DATABASE_URL=' etl/.env | cut -d= -f2-)
echo "Source : $(echo "$URL_LOCALE" | masque)"
TABLES=$("$PG/psql" "$URL_LOCALE" -Atc "SELECT string_agg(quote_ident(tablename), ' ' ORDER BY tablename) FROM pg_tables WHERE schemaname = 'public'")
ATTENDU=$(for t in $TABLES; do
  n=$("$PG/psql" "$URL_LOCALE" -Atc "SELECT count(*) FROM public.$t"); printf "('%s', %s)," "$t" "$n"; done | sed 's/,$//')

# 3. Fichier d'import
umask 077
{
  echo "-- Import Plein Carbu pour PostgreSQL 18 (Coolify), généré le $(date '+%d/%m/%Y %H:%M'). CONFIDENTIEL : mots de passe des rôles."
  echo '\set ON_ERROR_STOP on'
  printf "\\\\set mdp_chargeur '%s'\n\\\\set mdp_lecture '%s'\n\\\\set mdp_auth '%s'\n\\\\set mdp_mastra '%s'\n" \
    "$MDP_CHARGEUR" "$MDP_LECTURE" "$MDP_AUTH" "$MDP_MASTRA"
  echo '\echo == 1/4 Rôles et schémas (001)'
  cat etl/migrations/001_roles_schemas.sql
  echo '\echo == 2/4 Données carburant (schéma public, propriétaire datacarbu_chargeur)'
  echo 'SET ROLE datacarbu_chargeur;'
  # « CREATE SCHEMA public » retiré : le schéma existe déjà dans toute base neuve (et appartient à son propriétaire)
  "$PG/pg_dump" --no-owner --no-acl --no-comments -n public "$URL_LOCALE" | sed '/^CREATE SCHEMA public;$/d'
  echo 'RESET ROLE;'
  echo '\echo == 3/4 Droits de lecture (002), agents (003), comptes (004)'
  cat etl/migrations/002_droits_lecture.sql etl/migrations/003_assistant_mastra.sql etl/migrations/004_auth.sql
  echo 'RESET ROLE; SET search_path = public;'
  echo '\echo == 4/4 Contrôle : lignes importées / lignes de la base locale au moment de l export'
  echo "\\set QUIET on"
  echo "CREATE TEMP TABLE attendu(t text, n bigint); INSERT INTO attendu VALUES $ATTENDU;"
  echo "SELECT format('SELECT %L AS table_, %s AS attendu, count(*) AS trouve, CASE WHEN count(*) >= %s THEN ''conforme'' ELSE ''ÉCART'' END AS etat FROM public.%I', t, n, n, t) FROM attendu ORDER BY t \\gexec"
  echo "\\unset QUIET"
  echo "SELECT 'schéma ' || nspname AS objet, count(c.oid) AS tables FROM pg_namespace n LEFT JOIN pg_class c ON c.relnamespace = n.oid AND c.relkind = 'r' WHERE nspname IN ('public', 'auth', 'mastra') GROUP BY nspname ORDER BY 1;"
  echo '\echo Import terminé.'
} | gzip -6 > "$SORTIE"
chmod 600 "$SORTIE"
echo "Écrit : $SORTIE ($(du -h "$SORTIE" | cut -f1), droits 600, ignoré par Git)"
echo "Tables exportées : $(echo $TABLES | wc -w | tr -d ' ') ; aucune donnée des schémas auth et mastra."
