#!/usr/bin/env bash
# Prépare les variables d'une application Coolify, à coller dans « Developer view ».
#   bash deploiement/coolify/generer_variables.sh staging
#   bash deploiement/coolify/generer_variables.sh production
# Le script demande (saisie masquée, rien dans l'historique du terminal) l'adresse interne de la base :
#   Coolify → ressource PostgreSQL → « Postgres URL (internal) », copiée telle quelle (utilisateur postgres, hôte interne, port 5432, base)
# Elle donne DATABASE_URL_ADMIN (service « initialisation ») ; les 4 adresses des rôles visent le même hôte et la
# même base (souvent « postgres » si export.sql a été importé par Coolify). Les mots de passe des rôles viennent de
# deploiement/.base.env s'il existe, sinon sont tirés au hasard : l'initialisation les pose sur les rôles à chaque
# déploiement. Relancé, le script garde les secrets déjà générés (sessions et clés restent valables).
# Écrit deploiement/coolify/variables.<environnement>.local.env (ignoré par Git, droits 600) ; n'affiche aucune valeur.
set -euo pipefail
cd "$(dirname "$0")/../.."
ENV="${1:?environnement : staging ou production}"
case "$ENV" in
  staging) URL_SITE=https://staging.plein-carbu.fr ;;
  production) URL_SITE=https://plein-carbu.fr ;;
  *) echo "environnement : staging ou production" >&2; exit 1 ;;
esac
SORTIE="deploiement/coolify/variables.$ENV.local.env"

ADMIN="${URL_ADMIN_COOLIFY:-}"
if [[ -z "$ADMIN" ]]; then
  read -rsp "Postgres URL (internal) de la base Coolify : " ADMIN; echo
fi
RE='^(postgres|postgresql)://([^:/@]+):([^@]+)@([^:/@]+)(:([0-9]+))?/([A-Za-z0-9_-]+)'
[[ "$ADMIN" =~ $RE ]] || { echo "adresse non reconnue : attendu l’adresse « Postgres URL (internal) » complète de Coolify" >&2; exit 1; }
HOTE="${BASH_REMATCH[4]}"; PORT="${BASH_REMATCH[6]:-5432}"; BASE="${BASH_REMATCH[7]}"

ancienne() { [[ -f "$SORTIE" ]] && grep -E "^$1=" "$SORTIE" | head -1 | cut -d= -f2- || true; }
mdp() {   # mot de passe du rôle : .base.env, sinon celui déjà généré, sinon aléatoire (alphanumérique)
  local var="MDP_$(echo "$1" | tr a-z A-Z)" existante
  [[ -f deploiement/.base.env ]] && source deploiement/.base.env
  if [[ -n "${!var:-}" ]]; then echo "${!var}"; return; fi
  existante=$(ancienne "DATABASE_URL_$(echo "$1" | tr a-z A-Z)" | sed -E 's#^[^:]+://[^:]+:([^@]+)@.*#\1#')
  [[ -n "$existante" ]] && echo "$existante" || openssl rand -hex 24
}
PROTO=postgresql
url() { printf '%s://datacarbu_%s:%s@%s:%s/%s' "$PROTO" "$1" "$(mdp "$1")" "$HOTE" "$PORT" "$BASE"; }   # gabarit
garder() { local v; v=$(ancienne "$1"); [[ -n "$v" && "$v" != A_SAISIR ]] && echo "$v" || eval "$2"; }

umask 077
{
  echo "DATABASE_URL_ADMIN=$ADMIN"
  echo "DATABASE_URL_LECTURE=$(url lecture)"
  echo "DATABASE_URL_CHARGEUR=$(url chargeur)"
  echo "DATABASE_URL_AUTH=$(url auth)"
  echo "DATABASE_URL_MASTRA=$(url mastra)"
  echo "BETTER_AUTH_SECRET=$(garder BETTER_AUTH_SECRET 'openssl rand -base64 32')"
  echo "BETTER_AUTH_URL=$URL_SITE"
  echo "PLATEFORME_CLE=$(garder PLATEFORME_CLE 'openssl rand -hex 32')"
  echo "AGENTS_CLE=$(garder AGENTS_CLE 'openssl rand -hex 32')"
  echo "GROQ_API_KEY=$(garder GROQ_API_KEY 'echo A_SAISIR')"
  echo "GROQ_MODELE=openai/gpt-oss-120b"
  echo "QUESTIONS_PAR_JOUR=200"
} > "$SORTIE.tmp"
mv "$SORTIE.tmp" "$SORTIE"; chmod 600 "$SORTIE"
echo "Écrit : $SORTIE (droits 600, ignoré par Git) — base « $BASE ». Variables :"
cut -d= -f1 "$SORTIE" | sed 's/^/  /'
grep -q '^GROQ_API_KEY=A_SAISIR' "$SORTIE" && echo "À faire : remplacer GROQ_API_KEY=A_SAISIR par une clé Groq neuve."
echo "Ensuite : Coolify → application $ENV → Environment Variables → Developer view → coller → Save → Redeploy."
