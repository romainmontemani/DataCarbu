# ADR-010 — Organisation GitHub : un seul dépôt privé

**Statut :** proposée, **GitHub imposé par l'entreprise** · **Date :** 15/12/2026

> **État au 17/12/2026.** Le dépôt est **public** (projet open source, ADR-012). La CI lance tous les tests à chaque PR
> (pas de filtre par dossier). La production suit `dev` ; `test` et `prod` ne servent pas encore ([ADR-013](ADR-013-deploiement-provisoire.md)).

## Contexte

- Le projet n'a **pas encore de dépôt Git** (constaté le 15/12/2026).
- Le code comprend trois parties :
  - `etl/` en Python : chargement, prévisions, migrations SQL ;
  - `web/` en TypeScript : interface, API, agent Mastra, authentification ;
  - les fichiers de déploiement.
- Les deux langages partagent **un contrat, la base de données** (architecture, AD-3). Une migration SQL et les types TypeScript qui la lisent doivent changer **ensemble**.
- BMAD a été installé avec l'option « monorepo », et la méthode retenue (OpenSpec) range les specs à côté du code.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| **Un seul dépôt** (`datacarbu`) | Une migration et le code qui la lit dans **la même pull request** ; une seule revue ; specs, documents d'architecture et `AGENTS.md` au même endroit ; plus simple pour les agents IA de développement | Intégration continue à découper par dossier ; droits identiques sur tout le dépôt |
| Trois dépôts (`datacarbu-etl`, `datacarbu-web`, `datacarbu-infra`) | Droits et historiques séparés | Un changement de schéma touche deux dépôts : deux pull requests à synchroniser, risque de déployer l'une sans l'autre ; documentation éparpillée |
| Deux dépôts (code et infrastructure) | Secrets de déploiement isolés | Les secrets ne sont de toute façon pas dans GitHub (ADR-002) : pas de gain |

## Décision

**Un seul dépôt privé, `datacarbu`**, dans l'organisation GitHub de l'entreprise :

```text
datacarbu/
├── etl/           Python : chargement, prévisions, migrations SQL, tests
├── web/           TypeScript : Next.js, API /api/v1, Mastra, Better Auth, tests
├── deploiement/   Dockerfiles, configuration Coolify documentée, crontab
├── docs/          architecture, fiches de décision, schéma
├── openspec/      specs de référence et changements
├── _bmad-output/  documents BMAD et journal de revue
└── AGENTS.md      règles pour les agents IA de développement
```

**Règles :**
- **branches `dev` → `test` → `prod`** (intégration, staging, production), `test` et `prod` protégées : passage obligatoire par une pull request, une relecture humaine et des tests au vert ;
- **intégration continue (GitHub Actions) filtrée par dossier** : un changement dans `etl/` lance les tests Python, un changement dans `web/` lance les tests TypeScript, et un changement dans `etl/migrations/` lance les deux ;
- **déploiement :** Coolify est relié au dépôt par son application GitHub et déploie `test` (staging) et `prod` (production) ; l'application web est construite depuis `web/`, les tâches depuis `etl/` ;
- **Dependabot** pour npm, pip et les images Docker, avec une revue mensuelle groupée.

## Conséquences

- Le `.gitignore` exclut au minimum :
  - `.env`, `.env.local` ;
  - `sauvegardes/`, `etl/data/` ;
  - `web/node_modules/`, `web/.next/` ;
  - les caches Python.
- **Avant le premier envoi sur GitHub**, il faut vérifier qu'aucun secret n'est présent dans les fichiers, y compris dans les anciens. Le mot de passe de la base actuelle est à **changer** avant la migration, car il a circulé en dehors du fichier `.env`.
- **Aucun secret dans GitHub**, ni dans les fichiers ni dans les secrets d'Actions : les tests utilisent une base PostgreSQL éphémère créée par l'intégration continue. Les secrets de production sont dans Coolify.
- Les agents IA de développement travaillent sur des branches et ouvrent des pull requests. Ils n'ont aucun droit de fusion sur `main` (architecture, AD-10).
- **Si une partie doit un jour être confiée à une autre équipe**, par exemple l'interface, on pourra la séparer en gardant son historique, avec `git filter-repo`.
