---
title: "DataCarbu — Architecture Spine"
template: arch-spine
version: 1.0.0
status: draft
created: 2026-12-15
sources: [_bmad-output/2-version-revue/prd-datacarbu.md, etl/README.md, etl/app_flotte/app.py]
---

<!-- VERSION FIGÉE : premier jet de l'agent architecte (Winston) en mode « fast », avant relecture. Ne pas modifier. -->

# DataCarbu — Architecture Spine

## Context and inherited invariants

PRD : [prd-datacarbu.md](../2-version-revue/prd-datacarbu.md). Invariants hérités : INV-1 à INV-9. OKR : OKR-1 (fraîcheur ≥ 90 %), OKR-2 (gain de prévision), OKR-3 (usage du pilote).

## Design paradigm and boundaries

Monolithe modulaire Python : un dépôt, trois processus.

```mermaid
flowchart LR
  U[Gestionnaire] -->|HTTPS| NG[Nginx]
  NG --> API[API FastAPI]
  API --> DB[(PostgreSQL)]
  W[Worker Celery + Redis] --> DB
  W -->|XML / API| SRC[Sources publiques]
  W --> ML[Modèle de prévision]
  API --> LLM[LLM : GPT / Claude]
  AG[Agents IA] --> API
```

- **Collecte** : worker Celery planifié (beat) : chargement quotidien, prévisions hebdomadaires.
- **API de la plateforme** : réécrire l'API en FastAPI pour bénéficier de la validation et d'OpenAPI. [ASSUMPTION : l'équipe accepte la réécriture]
- **Interface web** : application Flask existante, consommatrice de l'API FastAPI.
- **Base** : PostgreSQL, déjà locale et non exposée.
- **Modèle de prédiction** : notebook exécuté chaque semaine, prévisions dans `prevision_prix`.

## AI and probabilistic boundaries

- Un **agent IA** répond aux questions du gestionnaire en langage naturel ; il interroge directement la base en SQL (text-to-SQL) pour rester flexible.
- Le LLM rédige l'e-mail du matin.
- Modèle : GPT-4o ou Claude, selon le coût. [ASSUMPTION]

## Invariants and decisions

### AD-1 — FastAPI pour l'API
- **Binds:** all · **Prevents:** API non documentée · **Rule:** toute route JSON passe par FastAPI.

### AD-2 — Celery + Redis pour les tâches
- **Binds:** E01, E03 · **Prevents:** tâches perdues · **Rule:** chaque tâche planifiée est une tâche Celery.

### AD-3 — Hébergement cloud
- **Binds:** all · **Rule:** déploiement sur AWS (EC2 + RDS PostgreSQL). [ASSUMPTION]

### AD-4 — Agent text-to-SQL
- **Binds:** E03 · **Rule:** l'agent génère le SQL nécessaire pour répondre.

## Stack

| Name | Version |
|---|---|
| Python | 3.12 |
| PostgreSQL | 16 |
| FastAPI | latest |
| Celery / Redis | latest |
| Flask | 3 |

## Structural seed and operations

Environnements : dev (Mac), prod (AWS). Sauvegardes RDS automatiques. Supervision : CloudWatch.

## Explicitly deferred decisions

Schéma détaillé des tables : arch-epic.
