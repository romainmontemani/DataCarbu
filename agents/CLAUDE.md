# agents/ — Mastra (assistant, workflows, évaluation)

Complète le [CLAUDE.md racine](../CLAUDE.md), qui prime. Décision : [ADR-011](../docs/architecture/decisions/ADR-011-serveur-agents.md). Détail : [documentation technique](../docs/technique/DOCUMENTATION_TECHNIQUE.md).

| Fichier ou dossier | Rôle |
|---|---|
| `src/mastra/tools/` | Outils `createTool` (schémas zod d'entrée et de sortie, trace dans `mastra.journal_outil`) |
| `src/mastra/agents/` | Superviseur, prospecteur, analyste, vigie, agent unique ; `AGENTS` = clés égales aux identifiants |
| `src/mastra/workflows/` | `surveillance-collecte` (8 h 30), `rapport-hebdomadaire` (lundi 9 h, suspendu jusqu'à validation) |
| `src/mastra/routes.ts` | Routes internes `/plateforme/*` appelées par le site |
| `src/mastra/regles.ts` | Règles pures et testées : coût, vérification des nombres, anomalies |
| `eval/` | 20 questions, réponses calculées par l'API ; `npm run evaluer [agent_unique\|superviseur]` |

## Règles

- **Données carburant lues uniquement par l'API du site** (`lirePlateforme`), jamais en SQL.
  → Les règles INV-2 à INV-5 n'existent qu'une fois, dans `web/lib/donnees.ts`.
- **Écriture uniquement dans le schéma `mastra`** (rôle `datacarbu_mastra`), et seulement après validation humaine pour tout ce qui sort : `requireApproval` ou `suspend()`.
  → Le gestionnaire reste maître de ce qui est créé ou envoyé.
- **Tous les paramètres d'outil sont obligatoires** (pas d'`.optional()` ni de `.default()`).
  → Le mode strict de Groq les exige ; sinon l'appel d'outil échoue.
- **Aucun nombre inventé** : toute nouvelle sortie chiffrée passe par `verifierNombres`.
- **Studio jamais en production** : `mastra build` sans `--studio` ; le service n'a ni domaine ni port publié.
- Clés `GROQ_API_KEY`, `AGENTS_CLE`, `PLATEFORME_CLE` : dans `agents/.env` (ignoré) ou dans Coolify, jamais ailleurs.

## Vérifier avant la PR

```bash
npm test && npm run typecheck
npm run evaluer      # coûte des jetons Groq ; résultats dans eval/RESULTATS.md
```
