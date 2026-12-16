# Plein Carbu (projet DataCarbu)

Plein Carbu dit **où et quand faire le plein**, à partir des prix officiels de ≈ 9 400 stations françaises,
mis à jour toutes les 10 minutes : prix, carte, stations les moins chères autour d'une adresse, prévision à 7 jours,
simulateur d'économies et assistant IA.

**Plateforme en ligne (publique, sans compte) :** http://bpfxug9l93ok4apahzgeayt8.151.80.143.204.sslip.io
(bientôt `plein-carbu.fr`). Les identifiants de démonstration des écrans de l'équipe sont transmis à part :
aucun mot de passe n'est écrit dans ce dépôt.

## Les trois parties

| Dossier | Rôle | Technologies |
|---|---|---|
| [`etl/`](etl/README.md) | **Collecte** : flux officiel (10 min), fichier annuel, contrôles qualité, prévisions ; seul à écrire les données | Python 3.14, pandas, scikit-learn, psycopg 3 |
| [`agents/`](agents/CLAUDE.md) | **Agents Mastra** : superviseur + 3 spécialistes, 9 outils, 2 workflows, serveur MCP, évaluation sur 20 questions | Node 24, Mastra, Groq (gpt-oss-120b) |
| [`web/`](web/README.md) | **Plateforme** : écrans, API REST `/api/v1`, contrôle d'accès | Next.js 16, React 19, TypeScript, Leaflet |

Base PostgreSQL 18, contrat entre les trois parties : un rôle par service, chacun limité à son schéma.

## Documents

| Document | Lien |
|---|---|
| Guide utilisateur (1 page) | [PDF](docs/guide/guide_utilisateur.pdf) · [texte](docs/guide/GUIDE_UTILISATEUR.md) |
| Documentation technique (plateforme, API, agents, déploiement) | [DOCUMENTATION_TECHNIQUE.md](docs/technique/DOCUMENTATION_TECHNIQUE.md) |
| Grille d'évaluation des agents (20 questions) | [Excel](docs/evaluation/grille_evaluation_agents.xlsx) · [rapport](agents/eval/RESULTATS.md) |
| Architecture et décisions (ADR-001 à 012) | [ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) · [décisions](docs/architecture/decisions/README.md) |
| Mise en production pas à pas | [Runbook](docs/runbook/RUNBOOK_MISE_EN_PLACE.md) |
| Règles de travail (humains et agents) | [CLAUDE.md](CLAUDE.md) |

## Lancer en local

```bash
python3 -m venv .venv && .venv/bin/pip install -r etl/requirements.txt
cp etl/.env.example etl/.env && cp web/.env.example web/.env.local     # renseigner les valeurs
bash lancer_app.sh                                                      # http://localhost:3000
```

Tests : `cd web && npm test && npm run typecheck` · `cd agents && npm test` · `cd etl && ../.venv/bin/python -m pytest`.

## Déploiement

Coolify sur un VPS OVHcloud, à partir de `docker-compose.yml`. Toute PR fusionnée dans `dev` se déploie automatiquement,
après la CI (tests et détection de secrets). Voir la [documentation technique, § 7](docs/technique/DOCUMENTATION_TECHNIQUE.md).
