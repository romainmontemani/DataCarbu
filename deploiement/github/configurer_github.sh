#!/usr/bin/env bash
# Configure le dépôt GitHub du projet. Prérequis :
#   - l'organisation existe déjà (création seulement par l'interface web : github.com/organizations/plan) ;
#   - gh est connecté avec un compte propriétaire de l'organisation (gh auth status) ;
#   - deploiement/github/equipe.env rempli (copie de equipe.env.example ; seulement des identifiants GitHub publics).
# Usage :  bash deploiement/github/configurer_github.sh
set -euo pipefail
cd "$(dirname "$0")"
source ./equipe.env          # ORG, DEPOT, VISIBILITE, DEVELOPPEURS, PROFESSEURS
: "${ORG:?}" "${DEPOT:?}" "${VISIBILITE:?public ou private}"

echo "== 1. Dépôt $ORG/$DEPOT ($VISIBILITE)"
gh repo view "$ORG/$DEPOT" >/dev/null 2>&1 || gh repo create "$ORG/$DEPOT" --"$VISIBILITE" \
  --description "Plein Carbu : prix des carburants, prévisions et conseil pour gestionnaires de flotte"
gh api -X PATCH "repos/$ORG/$DEPOT" -F delete_branch_on_merge=true -F allow_merge_commit=false \
  -F allow_squash_merge=true -F allow_rebase_merge=false >/dev/null

echo "== 2. Équipes et droits"
gh api "orgs/$ORG/teams/developpeurs" >/dev/null 2>&1 || gh api -X POST "orgs/$ORG/teams" -f name=developpeurs -f privacy=closed >/dev/null
gh api "orgs/$ORG/teams/professeurs"  >/dev/null 2>&1 || gh api -X POST "orgs/$ORG/teams" -f name=professeurs  -f privacy=closed >/dev/null
gh api -X PUT "orgs/$ORG/teams/developpeurs/repos/$ORG/$DEPOT" -f permission=push     >/dev/null   # écrire, ouvrir des PR, relire
gh api -X PUT "orgs/$ORG/teams/professeurs/repos/$ORG/$DEPOT"  -f permission=pull     >/dev/null   # lecture seule (+ commentaires de revue)
for u in $DEVELOPPEURS; do gh api -X PUT "orgs/$ORG/teams/developpeurs/memberships/$u" -f role=member >/dev/null && echo "  invité développeur : $u"; done
for u in $PROFESSEURS;  do gh api -X PUT "orgs/$ORG/teams/professeurs/memberships/$u"  -f role=member >/dev/null && echo "  invité professeur (lecture) : $u"; done
# Rôle de base de l'organisation : aucun droit par défaut sur les dépôts
gh api -X PATCH "orgs/$ORG" -f default_repository_permission=none >/dev/null

echo "== 3. Protection de main et production (ruleset)"
cat > /tmp/ruleset.json <<'EOF'
{
  "name": "protection-main-production",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH", "refs/heads/production"], "exclude": [] } },
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 1,
        "dismiss_stale_reviews_on_push": true,
        "require_last_push_approval": true,
        "require_code_owner_review": false,
        "required_review_thread_resolution": true } },
    { "type": "required_status_checks", "parameters": {
        "strict_required_status_checks_policy": true,
        "required_status_checks": [ { "context": "gitleaks" } ] } }
  ],
  "bypass_actors": []
}
EOF
if gh api "repos/$ORG/$DEPOT/rulesets" --jq '.[].name' 2>/dev/null | grep -qx protection-main-production; then
  echo "  ruleset déjà présent"
else
  gh api -X POST "repos/$ORG/$DEPOT/rulesets" --input /tmp/ruleset.json >/dev/null \
    && echo "  ruleset créé" \
    || echo "  ÉCHEC : dépôt privé sur GitHub Free ? Les règles n'y sont pas disponibles (voir runbook, étape 4)."
fi
rm -f /tmp/ruleset.json

echo "== 4. Détection de secrets GitHub (gratuite pour un dépôt public)"
gh api -X PATCH "repos/$ORG/$DEPOT" --input - >/dev/null <<'EOF' \
  && echo "  secret scanning + push protection activés" \
  || echo "  non disponible sur ce plan : gitleaks (workflow secrets.yml) reste actif"
{ "security_and_analysis": { "secret_scanning": {"status":"enabled"}, "secret_scanning_push_protection": {"status":"enabled"} } }
EOF
gh api -X PUT "repos/$ORG/$DEPOT/vulnerability-alerts" >/dev/null 2>&1 && echo "  alertes Dependabot activées" || true

echo "TERMINÉ. Vérifier : gh api repos/$ORG/$DEPOT/rulesets ; Settings → Code security"
