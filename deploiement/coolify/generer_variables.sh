#!/usr/bin/env bash
# Prépare les variables d'une application Coolify, à coller dans « Developer view ».
#   bash deploiement/coolify/generer_variables.sh staging <hote_interne_postgres>
#   bash deploiement/coolify/generer_variables.sh production <hote_interne_postgres>
# <hote_interne_postgres> : dans Coolify, ressource plein-carbu-db → « Postgres URL (internal) », la partie après « @ »
#   et avant « :5432 » (un identifiant du type abc123xyz).
# Lit les mots de passe des rôles dans deploiement/.base.env (les mêmes que ceux posés par migrer_base.sh).
# Écrit deploiement/coolify/variables.<environnement>.local.env (ignoré par Git, droits 600) ; n'affiche aucune valeur.
set -euo pipefail
cd "$(dirname "$0")/../.."
ENV="${1:?environnement : staging ou production}"
HOTE="${2:?hôte interne de la base (Coolify → plein-carbu-db → Postgres URL internal)}"
case "$ENV" in
  staging) URL_SITE=https://staging.plein-carbu.fr ;;
  production) URL_SITE=https://plein-carbu.fr ;;
  *) echo "environnement : staging ou production" >&2; exit 1 ;;
esac
[[ -f deploiement/.base.env ]] || { echo "deploiement/.base.env manquant : le créer depuis .base.env.example (runbook § 5.3)" >&2; exit 1; }
source deploiement/.base.env
for v in MDP_CHARGEUR MDP_LECTURE MDP_AUTH MDP_MASTRA; do
  [[ -n "${!v:-}" ]] || { echo "$v vide dans deploiement/.base.env" >&2; exit 1; }
done
SORTIE="deploiement/coolify/variables.$ENV.local.env"
PROTO=postgresql
url() { printf '%s://datacarbu_%s:%s@%s:5432/datacarbu' "$PROTO" "$1" "$2" "$HOTE"; }   # gabarit, aucune valeur
GROQ_EXISTANTE=$( [[ -f "$SORTIE" ]] && grep -E '^GROQ_API_KEY=' "$SORTIE" | cut -d= -f2- || true )
umask 077
cat > "$SORTIE" <<FIN
DATABASE_URL_LECTURE=$(url lecture "$MDP_LECTURE")
DATABASE_URL_CHARGEUR=$(url chargeur "$MDP_CHARGEUR")
DATABASE_URL_AUTH=$(url auth "$MDP_AUTH")
DATABASE_URL_MASTRA=$(url mastra "$MDP_MASTRA")
BETTER_AUTH_SECRET=$(openssl rand -base64 32)
BETTER_AUTH_URL=$URL_SITE
PLATEFORME_CLE=$(openssl rand -hex 32)
AGENTS_CLE=$(openssl rand -hex 32)
GROQ_API_KEY=${GROQ_EXISTANTE:-A_SAISIR}
GROQ_MODELE=openai/gpt-oss-120b
QUESTIONS_PAR_JOUR=200
FIN
chmod 600 "$SORTIE"
echo "Écrit : $SORTIE (droits 600, ignoré par Git). Variables :"
cut -d= -f1 "$SORTIE" | sed 's/^/  /'
grep -q '^GROQ_API_KEY=A_SAISIR' "$SORTIE" && echo "À faire : remplacer GROQ_API_KEY=A_SAISIR par une clé Groq neuve."
echo "Ensuite : Coolify → application $ENV → Environment Variables → Developer view → coller → Save → Redeploy."
