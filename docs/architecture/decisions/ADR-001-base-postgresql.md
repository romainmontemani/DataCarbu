# ADR-001 — Base de données : PostgreSQL

**Statut :** acceptée, **imposée par l'entreprise** · **Date :** 15/12/2026

## Contexte

- DataCarbu stocke déjà ses données dans PostgreSQL 18.3 : 1,5 Go, 10,5 millions de prix, 15 031 stations, prévisions et journal des chargements (mesuré le 15/12/2026).
- Trois nouveaux usages arrivent :
  - les comptes utilisateurs (ADR-009) ;
  - la mémoire des conversations de l'agent Mastra (ADR-007) ;
  - les vues SQL qui portent les règles métier (document d'architecture, AD-4).
- Le choix de PostgreSQL est imposé. Il reste à décider **comment** l'organiser et **qui** l'administre.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| **Une base, un schéma par usage** (`public` pour les données carburant, `auth` pour les comptes, `mastra` pour l'agent) | Une seule sauvegarde, une seule restauration ; jointures possibles ; droits par schéma | Une panne de la base arrête tout (c'est déjà le cas avec un seul serveur) |
| Une base par usage, sur le même serveur PostgreSQL | Isolation plus forte | Trois sauvegardes à gérer ; aucune jointure ; aucun gain réel pour un pilote |
| PostgreSQL managé chez l'hébergeur | Sauvegardes et mises à jour gérées | Coût supérieur au VPS lui-même ; une connexion réseau de plus à protéger |

**Qui fait tourner PostgreSQL :**

| Option | Pour | Contre |
|---|---|---|
| **Ressource « base de données » de Coolify** | Sauvegardes planifiées vers un stockage S3 et restauration depuis le tableau de bord, documentées par Coolify ; base non publiée par défaut | Dépend de la plateforme (atténué : c'est un conteneur `postgres` standard, avec des fichiers `pg_dump` standard) |
| Conteneur dans notre propre `docker-compose.yml` | Indépendant de la plateforme | Sauvegardes et restauration à écrire et à surveiller nous-mêmes |

## Décision

- **PostgreSQL 18**, dans **une seule base `datacarbu`**, avec un schéma par usage :
  - `public` : données carburant, existant ;
  - `auth` : comptes Better Auth ;
  - `mastra` : mémoire et traces de l'agent.
- La base est créée comme **ressource Coolify**, **sans exposition publique**.
- **Quatre rôles :**

| Rôle | Utilisé par | Droits |
|---|---|---|
| `datacarbu_chargeur` | tâches Python | écriture sur `public` |
| `datacarbu_lecture` | Next.js (API, pages, outils de l'agent) | SELECT sur les vues et tables de `public` |
| `datacarbu_auth` | Better Auth | écriture sur `auth` |
| `datacarbu_mastra` | Mastra | écriture sur `mastra` |

## Conséquences

- **Ce qui devient plus facile :**
  - une seule sauvegarde contient tout ;
  - les conventions actuelles sont gardées (tables en français, `snake_case`, SQL écrit à la main) ;
  - l'outil d'un agent ne peut **pas** écrire dans les données carburant, puisque le rôle `datacarbu_lecture` l'en empêche au niveau de la base.
- **Ce qui devient plus difficile :**
  - les migrations doivent créer les schémas et les rôles avant le premier déploiement (lot M1) ;
  - Mastra et Better Auth doivent être configurés pour écrire dans leur propre schéma, et non dans `public`. À vérifier pendant le lot qui les introduit.
- **Sauvegardes :**
  - `pg_dump` quotidien planifié dans Coolify, envoyé vers un stockage S3 en France (ADR-003), conservé 30 jours ;
  - Coolify ne propose pas de restauration à un instant précis : on revient au dernier `pg_dump`, ce qui est acceptable pour des données rechargées chaque jour ;
  - la documentation de Coolify rappelle qu'une sauvegarde réussie ne prouve rien tant qu'une restauration n'a pas été testée. Le test de restauration reste une condition du premier déploiement (AD-11).
- **Migration depuis le Mac :** `pg_dump` de la base actuelle (port 5433), puis restauration dans la ressource Coolify. La base actuelle reste en place jusqu'à la vérification.

**Sources :** [Coolify — Backups](https://coolify.io/docs/databases/backups), [Coolify — Restore a Database](https://coolify.io/docs/databases/restore), [Coolify — PostgreSQL](https://coolify.io/docs/databases/postgresql) (consultés le 15/12/2026).
