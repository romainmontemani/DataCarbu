# ADR-011 — Agents Mastra : serveur séparé, outils par l'API, validation humaine

**Statut :** proposée · **Date :** 16/12/2026 · **Remplace en partie :** [ADR-007](ADR-007-agents-mastra.md) (lieu d'exécution et périmètre)

## Contexte

- ADR-007 plaçait un agent unique, en lecture seule, **dans** l'application Next.js.
- La partie 2 du cahier des charges demande davantage :
  - au moins 5 outils, 3 agents dont un **superviseur** qui route les demandes ;
  - 2 workflows : un **rapport client hebdomadaire** avec approbation humaine, et une **surveillance quotidienne de la collecte** ;
  - des garde-fous : aucune écriture ni envoi sans validation, un nombre d'étapes maximum, la trace de chaque appel d'outil et le suivi du coût ;
  - une évaluation sur 20 questions, agent unique contre système multi-agents ;
  - un serveur Mastra joignable **seulement par la plateforme**, et Studio jamais public.
- La partie 3 impose que l'interface ne touche **jamais** la base : tout passe par l'API REST.

## Options étudiées

| Option | Pour | Contre |
|---|---|---|
| Mastra dans Next.js (ADR-007) | Un conteneur de moins | Workflows planifiés et suspendus liés au cycle de vie du site ; un agent lent bloque le site ; pas de serveur MCP séparé |
| **Serveur Mastra séparé, interne** | Isolation (mémoire, plantage, quota) ; workflows planifiés indépendants ; serveur MCP ; build sans Studio | Un service de plus, des appels HTTP |
| Outils en SQL direct (rôle lecture) | Rapide | Règles INV-2 à INV-5 dupliquées en dehors de `web/lib/donnees.ts` |
| **Outils qui appellent l'API `/api/v1`** | Une seule implémentation des règles métier ; l'agent voit exactement ce que voit le client | Une requête HTTP par appel d'outil |

## Décision

1. **Service `agents/`**, construit par `mastra build` **sans `--studio`**. Il est exposé sur le réseau Docker seulement (port 4111, ni domaine ni port publié). Chaque requête présente la clé `AGENTS_CLE` (`SimpleAuth`). Le site l'appelle par `/api/v1/assistant` et `/api/v1/actions`, et transmet l'identifiant interne de l'utilisateur, jamais son e-mail.
2. **Outils** (9) : tous lisent les données carburant **par l'API du site**, avec la clé `PLATEFORME_CLE`. Un seul outil écrit : `preparer_alerte`. Il porte `requireApproval: true` : l'agent se suspend, l'action apparaît dans « Actions à valider », et rien n'est inscrit avant le clic « Valider ».
3. **Agents** :
   - `prospecteur` (stations, prix, simulateur) ;
   - `analyste` (historique, prévisions, état des données) ;
   - `vigie` (alertes) ;
   - `superviseur`, qui n'a que les trois précédents comme sous-agents, avec mémoire PostgreSQL ;
   - `agent_unique`, avec tous les outils, sert de témoin d'évaluation.

   Plafond d'étapes : superviseur 8, spécialistes 5.
4. **Workflows** :
   - `surveillance-collecte`, chaque jour à 8 h 30 : contrôles par le code, puis note d'incident rédigée par l'agent si une anomalie est trouvée ;
   - `rapport-hebdomadaire`, le lundi à 9 h : indicateurs, puis anomalies détectées en parallèle par région (`foreach`), commentaire de l'agent, **suspension pour approbation**, reprise, puis envoi.
5. **Garde-fous** :
   - `mastra.journal_outil` trace chaque appel : entrée, sortie, durée, erreur ;
   - `mastra.journal_generation` trace les jetons et le coût en dollars de chaque réponse, sous-agents compris ;
   - un quota de questions par jour (`QUESTIONS_PAR_JOUR`) s'applique ;
   - les nombres de la réponse sont vérifiés contre les sorties d'outils (INV-6, ADR-007), et l'écran signale un chiffre introuvable.
6. **Base** : le rôle `datacarbu_mastra` n'écrit que dans le schéma `mastra` (migration 003) ; le web reste en lecture seule sur `public`.
7. **MCP** : serveur `plein-carbu` (`/api/mcp/plein-carbu/mcp`), qui expose les 8 outils de lecture, derrière la même clé.

## Conséquences

- Un 4ᵉ service dans `docker-compose.yml`, et 3 secrets de plus dans Coolify : `GROQ_API_KEY`, `AGENTS_CLE`, `PLATEFORME_CLE`.
- Dépendances ajoutées, versions figées :
  - `@mastra/core` 1.89.0, `@mastra/pg` 1.40.1, `@mastra/memory` 1.44.0, `@mastra/mcp` 2.13.0 ;
  - `@ai-sdk/groq` 4.0.96, `zod` 4.6.7.
- Le site fonctionne sans le service agents : l'assistant répond alors 503 et les autres écrans ne changent pas.
- Le modèle (Groq, offre gratuite, ADR-008) limite le débit à environ 8 000 jetons par minute. Une question coûte de 6 000 à 12 000 jetons avec le superviseur, d'où une réponse en 30 à 50 s sous charge. Passer à l'offre payante ne change que la clé.
- L'évaluation se relance avec `cd agents && npm run evaluer`. Les résultats vont dans [agents/eval/RESULTATS.md](../../../agents/eval/RESULTATS.md).
