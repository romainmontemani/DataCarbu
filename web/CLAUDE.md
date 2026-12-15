# web/ — Next.js (lecture seule)

Complète le [CLAUDE.md racine](../CLAUDE.md), qui prime.

## Organisation

| Dossier | Rôle |
|---|---|
| `app/page.tsx`, `app/layout.tsx`, `app/globals.css` | Page unique ; jetons de la charte dans `globals.css` |
| `app/api/v1/*/route.ts` | API en lecture seule : `prix`, `stations`, `departements`, `etat`, `python/*` (passerelle) |
| `components/` | Composants client : `Tableau`, `PrixPanneau`, `Carte` (Leaflet, sans SSR), `GraphiquesPython`, `EtatPipeline` |
| `lib/prix.ts` | Règles pures (validation, quintiles, format) — **testées** |
| `lib/donnees.ts`, `lib/db.ts` | Requêtes SQL et cache mémoire ; `import "server-only"` |
| `lib/python.ts` | Liste blanche de la passerelle vers Flask |
| `tests/` | Vitest |

## Règles

- **Toute requête SQL vit dans `lib/donnees.ts`**, paramétrée. → Un seul endroit à relire pour la sécurité et les performances.
- **Jamais d'accès base depuis un composant client** ; les composants passent par `/api/v1`. → La base n'est jamais exposée au navigateur.
- **Une règle métier = une fonction pure dans `lib/` + son test**. → Testable sans base ni navigateur, en millisecondes.
- **Routes : `export const dynamic = "force-dynamic"`**, validation des paramètres en tête, `try/catch` → `503 {"erreur"}`.
  → Comportement identique sur toutes les routes ; pas de page figée au build.
- **Ajouter une route Python** = l'ajouter à `ROUTES_PYTHON` **et** à un test. → La passerelle ne relaie que ce qui est voulu.
- **Couleurs** : uniquement les variables CSS de la charte ; graphiques : encre `#141414`, orange `#B8410A`, gris `#5A534B`.
- **Accessibilité** : `aria-label` sur les graphiques et la carte, textes alternatifs, état jamais porté par la couleur seule (INV-8).
- **Next.js 16** : `params` des routes dynamiques est une `Promise` (`await ctx.params`).

## Vérifier avant la PR

```bash
npm test && npm run typecheck && npm run build
```
Puis capture d'écran de la page modifiée, jointe à la PR.
