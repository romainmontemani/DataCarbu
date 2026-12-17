# Plein Carbu — briefing permanent pour Claude Code

Lu au début de chaque session. Court par choix (< 200 lignes) : un fichier long est moins bien suivi.
Chaque règle porte son **pourquoi** ; une règle sans raison se discute en pull request, pas dans le code.
Détails propres à chaque partie : [web/CLAUDE.md](web/CLAUDE.md) et [etl/CLAUDE.md](etl/CLAUDE.md).

## Contexte

Plein Carbu (projet DataCarbu) aide un **gestionnaire de flotte** à choisir où et quand faire le plein,
à partir des prix officiels des carburants (≈ 9 400 stations en France). MVP : une page web (prix, carte, tendances,
prévision à 7 jours), **public et sans compte** (ADR-012 ; connexion pour les écrans de l'équipe), en ligne en HTTPS sur un nom DuckDNS provisoire
(ADR-013 ; cible : `plein-carbu.fr`). Démonstration aux clients pilotes : jalon J4.

| Document | Lien |
|---|---|
| PRD (besoin, invariants INV-1 à INV-9) | [_bmad-output/2-version-revue/prd-datacarbu.md](_bmad-output/2-version-revue/prd-datacarbu.md) |
| Architecture (décisions AD-1 à AD-14, lots M1 à M6) | [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md), [schéma actuel](docs/architecture/architecture_actuelle.png) |
| Fiches de décision (ADR-001 à 013) | [docs/architecture/decisions/](docs/architecture/decisions/README.md) |
| Charte graphique et maquettes | [docs/charte/CHARTE.md](docs/charte/CHARTE.md), [docs/maquettes/](docs/maquettes/README.md) |
| Feuille de route (epics, stories, jalons, risques) | [docs/feuille-de-route/FEUILLE_DE_ROUTE.md](docs/feuille-de-route/FEUILLE_DE_ROUTE.md) |
| Mise en production pas à pas | [docs/runbook/RUNBOOK_MISE_EN_PLACE.md](docs/runbook/RUNBOOK_MISE_EN_PLACE.md) |

Le PRD date d'avant le passage au MVP : l'e-mail du matin (E03) en est sorti (AD-1). En cas de conflit, l'architecture fait foi.

## Stack

- **Données (Python 3.14)** : chargeur idempotent, pipeline planifié (flux officiel toutes les 10 min, fichier annuel à 7 h,
  prévisions le lundi), pandas, scikit-learn, psycopg 3. Service Flask des graphiques (transitoire, voir AD-3).
- **Base** : PostgreSQL 18 — le **contrat** entre Python et le web.
- **Web (Node 24)** : Next.js 16 (App Router) + React 19, TypeScript strict, `pg` sans ORM, Leaflet, Recharts, Better Auth. Tests : Vitest.
- **Agents (Node 24)** : Mastra (superviseur + 3 spécialistes, 2 workflows, serveur MCP), modèle Groq gpt-oss-120b (ADR-011).
- **Production** : VPS OVHcloud (Debian 13) + Coolify, `docker-compose.yml` (web, python, pipeline, agents) ; GitHub (un seul dépôt, ADR-010).

```text
etl/            Python : seul à écrire dans la base (chargeur, automatisation/, migrations/, app_flotte/)
web/            Next.js : lecture seule (app/ pages et /api/v1, components/, lib/, tests/)
agents/         Mastra : outils, agents, workflows, évaluation (eval/) — lit par /api/v1, écrit dans le schéma mastra
deploiement/    scripts serveur, DNS, GitHub, migration de la base
docs/           architecture, charte, maquettes, feuille de route, runbook
_bmad-output/   brief, PRD, journal de revue
```

## Commandes

| Besoin | Commande |
|---|---|
| Installer | `python3 -m venv .venv && .venv/bin/pip install -r etl/requirements.txt` ; `cd web && npm ci` |
| Configurer | copier `etl/.env.example` → `etl/.env` et `web/.env.example` → `web/.env.local` |
| Lancer tout | `bash lancer_app.sh` → http://localhost:3000 |
| Développer le site | `cd web && npm run dev` |
| Tester le web | `cd web && npm test && npm run typecheck` |
| Agents | `cd agents && npm test && npm run typecheck` ; `npm run dev` (Studio en local seulement) ; `npm run evaluer` |
| Créer un compte de l'équipe | `cd web && npx tsx --env-file=.env.local scripts/creer_compte.ts e-mail "Nom"` |
| Tester Python | `cd etl && ../.venv/bin/pip install -r requirements-dev.txt && ../.venv/bin/python -m pytest` (suite à compléter : US-03) |
| Charger le flux maintenant | `cd etl && ../.venv/bin/python automatisation/mise_a_jour.py temps_reel` |
| Secrets | `gitleaks git . --no-banner` avant chaque push |
| Déployer | **jamais à la main** : une PR fusionnée dans `dev` part en production (Coolify « Auto Deploy » construit `docker-compose.yml` ; le service `initialisation` met la base en ordre). Circuit cible `dev` → `test` (staging) → `prod` : ADR-013 |

## Conventions

- **Langue** : code métier, base, routes et JSON en **français**, `snake_case` côté base et API, `camelCase` en TypeScript.
  → Le domaine (station, prix, carburant) est français ; traduire crée deux vocabulaires pour une seule chose.
- **Accès base** : SQL écrit à la main et **paramétré** (`$1`, `%s`), jamais de concaténation.
  → Injection SQL impossible ; même pratique en Python et en Node.
- **Validation** : tout paramètre d'API est validé (`lib/prix.ts`) avant d'aller en base ; erreur = code HTTP + `{"erreur": "..."}`.
  → Un format d'erreur unique simplifie l'interface et les tests.
- **Dates** : base en heure de Paris sans fuseau ; API en ISO 8601 ; affichage `15/12/2026`. Prix : `1,968 €`.
  → C'est le format de la source officielle ; le convertir partout serait une source d'erreurs.
- **Branches** : trois branches longues `dev` (intégration, par défaut) → `test` (staging) → `prod` (production) ;
  le travail se fait sur `type/US-xx-description-courte` (ex. `feat/US-07-vue-prix-valide`), partie de `dev`.
  Aujourd'hui la production suit `dev` ; `test` et `prod` servent dès que staging et `plein-carbu.fr` existent (ADR-013).
  → Chaque branche de travail se rattache à une story ; chaque environnement a sa branche, la promotion est une PR.
- **Commits** : Conventional Commits en français : `feat(web): exclure les stations fermées (US-07)`.
  Types : `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `ci`. Portée : `web`, `etl`, `base`, `deploiement`, `docs`.
  → Historique lisible, lien direct avec la story, et notes de version générables.
- **Pull requests** : une story = une PR, petite (< 400 lignes hors fichiers générés), modèle `.github/pull_request_template.md`.
  → Une petite PR se relit vraiment ; une grosse se valide sans être lue.

## Règles à ne jamais enfreindre

1. **Aucun secret dans le dépôt** : ni mot de passe, ni clé d'API, ni adresse de serveur, ni `.env`. Les valeurs vont dans
   `etl/.env`, `web/.env.local` (ignorés) ou dans Coolify ; les exemples gardent des valeurs fictives.
   → Un secret poussé est public pour toujours (forks, caches) ; gitleaks bloque la PR, mais la règle passe avant l'outil.
   Si un secret fuit : le révoquer d'abord, nettoyer l'historique ensuite.
2. **Aucune modification directe de la production** : pas de SSH pour éditer, pas de requête manuelle en base de prod,
   pas de push sur `dev`, `test` ou `prod`. Tout passe par PR vers `dev`, avec les contrôles `web`, `agents`, `python`
   et `gitleaks` au vert (obligatoires) ; plus tard `dev` → `test` (staging) → `prod` (ADR-013).
   → Un changement non tracé ne peut ni être relu ni être annulé ; les contrôles attrapent ce que la relecture rate.
3. **Aucune écriture en base hors des voies prévues** : le **schéma** ne change que par un script versionné dans
   `etl/migrations/` (précédé d'un `pg_dump`, INV-7) ; les **données** ne sont écrites que par le chargeur et le calcul
   des prévisions. Le web est en lecture seule (rôle `datacarbu_lecture`) ; seules exceptions, chacune limitée à son schéma :
   les comptes (Better Auth, schéma `auth`) et les agents (Mastra, schéma `mastra`, actions validées par un humain).
   → Une seule voie d'écriture = un état reproductible (INV-1) et une base reconstructible depuis les scripts.
4. **Respect strict de la charte et des maquettes validées** : couleurs, police, formes de [CHARTE.md](docs/charte/CHARTE.md) ;
   pas de composant « générique » (Tailwind par défaut, ombres, dégradés, rouge/vert, thème sombre) ;
   pas de nouvel écran sans maquette dans `docs/maquettes/`.
   → Le gestionnaire doit lire la page en 5 secondes au dépôt ; l'identité et l'accessibilité (INV-8) en dépendent.
5. **Tests obligatoires** pour toute nouvelle fonctionnalité ou correction : au moins un test qui échoue sans le changement.
   Règles métier (INV-2 à INV-5) testées sur un jeu de données figé.
   → Sans test, un agent « corrige » une règle sans le savoir ; le test rend la règle exécutable.
6. **Invariants du PRD intouchables** sans décision écrite : prix ≤ 14 jours, entre 0,30 et 4,00 €, station fermée exclue,
   « stable » si la variation prévue < erreur du modèle, date des données toujours visible.
   → Ce sont eux qui rendent la consigne fiable (objectif O1).
7. **Pas de nouvelle dépendance ni de nouveau service** sans le justifier dans la PR (et une fiche ADR si c'est structurant).
   → Chaque dépendance est du code à surveiller ; le MVP tient sur un seul VPS.

## Comment travailler (agents)

- Lire la story (issue GitHub) et ses critères d'acceptation **avant** de coder ; ne pas élargir le périmètre.
- Vérifier le code existant avant d'en écrire : la plupart des briques existent déjà (`web/lib/`, `etl/synthese_lib.py`).
- Ne jamais afficher un secret : masquer les chaînes de connexion (`sed -E 's#(://[^:@/]*:)[^@]*@#\1[MASQUÉ]@#'`).
- Ne pas commiter ni pousser sans demande explicite ; ne rien créer sur GitHub, OVH ou Coolify sans accord.
- En cas de doute sur une règle métier : demander, ne pas deviner.

## Définition de « terminé » (Definition of Done)

Une story passe dans la colonne **Terminé** seulement si :

- [ ] tous ses critères d'acceptation sont vérifiés (et la vérification est décrite dans la PR) ;
- [ ] les tests existent, passent en local et dans la CI (`npm test`, `typecheck`, `pytest`, gitleaks) ;
- [ ] la PR est relue (par **un autre membre** dès que l'équipe en compte deux), puis fusionnée sur `dev` ;
- [ ] le déploiement a réussi et la fonctionnalité a été vérifiée à la main sur le site en ligne
  (sur **staging** dès qu'il existe, ADR-013) ;
- [ ] la charte est respectée (capture d'écran dans la PR pour tout changement visible) ;
- [ ] la documentation touchée est à jour (README, CLAUDE.md, architecture si une décision change) ;
- [ ] aucune dette cachée : tout reste-à-faire est une nouvelle issue liée.

→ « Terminé » veut dire « utilisable par le pilote en ligne », pas « le code compile ».

## Mettre à jour ce fichier

Versionné, modifié par PR comme le code. À relire à chaque fin de sprint : une règle que l'agent n'applique pas
est soit mal écrite, soit inutile. Garder sous 200 lignes ; déplacer le détail dans `web/CLAUDE.md` ou `etl/CLAUDE.md`.
