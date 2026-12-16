# ADR-007 — Agents et workflows d'IA : Mastra, intégré à l'application Next.js

**Statut :** acceptée, **Mastra imposé par l'entreprise** ; lieu d'exécution et périmètre **remplacés par [ADR-011](ADR-011-serveur-agents.md)** (16/12/2026) · **Date :** 15/12/2026

## Contexte

- L'entreprise impose **Mastra** (framework open source en TypeScript) pour les agents et les workflows d'IA.
- Version relevée sur npm le 15/12/2026 : `@mastra/core` 1.89.0. La version 1.0 est sortie en janvier 2026, et le projet évolue très vite.
- Le MVP v2 n'avait **pas** d'assistant IA en production. Le choix imposé de Mastra montre que l'entreprise en veut un. Il faut décider :
  - où il vit ;
  - ce qu'il a le droit de faire ;
  - quand il arrive ;
  - comment l'empêcher d'inventer un chiffre.
- Le premier usage utile pour le gestionnaire, tiré du brief : **poser une question en français** et obtenir une réponse fondée sur les données. Par exemple : « où faire le plein de gazole près de Lyon demain matin ? », ou « pourquoi me conseilles-tu d'attendre ? ».

## Options étudiées

**Où faire tourner Mastra :**

| Option | Pour | Contre |
|---|---|---|
| **Dans l'application Next.js** | Intégration documentée par Mastra ; les outils appellent directement les fonctions de `web/lib/donnees/` ; un seul conteneur | L'agent partage la mémoire et le processeur de l'application web |
| Serveur Mastra séparé | Isolation ; mise à l'échelle séparée | Un service et un déploiement de plus ; appels HTTP entre l'agent et les données |

**Ce que fait Mastra :**

| Option | Pour | Contre |
|---|---|---|
| **Agent conversationnel avec outils en lecture seule, encadré par un workflow** | Répond au besoin ; chiffres calculés par le code ; repli sans IA possible | Une étape de vérification à écrire |
| Agent qui écrit du SQL | Flexible | Refusé : risque d'injection, règles INV-2 à INV-5 contournées (journal, A-5) |
| Remplacer les tâches Python par des workflows Mastra | Un seul langage pour l'orchestration | Réécrire en TypeScript un chargement qui fonctionne, et XGBoost reste en Python. Ce ne sont pas des « workflows d'IA » : rien à y gagner |

## Décision

**Mastra tourne dans l'application Next.js** (`web/mastra/`). Il fournit :
- **un agent, `conseiller`** ;
- **un workflow, `repondre`**, qui l'encadre.

**1. Outils de l'agent**, tous en **lecture seule**, définis avec `createTool` et un schéma `zod` :
- `stations_moins_cheres` ;
- `previsions` ;
- `historique` ;
- `etat_des_donnees`.

Chacun appelle les fonctions de `web/lib/donnees/` (ADR-005) avec le rôle `datacarbu_lecture` (ADR-001). L'agent n'a **aucun** accès SQL.

**2. Étapes du workflow `repondre` :**
1. Valider la question (longueur, langue).
2. Laisser l'agent appeler ses outils.
3. **Vérifier les nombres** : chaque suite de chiffres de la réponse doit figurer, telle quelle, dans les valeurs renvoyées par les outils.
4. IF la vérification échoue, l'appel échoue, dépasse 30 s, ou si le plafond journalier est atteint, THEN renvoyer une réponse **sans IA**, construite par le code à partir des mêmes outils.

**3. Mémoire des conversations :**
- stockée dans PostgreSQL, schéma `mastra`, avec `PostgresStore` de `@mastra/pg` 1.40.1 ;
- rattachée à l'utilisateur connecté (ADR-009) ;
- conservée 90 jours.

**4. Calendrier :** l'agent arrive en **lot M6**, après le cœur du MVP (lots M1 à M5). **La page fonctionne entièrement sans lui.**

## Conséquences

- L'architecture v2 change : AD-1 (« ni assistant IA ») devient « assistant en lot M6, désactivable ». Le schéma montre un flux sortant de la production vers l'API du modèle de langage (ADR-008).
- **Règles reprises de la version 1** (archivées) :
  - le code calcule, le modèle rédige ;
  - aucune donnée personnelle n'est envoyée au modèle : ni nom, ni adresse e-mail. L'identifiant utilisateur sert seulement à la mémoire locale ;
  - 25 questions par jour au maximum, pour rester sous le quota gratuit de Groq (ADR-008) ;
  - chaque appel est journalisé (jetons, durée, coût estimé).
- **Interrupteur :** une variable `ASSISTANT_ACTIF=false` retire l'agent de l'interface sans redéploiement de code.
- **Gate avant mise en service :** 20 questions réelles du pilote ; 100 % des nombres doivent être exacts, et la réponse sans IA doit apparaître quand on coupe l'accès à l'API.
- **Risque :** Mastra change vite (une version mineure presque chaque semaine). Il faut épingler la version exacte, la monter une fois par mois et relancer le gate à chaque montée.

**Sources (consultées le 15/12/2026) :**
- [Mastra — site officiel](https://mastra.ai/)
- [Mastra — agents](https://mastra.ai/docs/agents/overview)
- [Mastra — intégration Next.js](https://mastra.ai/en/docs/frameworks/web-frameworks/next-js)
- [Mastra — modèles Groq](https://mastra.ai/models/providers/groq)
- [Mastra — notes de version de `@mastra/core`](https://github.com/mastra-ai/mastra/releases/tag/@mastra/core@1.82.0)
- [cadenya.com — Mastra et sa version 1.0](https://cadenya.com/other-content/mastra-for-ai-agents)
- Versions relevées sur npm le 15/12/2026 : `@mastra/core` 1.89.0, `@mastra/pg` 1.40.1, `@mastra/memory` 1.44.0
