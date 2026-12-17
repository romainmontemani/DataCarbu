# Plein Carbu — documentation technique de la plateforme et des agents

Cette page complète le [document d'architecture](../architecture/ARCHITECTURE.md) et les fiches [ADR-009](../architecture/decisions/ADR-009-authentification.md) (authentification), [ADR-012](../architecture/decisions/ADR-012-site-public.md) (site public) et [ADR-011](../architecture/decisions/ADR-011-serveur-agents.md) (agents). Le déploiement est décrit dans le [runbook, § 6](../runbook/RUNBOOK_MISE_EN_PLACE.md).

## 1. Vue d'ensemble

```text
Navigateur ──HTTPS──▶ web (Next.js, :3000, seul service avec un domaine)
                        │  pages + API REST /api/v1 (publiques ; écrans de l'équipe sous session)
                        ├──▶ python (Flask, :5000)            graphiques historiques
                        ├──▶ agents (Mastra, :4111)           clé AGENTS_CLE
                        │       └──▶ web /api/v1               clé PLATEFORME_CLE (outils)
                        └──▶ PostgreSQL 18                     rôle datacarbu_lecture (public), datacarbu_auth (auth)
pipeline (Python) ──▶ PostgreSQL                               rôle datacarbu_chargeur (seul à écrire public)
agents ──▶ PostgreSQL                                          rôle datacarbu_mastra (schéma mastra seulement)
```

- **L'interface ne touche jamais la base** : les écrans n'appellent que `/api/v1`.
- **Les agents lisent les données carburant par la même API.** Les règles métier (INV-2 à INV-5) n'existent qu'à un seul endroit : `web/lib/donnees.ts`.

## 2. Contrôle d'accès

**Le site est public (ADR-012).** Sans compte : vue nationale, autour d'une adresse, simulateur, assistant et API de lecture.
La connexion ne protège que les écrans de l'équipe : **Agents** et **Actions à valider**, et leurs API (liste dans `web/lib/acces.ts`).

- **Better Auth 1.7.30**, e-mail et mot de passe, sans inscription libre (`disableSignUp`).
  - Mot de passe de 12 caractères au minimum.
  - Session de 7 jours.
  - 20 essais par minute au plus.
  - Les comptes sont créés par `web/scripts/creer_compte.ts`.
- **`web/proxy.ts`** filtre chaque requête :
  - chemin public : laissé passer sans contrôle ;
  - écran de l'équipe sans session : 307 vers `/connexion?suite=…` ;
  - API de l'équipe (`/api/v1/agents*`, `/api/v1/actions*`) sans session : **401** `{"erreur":"connexion requise"}` ;
  - exception : l'en-tête `Authorization: Bearer PLATEFORME_CLE` (comparaison à temps constant), réservé au service agents.
- Assistant : un visiteur sans compte reçoit un identifiant anonyme aléatoire (cookie `pc_visiteur`, `HttpOnly`, 30 jours). Sa mémoire de discussion reste séparée des autres.
- Le site ne transmet aux agents que cet identifiant (ou l'identifiant interne du compte), jamais un e-mail.

## 3. API REST (`/api/v1`, JSON, erreurs `{"erreur": "..."}`)

| Méthode et route | Paramètres | Réponse |
|---|---|---|
| `GET /prix` | `carburant`, `dep` | Résumé des prix (existant) |
| `GET /stations` | `carburant` | Points de la carte nationale (existant) |
| `GET /geocoder` | `adresse` (3 à 200 caractères) | 5 lieux au plus (Base Adresse Nationale) |
| `GET /stations/proches` | `lat`, `lon`, `rayon` (≤ 50 km), `moment` (ISO, facultatif) | Stations du rayon : prix de chaque carburant, date, rupture, ouverture |
| `GET /stations/moins-chere` | idem + `carburant` | Meilleure station ouverte et sans rupture, 4 suivantes, moyenne du rayon, nombre d'exclues par motif |
| `GET /stations/{id}` | — | Prix, horaires, ouverture actuelle (404 si inconnue) |
| `GET /previsions` | `carburant`, `zone` (`FR` ou département) | 7 jours, tendance « stable / hausse / baisse » (INV-5) |
| `GET /simulateur` | position, `carburant`, `vehicules`, `km`, `conso` | Économie par mois et par an |
| `GET /indicateurs` | — | Par région et carburant : prix moyen, écart national, part de prix anciens et de ruptures |
| `POST /assistant` | `{message, fil?}` | Réponse du superviseur (mesures, vérification des nombres, statut) |
| `GET /actions` | `statut` = `en_attente` ou `toutes` | Actions proposées par les agents |
| `POST /actions/{id}` | `{decision: "valider"}` ou `{decision: "refuser"}` | Exécute ou abandonne l'action ; 409 si déjà décidée |
| `GET /agents` | — | Agents (outils, sous-agents, étapes max), workflows, 30 derniers appels d'outils, coût sur 30 jours, notes d'incident, rapports |
| `POST /agents/workflows/{id}` | `surveillance_collecte` ou `rapport_hebdomadaire` | Lance le workflow ; le rapport s'arrête sur « Actions à valider » |

Codes de réponse :
- 400 : paramètre invalide ;
- 401 : pas de session (écrans et API de l'équipe seulement) ;
- 404 : objet inconnu ;
- 429 : quota de questions atteint ;
- 503 : source indisponible.

## 4. Agents (`agents/`)

**Outils** (`src/mastra/tools/index.ts`) : chacun a un schéma d'entrée et un schéma de sortie `zod`, et chaque appel est tracé.

| Outil | Rôle | Écrit ? |
|---|---|---|
| `geocoder_adresse` | Adresse vers coordonnées | Non |
| `stations_proches` | Stations du rayon, tous carburants | Non |
| `station_moins_chere` | Meilleure station selon ruptures et horaires, à un moment donné | Non |
| `prix_temps_reel` | Derniers prix d'une station | Non |
| `simuler_economies` | Économie d'une flotte | Non |
| `lire_previsions` | Prévision à 7 jours d'une zone | Non |
| `historique_prix` | Historique national et départemental (90 ou 365 jours) | Non |
| `etat_des_donnees` | Fraîcheur du flux et du fichier annuel | Non |
| `preparer_alerte` | Alerte de seuil de prix | **Oui, après validation humaine** (`requireApproval`) |

**Agents** (`src/mastra/agents/index.ts`) : tous partagent les mêmes règles. Ils n'inventent aucun chiffre, écrivent les prix au format 1,968 €, donnent la date des données et ne demandent aucune donnée personnelle.

| Agent | Outils | Étapes max | Mémoire |
|---|---|---|---|
| `superviseur` | Sous-agents seulement : `prospecteur`, `analyste`, `vigie` | 8 | PostgreSQL (20 derniers messages du fil) |
| `prospecteur` | Géocodage, stations proches, moins chère, prix d'une station, simulateur | 5 | — |
| `analyste` | Historique, prévisions, état des données | 5 | — |
| `vigie` | `preparer_alerte`, prévisions | 5 | — |
| `agent_unique` | Les 9 outils (témoin de l'évaluation) | 8 | PostgreSQL |

**Workflows** (`src/mastra/workflows/`) :

- **`surveillance-collecte`**, tous les jours à 8 h 30, heure de Paris :
  1. Le code contrôle le flux temps réel (arrêté, en retard ou en erreur), le nombre de passages, l'âge des prix et le fichier annuel.
  2. Si une anomalie est trouvée, l'`analyste` rédige une note d'incident, enregistrée dans `mastra.note_incident`.
- **`rapport-hebdomadaire`**, le lundi à 9 h :
  1. Les indicateurs sont extraits par l'API.
  2. Les anomalies sont détectées **en parallèle par région** (`foreach`, 13 régions) : écart de prix d'au moins 5 cts, au moins 30 % de prix anciens, au moins 10 % de ruptures.
  3. L'`analyste` rédige un commentaire, dont les nombres sont vérifiés.
  4. Le workflow se **suspend** et crée une ligne « Actions à valider ».
  5. Il reprend sur la décision humaine et enregistre le rapport, envoyé ou refusé, dans `mastra.rapport`.

**Garde-fous :**

| Exigence | Mise en œuvre |
|---|---|
| Pas d'écriture ni d'envoi sans validation | `requireApproval` sur `preparer_alerte` ; `suspend()` dans le rapport ; décision par `POST /actions/{id}` (mise à jour atomique, 409 en cas de double clic) |
| Nombre d'étapes maximum | `maxSteps` par agent (tableau ci-dessus) |
| Trace de chaque appel d'outil | `mastra.journal_outil` : entrée, sortie tronquée à 16 ko, durée, succès ou erreur, identifiant de la demande |
| Suivi du coût | `mastra.journal_generation` : jetons d'entrée et de sortie, sous-agents compris, coût en dollars au tarif Groq |
| Quota | `QUESTIONS_PAR_JOUR` : `0` = sans limite (choix ADR-012) ; sinon réponse 429 au-delà. Quota Groq épuisé : 429 avec le délai d'attente |
| Chiffres non inventés | `verifierNombres` : chaque nombre de la réponse doit venir d'une sortie d'outil (ou en être une différence) ; sinon un avertissement s'affiche |
| Accès | `SimpleAuth` (clé `AGENTS_CLE`) sur toutes les routes, y compris le serveur MCP ; pas de domaine ; Studio absent de l'image |

**Serveur MCP** : `plein-carbu` expose les 8 outils de lecture en « streamable HTTP » (`/api/mcp/plein-carbu/mcp`, clé obligatoire).

## 5. Évaluation

`cd agents && npm run evaluer` pose les **20 questions** de `eval/questions.ts` à l'agent unique, puis au superviseur.

- La bonne réponse est **calculée au même moment par l'API**, car les prix changent toutes les 10 minutes.
- Pour chaque question, l'évaluation relève :
  - si la réponse est juste ;
  - si les bons outils ont été appelés ;
  - la durée, le nombre de jetons et le coût.
- Les alertes créées pendant l'évaluation sont refusées à la fin : rien ne reste en base.
- `REPRENDRE=1 npm run evaluer` garde les questions déjà évaluées sans erreur (quota Groq épargné).
- Résultats : [agents/eval/RESULTATS.md](../../agents/eval/RESULTATS.md) et la grille Excel [docs/evaluation/grille_evaluation_agents.xlsx](../evaluation/grille_evaluation_agents.xlsx).

## 6. Développer en local

```bash
cd web && npm run dev                      # :3000 (ou -p 3010)
cd agents && cp .env.example .env          # puis renseigner les valeurs
npm run dev                                # :4111, Studio sur http://localhost:4111 (local uniquement)
npm test && npm run typecheck              # dans web/ et dans agents/
```

## 7. Déploiement (Coolify, automatique)

- **Une PR fusionnée dans `dev` se déploie seule en production** : Coolify (« Auto Deploy ») construit `docker-compose.yml`. Une seule application, sur un nom DuckDNS en HTTPS ; staging (`test`) et `plein-carbu.fr` (`prod`) viendront ensuite ([ADR-013](../architecture/decisions/ADR-013-deploiement-provisoire.md)).
- Garde-fous : une PR ne se fusionne que si les contrôles `web`, `agents`, `python` (`tests.yml`) et `gitleaks` (`secrets.yml`) sont au vert (règle `protection-dev`) ; chaque Dockerfile relance les tests ; une construction rouge ne remplace pas la version en ligne.
- Serveur : seuls les ports 22, 80 et 443 sont ouverts (`deploiement/serveur/pare_feu_docker.sh`) ; Coolify en HTTPS avec double authentification.
- Service **`initialisation`** : à chaque déploiement, avant tout autre service, il applique les migrations 001, 005, 002, 003, 004 (idempotentes) avec `DATABASE_URL_ADMIN`. Il rend cohérente une base vide ou restaurée (rôles, propriétaires, droits). S'il échoue, rien d'autre ne démarre.
- Variables : générées par `deploiement/coolify/generer_variables.sh`, jamais dans le dépôt. Détail pas à pas : [runbook § 5.3 et § 6](../runbook/RUNBOOK_MISE_EN_PLACE.md).
