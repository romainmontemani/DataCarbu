# web/ — Next.js (lecture seule)

Complète le [CLAUDE.md racine](../CLAUDE.md), qui prime.

## Organisation

| Dossier | Rôle |
|---|---|
| `app/page.tsx`, `app/layout.tsx`, `app/globals.css` | Vue nationale ; gabarit commun ; jetons de la charte dans `globals.css` |
| `app/autour/`, `app/simulateur/`, `app/assistant/` | Écrans publics : stations autour d'une adresse, simulateur d'économies, assistant |
| `app/agents/`, `app/actions/`, `app/connexion/` | Écrans de l'équipe (session Better Auth) : agents, actions à valider ; page de connexion |
| `app/api/v1/*/route.ts` | API publique en lecture : `prix`, `stations` (`proches`, `moins-chere`, `[id]`), `departements`, `etat`, `indicateurs`, `previsions`, `simulateur`, `geocoder`, `assistant`, `python/*` (passerelle) ; API de l'équipe : `agents`, `actions` |
| `app/api/auth/` | Better Auth (connexion de l'équipe) |
| `components/` | Composants client : `EnTete`, `Tableau`, `PrixPanneau`, `Carte` et `CarteProches` (Leaflet, sans SSR), `GraphiquesPython`, `EtatPipeline`, `RechercheAdresse`, `ChatBot` et `Discussion` (assistant) |
| `lib/prix.ts`, `lib/geo.ts`, `lib/affichage.ts`, `lib/limites.ts`, `lib/discussion.ts` | Règles pures (validation, quintiles, distances, format, limites par adresse IP, discussion) — **testées** |
| `lib/donnees.ts`, `lib/db.ts` | Requêtes SQL et cache mémoire ; `import "server-only"` |
| `lib/acces.ts`, `lib/auth.ts`, `lib/visiteur.ts` | Chemins réservés à l'équipe, Better Auth, identifiant anonyme des visiteurs (ADR-012) |
| `lib/agents.ts`, `lib/adresse.ts`, `lib/python.ts` | Appels au service agents, géocodage, liste blanche de la passerelle vers Flask |
| `proxy.ts` | Contrôle d'accès et limites de requêtes, avant chaque page et chaque appel d'API |
| `scripts/` | `creer_compte.ts` (compte de l'équipe), `sql_auth.ts` |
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
