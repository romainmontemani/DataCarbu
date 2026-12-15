# ADR-005 — Langage et framework de l'API : TypeScript avec les route handlers de Next.js

**Statut :** proposée · **Date :** 15/12/2026

## Contexte

- L'API de la plateforme (`/api/v1`, en lecture seule) sert l'interface, puis les outils de l'agent IA.
- Aujourd'hui, elle est en Python (Flask, 6 routes, environnement Python du projet).
- Trois éléments pèsent sur le choix :
  - **Mastra est imposé**, et c'est un framework **TypeScript** (ADR-007). L'agent devra appeler les mêmes fonctions de lecture que l'API ;
  - l'équipe a proposé Node, React, Next.js et Express ;
  - le chargement des données et le modèle de prédiction (pandas, scikit-learn, XGBoost) sont en Python, et XGBoost n'a pas d'équivalent sérieux en Node.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| FastAPI (Python) | Même langage que les données ; typage avec Pydantic ; rapide | **Deux langages côté serveur** : les outils de l'agent Mastra (TypeScript) devraient appeler l'API Python par HTTP, avec un service de plus à déployer |
| Django (Python) | Complet : administration, comptes | Trop lourd pour 4 routes en lecture seule ; même problème de langage avec Mastra |
| Garder Flask | Rien à réécrire | Même problème avec Mastra ; l'équipe préfère JavaScript |
| Express (Node, 5.3.0) | API indépendante de l'interface ; connu de l'équipe | Un deuxième serveur Node à côté de Next.js, sans fonction en plus |
| **Route handlers de Next.js (TypeScript)** | Un seul projet et un seul conteneur pour l'interface, l'API et l'agent ; les outils de l'agent appellent **directement** les fonctions de l'API, sans HTTP | L'API dépend du framework de l'interface |

## Décision

**TypeScript, avec les route handlers de Next.js** pour `/api/v1`. Le code d'accès aux données est placé dans `web/lib/donnees/` et utilisé à la fois par :
- les routes de l'API ;
- les pages rendues côté serveur ;
- les outils de l'agent Mastra.

**Python reste le langage des données** : chargement, vues matérialisées, prévisions. Les deux langages ne communiquent que par la base (architecture, AD-3) : Python écrit, TypeScript lit.

**Express n'est pas retenu.** Il n'apporterait qu'un serveur de plus. La question OQ-9 du document d'architecture est donc tranchée dans ce sens, sauf avis contraire de l'équipe.

## Conséquences

- **Bibliothèques :**
  - `pg` 8.23.1 pour PostgreSQL, avec des requêtes SQL paramétrées, sans ORM (même choix que la partie Python) ;
  - `zod` 4.6.7 pour valider chaque paramètre. C'est aussi le format attendu par les outils de Mastra.
- **TypeScript en mode strict.** Les types des lignes lues dans la base sont écrits à la main dans `web/lib/donnees/types.ts` et mis à jour en même temps que les migrations SQL.
- Une règle métier n'est jamais réécrite en TypeScript si elle existe déjà en SQL (vues de AD-4).
- **Deux chaînes d'outils à maintenir :** pip et pytest pour `etl/`, npm et un lanceur de tests pour `web/`. C'est le prix du choix, mais il est limité puisque chaque partie a un rôle net.
- **Si un jour l'API doit servir d'autres clients à fort trafic**, on pourra la sortir de Next.js. Les fonctions de `web/lib/donnees/` se déplacent telles quelles.

**Versions relevées sur npm le 15/12/2026 :** Next.js 16.5.1, React 19.3.1, pg 8.23.1, zod 4.6.7, Express 5.3.0.
