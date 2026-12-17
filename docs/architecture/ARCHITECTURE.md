---
title: "DataCarbu — Architecture du MVP"
template: arch-spine (BMAD Method v7.2.1, agent architecte)
version: 2.1.0
status: draft
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/2-version-revue/prd-datacarbu.md, etl/README.md, etl/app_flotte/, etl/charger_carburants.py, etl/synthese_lib.py, etl/automatisation/, mesures et configuration relevées le 15/12/2026]
remplace: archive-v1-flask/ARCHITECTURE.v1-flask.md (v1, Flask, avec e-mail et assistant IA)
proposition_ia: ../../_bmad-output/1-proposition-ia/architecture.proposition-ia.md
journal: ../../_bmad-output/journal-de-revue.md (section Architecture, A-1 à A-37)
decisions: decisions/README.md (ADR-001 à ADR-013)
---

# DataCarbu — Architecture du MVP

Ce document permet à un développeur de reprendre DataCarbu demain. Il décrit :
- **ce qui existe** aujourd'hui, avec le fichier correspondant ;
- **l'architecture du MVP**, avec le schéma, les flux de données et ce qui est exposé à Internet ;
- **les décisions** qui s'imposent à tout développement (`AD-1` à `AD-14`) ;
- **les choix de technologies**, une fiche par choix : [decisions/](decisions/README.md) (ADR-001 à ADR-010) ;
- **les environnements, la sécurité et le budget** : [ENVIRONNEMENTS_SECURITE_BUDGET.md](ENVIRONNEMENTS_SECURITE_BUDGET.md).

**Ce qui a changé depuis la version 1.** Le 15/12/2026, l'équipe a choisi un MVP :
- une interface simple et utile ;
- la base PostgreSQL existante ;
- une application web en React et Node ;
- un modèle de prédiction XGBoost ;
- **pas** de service d'e-mail, **pas** d'assistant IA en production.

La version 1 (Flask, e-mail du matin, assistant IA) est archivée dans [archive-v1-flask/](archive-v1-flask/ARCHITECTURE.v1-flask.md). Le passage de l'une à l'autre est tracé dans le [journal de revue](../../_bmad-output/journal-de-revue.md) (A-24 à A-31).

**Version 2.1 (15/12/2026) : les fiches de décision.** Elles appliquent les choix imposés par l'entreprise (PostgreSQL, Mastra, Coolify ou Dokploy, GitHub) et tranchent les autres. Conséquences sur cette page :
- le proxy HTTPS est celui de **Coolify** ;
- l'authentification se fait dans l'application avec **Better Auth** ;
- un **assistant Mastra** arrive en lot M6, désactivable ;
- l'hébergeur est **OVHcloud** ;
- Express n'est pas retenu (OQ-9 tranchée).

**Statut « draft ».** Deux points restent ouverts :
- XGBoost bat-il le modèle actuel (OQ-10) ;
- le modèle gratuit de Groq passe-t-il le gate de 20 questions (OQ-7).

## Table of Contents

- [Démarrage rapide](#démarrage-rapide) — lancer le projet sur un poste
- [Périmètre du MVP](#périmètre-du-mvp) — ce qui est dedans, ce qui est reporté
- [Context and inherited invariants](#context-and-inherited-invariants) — PRD, OKR et invariants dont on hérite
- [Schéma d'architecture](#schéma-darchitecture) — vue d'ensemble, flux numérotés, exposition à Internet
- [État actuel et écarts](#état-actuel-et-écarts) — ce qui tourne aujourd'hui sur le Mac
- [Design paradigm and boundaries](#design-paradigm-and-boundaries) — deux langages, un contrat : la base
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries) — modèle de prédiction, agents IA
- [Invariants and decisions](#invariants-and-decisions) — AD-1 à AD-14
- [API de la plateforme](#api-de-la-plateforme) — les routes du MVP
- [Consistency conventions](#consistency-conventions) — règles communes
- [Stack](#stack) — versions
- [Structural seed and operations](#structural-seed-and-operations) — environnements, sauvegardes, coûts, arborescence
- [Capability map](#capability-map) — lots de travail et emplacement dans le code
- [Explicitly deferred decisions](#explicitly-deferred-decisions) — décisions reportées
- [Open questions](#open-questions) — questions ouvertes

## Démarrage rapide

**Ce qui existe déjà** (chargement, prévisions, ancienne interface Flask) :

```bash
cd DataCarbu/etl
python3 -m venv ../.venv && ../.venv/bin/pip install -r requirements.txt
cp .env.example .env                 # renseigner DATABASE_URL (jamais commité)
../.venv/bin/python verifier_installation.py      # vérifie base, tables, données, API
../.venv/bin/python app_flotte/app.py             # ancienne interface Flask, http://127.0.0.1:5000
```

**Ce qui sera construit** (application Next.js, lot M3) :

```bash
cd DataCarbu/web
npm install
cp .env.example .env.local           # DATABASE_URL_LECTURE : rôle en lecture seule
npm run dev                          # http://localhost:3000
```

Le chargement, l'historique et la reprise sur une base neuve sont décrits dans [etl/README.md](../../etl/README.md).

## Périmètre du MVP

| Dans le MVP | Reporté (rien n'est construit) |
|---|---|
| Une page web : stations les moins chères autour d'un département ou d'une position, sans station fermée | E-mail du matin et service d'envoi d'e-mails (epic E03 du PRD) |
| Connexion par compte (Better Auth), comptes créés par l'équipe | Inscription libre et « mot de passe oublié » par e-mail |
| En dernier lot (M6), un assistant Mastra qui répond aux questions à partir des données, désactivable | Toute autre fonction d'IA en production |
| Conseil « faire le plein maintenant ou attendre », seulement si la prévision le justifie (INV-5) | Agent qui écrit du SQL ou qui agit sur la base |
| Historique et prévisions à 7 jours par département et carburant | Surveillance externe qui alerte l'équipe |
| Date des données en haut de page, bandeau si elles ont plus de 36 h (INV-9) | Serveur Express séparé (refusé, ADR-005) |
| Chargement quotidien automatique et prévisions hebdomadaires | Plusieurs serveurs |
| Sauvegarde quotidienne hors serveur | Base managée, second serveur |

**Conséquence pour le PRD :** l'epic E03 (e-mail du matin) sort du MVP. L'OKR-3 (usage par le pilote) se mesure désormais sur l'interface seule. Le PRD relu doit être mis à jour en ce sens.

## Context and inherited invariants

**Entrée :** le [PRD relu](../../_bmad-output/2-version-revue/prd-datacarbu.md) (statut draft), réduit au périmètre ci-dessus.

**OKR à respecter :**
- **fraîcheur des données (OKR-1)** : Passable 90 %, Bon 97 % ;
- **gain de la prévision (OKR-2)** : Passable gain ≥ 0 pour chaque carburant retenu, Bon gain global ≥ 13 % ;
- **usage par le pilote (OKR-3)** : mesuré par entretien, sans contrainte technique.

**Invariants hérités, tous contraignants :**
- chargement idempotent (INV-1) ;
- prix récent (INV-2) et prix plausible (INV-3) ;
- station fermée exclue (INV-4) ;
- conseil de moment honnête (INV-5) ;
- secrets hors du dépôt (INV-6) ;
- migration sûre (INV-7) ;
- état lisible sans couleur (INV-8) ;
- date visible (INV-9).

**Conventions existantes ratifiées** (lues dans le code, gardées telles quelles) :
- partie Python : pandas, SQL écrit à la main avec psycopg 3, sans ORM ;
- noms de tables et de colonnes en français et en `snake_case` (`prix_carburant`, `id_pdv`, `date_maj`) ;
- chargement idempotent par clé primaire `(id_pdv, carburant_id, date_maj)` et journal `chargement_log` ;
- textes de l'interface en français ;
- charte graphique de l'interface actuelle ([style.css](../../etl/app_flotte/static/style.css)) : thème clair, encre #141414, fond #FAF7F2, orange #B8410A comme seul accent, Fira Sans, pas de rouge ni de vert.

## Schéma d'architecture

![Architecture du MVP de DataCarbu](architecture.svg)

*Architecture du MVP. En orange : le seul point exposé à Internet. En pointillés : les services tiers, les postes de l'équipe et ce qui est reporté. [PNG pour Google Docs ou diaporama](architecture.png)*

### Flux de données

| N° | De → vers | Ce qui circule | Fréquence | Sens réseau | Exposé à Internet ? |
|---|---|---|---|---|---|
| 1 | Gestionnaire → proxy HTTPS de Coolify (Traefik) | Pages web, appels `/api/v1`, questions à l'assistant | à la demande | **entrant, 443** (`plein-carbu.fr`) | **Oui**, seul point d'entrée du site ; connexion obligatoire (Better Auth) |
| 2 | Proxy → application Next.js | Mêmes requêtes, en HTTP interne (port 3000) | à la demande | interne | Non |
| 3 | Next.js → PostgreSQL | Lectures SQL avec le rôle en lecture seule | à la demande | interne | Non |
| 4 | Next.js → API Explore (prix du moment) | Prix instantanés, cache de 10 min ; repli sur la base si l'API ne répond pas | au plus toutes les 10 min | sortant HTTPS | Non |
| 5 | Tâches Python → flux XML des prix | Fichier du jour, ou annuel en début d'année | quotidien, 7 h | sortant HTTPS | Non |
| 6 | Tâches Python → API Géo et géocodage IGN | Codes communes, adresses à géocoder (mises en cache) | quotidien, nouvelles stations seulement | sortant HTTPS | Non |
| 7 | Tâches Python → FRED | Cours du Brent et taux euro/dollar | hebdomadaire | sortant HTTPS | Non |
| 8 | Tâches Python → PostgreSQL | Prix, ruptures, fermetures, journal ; rafraîchissement des vues | quotidien | interne | Non |
| 9 | Modèle de prédiction ↔ PostgreSQL | Lit les moyennes journalières, écrit `prevision_prix` | hebdomadaire, lundi 8 h | interne | Non |
| 10 | PostgreSQL → stockage de sauvegardes | `pg_dump` chiffré | quotidien | sortant | Non |
| 11 | Équipe → tableau de bord Coolify, et SSH | Réglages, variables secrètes, journaux ; administration du système | rare | **entrant 443** (`deploiement.`), double authentification ; **SSH 22** par clé uniquement | Restreint à l'équipe |
| 12 | Agents IA de développement → API Claude (accès de l'équipe) | Contexte de code (jamais `.env` ni données de production) | à la demande | sortant, depuis les postes | Non |
| 13 | Agents IA de développement ↔ dépôt GitHub | Code, specs OpenSpec, documents BMAD, par pull request | à la demande | poste de l'équipe | Non |
| 14 | Coolify → GitHub | Récupère `test` (staging) et `prod` (production) et construit les images, à chaque promotion (aujourd'hui : `dev`, à chaque fusion, ADR-013) | à chaque livraison | sortant HTTPS (application GitHub de Coolify) | Non |
| 15 | Assistant Mastra → API Groq, offre gratuite (lot M6) | Question et résultats des outils (prix, stations, prévisions), **sans nom ni e-mail** | à la demande, 25 questions par jour au maximum | sortant HTTPS | Non |

**Ce qui est exposé à Internet :** uniquement le proxy HTTPS de Coolify (443, avec 80 pour l'émission des certificats), qui sert le site et le tableau de bord de Coolify, plus SSH (22), qui n'accepte que les clés de l'équipe. Les ports d'installation de Coolify (8000, 6001, 6002) sont fermés au pare-feu réseau de l'hébergeur.

**Ce qui ne l'est pas :** PostgreSQL, l'application Next.js, les tâches Python, les secrets et les journaux.

Tous les échanges avec des services tiers sont **sortants**. Le seul appel à un modèle de langage depuis la production est celui de l'assistant (flux 15, lot M6), désactivable.

## État actuel et écarts

Aujourd'hui, tout tourne sur **un seul Mac** :

| Composant | Aujourd'hui (vérifié le 15/12/2026) | MVP | Écart à traiter |
|---|---|---|---|
| Base | PostgreSQL 18.3, port 5433, 1,5 Go | Conteneur sans port publié | **`listen_addresses = '*'` : le port 5433 écoute sur tout le réseau, pare-feu macOS désactivé, SSL désactivé.** Seule protection : `pg_hba` n'accepte que 127.0.0.1 et ::1. Corriger avec AD-5. |
| Règles métier (INV-2 à INV-4) | En Python, dans [donnees.py](../../etl/app_flotte/donnees.py) et [synthese_lib.py](../../etl/synthese_lib.py) | Vues SQL (AD-4) | À porter en SQL, avec tests qui comparent aux résultats Python. |
| Historique agrégé | Cache de fichiers `.pkl` (≈ 103 Mo) calculé par pandas | Vue matérialisée (AD-4) | Plus de cache sur disque ni de calcul en mémoire dans l'application. |
| Interface et API | Flask, serveur de développement, 127.0.0.1:5000 ; environ 900 lignes (Python, JS, HTML) | Next.js derrière le proxy de Coolify (AD-2, AD-6) | Réécriture. Flask reste en service jusqu'à ce que Next.js fasse au moins la même chose, puis il est retiré. |
| Tâches | launchd : chargement quotidien à 7 h, prévisions le lundi à 8 h | cron dans un conteneur Python | Si le Mac est éteint, rien ne tourne (risque R-1 du PRD). |
| Prévisions | Notebook exécuté par nbconvert, modèle ridge | Script `prevision.py`, candidats ridge et XGBoost (AD-8) | XGBoost n'est pas encore testé (OQ-10). |
| Code | **Pas de dépôt Git** | Dépôt Git | Préalable (AD-11). |
| Docker | **Non installé sur le Mac** | Docker Compose | À installer pour tester localement avant de louer le serveur. |

## Design paradigm and boundaries

**Paradigme : deux langages, un seul contrat, la base de données.**
- **Python écrit** : il charge les prix, calcule les prévisions et rafraîchit les vues.
- **Next.js lit** : il ne fait que lire les tables et les vues.

Aucun des deux n'appelle l'autre : il n'y a ni API interne entre eux, ni file de messages. Un pilote, un chargement par jour et un calcul par semaine ne justifient rien de plus.

```mermaid
flowchart TD
  NAV["Navigateur du pilote"] --> CAD["Proxy Coolify (Traefik) : HTTPS"]
  CAD --> WEB["web/ : Next.js (pages React + /api/v1 + Better Auth)"]
  WEB --> AG["web/mastra : agent conseiller (lot M6)"]
  AG -->|outils en lecture seule| WEB
  AG -.->|question + résultats des outils| LLM["API Groq (gratuite)"]
  WEB -->|lecture seule| VUES["Vues SQL : prix valides, moyennes journalières"]
  WEB -->|lecture seule| PREVT["Table prevision_prix"]
  WEB -.->|prix du moment, cache 10 min| EXP["API Explore"]
  CRON["etl/ : tâches Python (cron)"] --> CH["charger_carburants.py"]
  CRON --> PREV["prevision.py : ridge, XGBoost, référence"]
  CH -->|écriture| TAB[(Tables PostgreSQL)]
  CH -->|REFRESH| VUES
  PREV -->|lit| VUES
  PREV -->|écrit| PREVT
  VUES --> TAB
```

**Où vivent les règles métier :**
- **INV-2, INV-3, INV-4** (prix récent, prix plausible, station ouverte) : **dans une vue SQL** (AD-4). Next.js et Python lisent la même vue, et la règle n'existe qu'à un seul endroit.
- **INV-5** (conseil de moment honnête) : dans Next.js, `web/lib/conseil.ts`, testé. Le conseil d'attendre n'apparaît que si la baisse prévue dépasse l'erreur moyenne du modèle (`mae_validation`).
- **INV-8 et INV-9** (état lisible sans couleur, date visible) : dans les composants React.

**Propriété des données :**
- **chargeur Python** : `station`, `prix_carburant`, `rupture`, `fermeture`, `commune`, `chargement_log`, et le rafraîchissement des vues ;
- **calcul des prévisions** : `prevision_prix` ;
- **Next.js** : lecture seule.

**Authentification :** dans l'application, avec Better Auth (ADR-009). Les comptes sont créés par l'équipe, sans inscription libre. Les comptes et les sessions sont dans le schéma `auth`, la mémoire de l'agent dans le schéma `mastra` (ADR-001).

**Mesure des OKR :**
- OKR-1 : `chargement_log` et la route `/api/v1/etat` ;
- OKR-2 : `prevision_prix.mae_validation`, par carburant et par modèle.

## AI and probabilistic boundaries

Trois composants « intelligents » ; le modèle de langage n'arrive qu'au lot M6 :

| Composant | Nature | Ce qu'il a le droit de faire | Ce qu'il n'a pas le droit de faire |
|---|---|---|---|
| **Modèle de prédiction** (ridge, XGBoost) | Statistique, déterministe une fois entraîné | Écrire `prevision_prix`, chaque semaine | Être affiché pour un carburant où il ne bat pas la référence (OKR-2) ; justifier un conseil d'attendre plus petit que son erreur (INV-5) |
| **Assistant Mastra** (lot M6) avec l'API Groq | Probabiliste | Choisir et appeler des outils en lecture seule ; **mettre en phrases** les chiffres qu'ils renvoient | Calculer ou inventer un chiffre (réponse rejetée par la vérification des nombres, puis réponse sans IA) ; exécuter du SQL ; écrire dans la base ; recevoir un nom ou une adresse e-mail |
| **Agents IA de développement** (Claude Code, BMAD, OpenSpec) | Probabiliste, hors production | Proposer du code et des specs dans le dépôt Git | Accéder à la base ou aux secrets de production ; livrer sans relecture humaine |

Les règles détaillées sont dans AD-8 (prévisions), AD-10 (agents de développement), ADR-007 (assistant Mastra) et ADR-008 (fournisseur du modèle, coût, plafonds).

## Invariants and decisions

### AD-1 — Périmètre MVP : pas d'e-mail ; assistant seulement en dernier lot `[ADOPTED]`
- **Binds:** all
- **Prevents:** un premier livrable retardé par des services annexes (envoi d'e-mails, modèle de langage, surveillance) avant que le pilote ait validé l'essentiel.
- **Rule:** Le MVP se limite à l'interface web, à son API en lecture seule, au chargement quotidien et aux prévisions hebdomadaires.
- **Rule:** Aucun service d'envoi d'e-mails n'est appelé depuis la production.
- **Rule:** L'assistant Mastra (ADR-007) arrive en dernier lot (M6). La page fonctionne entièrement sans lui, et `ASSISTANT_ACTIF=false` le retire.
- **Why:** décision de l'équipe du 15/12/2026 : valider d'abord l'utilité de la recommandation pour le pilote (OKR-3). L'entreprise imposant Mastra pour les agents, l'assistant est prévu, mais après le cœur du MVP (révision du 15/12/2026, journal A-32).

### AD-2 — Interface et API : Next.js seul `[ADOPTED]` (ADR-005, ADR-006)
- **Binds:** M3, M4
- **Prevents:** deux serveurs Node à déployer et à maintenir pour un seul utilisateur.
- **Rule:** Un seul projet Next.js (`web/`), en TypeScript. Il sert les pages React et l'API `/api/v1`, avec des « route handlers ». Il tourne en mode `standalone` dans un conteneur Node.
- **Rule:** L'agent Mastra (ADR-007) et l'authentification (ADR-009) vivent dans le même projet. Leurs outils appellent les mêmes fonctions de `web/lib/donnees/` que l'API.
- **Why:** la proposition de l'équipe citait « React, Next et Express ». Next.js sait déjà servir une API, et Mastra, imposé, est en TypeScript. Express ajouterait un serveur sans ajouter de fonction (OQ-9 tranchée dans ADR-005).

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| **Next.js seul** | Un seul projet, un seul conteneur, un seul déploiement | L'API est liée au framework de l'interface | **Retenu** |
| Next.js + Express | API indépendante de l'interface | Deux serveurs Node, deux configurations, deux points de panne | Refusé (ADR-005) |
| React (Vite) + Express | Séparation nette, interface en fichiers statiques | Deux projets à outiller | Équivalent au précédent, plus simple que lui |
| Garder Flask | Rien à réécrire | L'équipe préfère JavaScript ; logique en pandas dans l'application | Refusé par l'équipe |

### AD-3 — Deux langages, un contrat : la base de données
- **Binds:** all
- **Prevents:** du code Python appelé depuis Node (ou l'inverse), une API interne de plus, des écritures concurrentes.
- **Rule:** Seul Python écrit dans la base. Next.js lit uniquement, avec le rôle `datacarbu_lecture`.
- **Rule:** Le contrat entre les deux langages, ce sont les **noms et les colonnes des vues et des tables lues par Next.js**. Toute modification passe par une migration SQL versionnée (INV-7), et les types TypeScript correspondants sont mis à jour dans le même changement.

### AD-4 — Les règles métier et les agrégats sont dans PostgreSQL
- **Binds:** M1, M2, M3
- **Prevents:**
  - la même règle écrite deux fois, en Python et en TypeScript, et qui diverge ;
  - le calcul de l'historique en mémoire dans l'application, qui obligeait à un cache sur disque et à un seul processus en version 1.
- **Rule:** une vue `v_prix_valide` rassemble les prix qui respectent INV-2, INV-3 et INV-4 :
  - prix de moins de 14 jours ;
  - prix compris entre 0,3 et 4 € ;
  - station sans fermeture définitive ni fermeture temporaire en cours.
- **Rule:** Une vue matérialisée `mv_prix_jour_departement` (prix moyen et nombre de stations par jour, département et carburant) remplace le cache `.pkl`. Le chargeur la rafraîchit après chaque chargement réussi (`REFRESH MATERIALIZED VIEW CONCURRENTLY`, qui exige un index unique sur jour, département et carburant). Pendant le rafraîchissement, Next.js continue de lire l'ancienne version.
- **Rule:** Le département d'une station sans commune se déduit du code postal, comme aujourd'hui (`departement_du_cp`, Corse comprise). Cette règle est portée en SQL et testée.
- **Rule:** Avant de retirer Flask, un test compare les résultats des vues SQL à ceux du code Python actuel sur les données du jour. Les écarts doivent être nuls, ou expliqués et acceptés.

### AD-5 — PostgreSQL jamais joignable depuis le réseau
- **Binds:** all
- **Prevents:** une base ouverte à Internet ou au réseau local, comme aujourd'hui (`listen_addresses = '*'`).
- **Rule:** En production, le conteneur PostgreSQL ne publie aucun port. Sur un poste de développement, `listen_addresses` vaut `localhost`.
- **Rule:** Une base, trois schémas (`public` pour les données carburant, `auth` pour les comptes, `mastra` pour l'agent) et quatre rôles (ADR-001) :
  - `datacarbu_chargeur` (écriture sur `public`), utilisé par Python ;
  - `datacarbu_lecture` (SELECT sur les vues et sur `prevision_prix`, `station`, `carburant`, `departement`, `commune`, `chargement_log`), utilisé par l'API, les pages et les outils de l'agent ;
  - `datacarbu_auth` (schéma `auth`), utilisé par Better Auth ;
  - `datacarbu_mastra` (schéma `mastra`), utilisé par Mastra.
- **Rule:** La base est une ressource Coolify, **sans exposition publique**.

### AD-6 — Un seul point d'entrée : le proxy HTTPS de Coolify ; connexion dans l'application
- **Binds:** all
- **Prevents:** l'exposition d'un port interne (Next.js, PostgreSQL, ports d'installation de Coolify) ; un site de pilotage ouvert à tous.
- **Rule:** Le proxy de Coolify (Traefik) reçoit tout le trafic sur 443, fournit les certificats et transmet à Next.js sur le réseau interne (ADR-002).
- **Rule:** Le pare-feu **réseau de l'hébergeur** n'ouvre que 22, 80 et 443. Le pare-feu local (UFW) ne suffit pas, car Docker le contourne.
- **Rule:** Toutes les pages et toutes les routes `/api/v1` exigent une session Better Auth (ADR-009). Sans session, la page renvoie vers la connexion et l'API répond 401.
- **Rule:** Le tableau de bord de Coolify est servi sur un sous-domaine séparé (`deploiement.`), avec double authentification.
- **Rule:** SSH n'accepte que les clés (mot de passe et compte `root` désactivés), et fail2ban bloque les tentatives répétées. Le filtrage par adresse IP n'est pas retenu, car l'équipe n'a pas d'adresse fixe.

### AD-7 — Un hébergement simple : un VPS OVHcloud en France, piloté par Coolify
- **Binds:** all
- **Prevents:** le risque R-1 (Mac éteint), et à l'inverse une infrastructure surdimensionnée (Kubernetes, base managée, file de messages).
- **Rule:** Un seul VPS OVHcloud VPS-2 (4 vCPU, 8 Go, 75 Go NVMe) en France (ADR-003), avec Coolify (ADR-002). Coolify gère :
  - le proxy HTTPS ;
  - `web` : Next.js, construit depuis `web/` ;
  - `db` : PostgreSQL 18, en ressource de base de données ;
  - `taches` : Python avec cron, construit depuis `etl/`.
- **Rule:** Tous les conteneurs fixent `TZ=Europe/Paris`. Le cron (7 h chaque jour, 8 h le lundi) et la lecture des dates du flux officiel, qui sont en heure de Paris, en dépendent.
- **Compromis accepté :** un seul serveur est un point unique de panne. Pour le MVP, c'est un choix assumé. La sauvegarde hors serveur permet de tout reconstruire sur un nouveau VPS en moins d'une journée ; ce délai est à vérifier lors du test de restauration.

### AD-8 — Prévisions : un script, XGBoost en candidat, la référence comme garde-fou
- **Binds:** M2, OKR-2
- **Prevents:**
  - un modèle plus complexe mis en service parce qu'il est réputé meilleur, sans preuve ;
  - un calcul hebdomadaire qui dépend de Jupyter.
- **Rule:** Les tâches planifiées lancent `etl/prevision.py`, qui lit `mv_prix_jour_departement` et écrit `prevision_prix`. Le notebook reste un support d'analyse.
- **Rule:** Trois candidats pour chaque carburant, avec les mêmes variables (prix passés, variations du Brent) :
  - la référence (dernier prix connu) ;
  - la régression ridge actuelle ;
  - XGBoost.
- **Rule:** XGBoost est validé dans l'ordre du temps, sans mélanger les jours : apprentissage sur le passé, arrêt anticipé sur une période de validation qui suit. Le test final porte sur la période la plus récente, comme le backtest actuel.
- **Rule:** IF aucun modèle ne bat la référence pour un carburant, THEN `prevision.py` enregistre la référence comme modèle retenu (règle actuelle, OKR-2). Sinon, il retient le modèle à la plus faible erreur de validation. `prevision_prix.modele` et `mae_validation` gardent la trace de ce choix.
- **Point de départ à battre** (mesuré le 15/12/2026) : erreur moyenne de 2,18 c€/L pour ridge et 2,50 c€/L pour la référence, soit environ 13 % de gain.
  - Par carburant, ridge est retenu pour E10, Gazole, SP95 et SP98 ;
  - la référence est retenue pour E85 et GPLc.
- **Gate avant mise en service :** XGBoost n'est utilisé que pour les carburants où il bat à la fois ridge et la référence sur la période de test (OQ-10). S'il ne bat ridge nulle part, il n'est pas déployé.

### AD-9 — Fraîcheur visible dans l'interface, sans service d'alerte
- **Binds:** M1, M4, INV-9
- **Prevents:** un pilote qui se fie à des prix périmés sans le savoir.
- **Rule:** La route `/api/v1/etat` renvoie la date du dernier prix chargé et le dernier chargement réussi (`chargement_log`). Chaque page l'affiche en haut.
- **Rule:** IF les données ont plus de 36 h, THEN l'interface affiche un bandeau « Données du JJ/MM/AAAA, mise à jour en retard », avec un pictogramme et le texte, sans s'appuyer sur la couleur (INV-8).
- **Limite assumée :** sans surveillance externe, personne n'est prévenu si le serveur entier est arrêté. Pour le MVP, l'équipe le découvre en ouvrant le site. La surveillance externe est reportée.

### AD-10 — Agents IA de développement : dépôt seulement
- **Binds:** all
- **Prevents:** un agent qui lit les secrets ou modifie la production ; du code livré sans relecture.
- **Rule:** Les agents (Claude Code avec BMAD et OpenSpec) travaillent sur une copie de travail du dépôt et une base de développement locale. Ils n'ont accès ni au `.env` de production ni au serveur.
- **Rule:** Toute modification passe par Git et franchit la colonne Kanban « Spec validée » avant d'être implémentée, puis elle est relue avant le déploiement.
- **Rule:** `AGENTS.md` reprend les invariants INV-1 à INV-9 et les décisions AD-1 à AD-14.

### AD-11 — Git, tests et sauvegardes avant le premier déploiement
- **Binds:** all
- **Prevents:** un déploiement impossible à reproduire, ou une migration sans retour possible (INV-7).
- **Rule:** Le premier déploiement suppose cinq choses :
  - un dépôt GitHub unique (ADR-010), public depuis ADR-012, avec `main` protégée, dont le `.gitignore` exclut `.env`, `.env.local`, `sauvegardes/`, `etl/data/` et `web/node_modules/` ;
  - des tests Python du chargeur (idempotence) et de `prevision.py` ;
  - des tests des vues SQL (AD-4) et des routes `/api/v1` ;
  - une sauvegarde `pg_dump` quotidienne planifiée dans Coolify, envoyée vers le stockage S3 d'OVHcloud dans une autre ville que le serveur, et conservée 30 jours (ADR-001, ADR-003) ;
  - une restauration testée une fois.

### AD-12 — L'API de la plateforme est en lecture seule et versionnée
- **Binds:** M3, M4
- **Prevents:** une interface ou un outil futur qui casse quand une route change ; une API qui accepte des paramètres non contrôlés.
- **Rule:** Les routes sont sous `/api/v1/...` et n'acceptent que GET.
- **Rule:** Chaque paramètre est validé (schéma `zod`) avant toute requête SQL, et les requêtes SQL sont toujours paramétrées.
- **Rule:** Une erreur renvoie le code HTTP adapté et le corps `{"erreur": "<message en français>"}`, comme aujourd'hui.

### AD-13 — Les tâches Python : une à la fois, journalisées
- **Binds:** M1, M2
- **Prevents:** deux tâches lourdes en même temps qui saturent la mémoire ; un échec silencieux.
- **Rule:** Le conteneur `taches` lance le chargement, le rafraîchissement des vues, les prévisions et la sauvegarde l'un après l'autre, sous un verrou, comme [mise_a_jour.py](../../etl/automatisation/mise_a_jour.py) aujourd'hui.
- **Rule:** Chaque tâche écrit son résultat, sa durée et son pic de mémoire dans le journal. Un chargement en échec est inscrit dans `chargement_log` avec le statut `ERREUR`.

### AD-14 — Dimensionnement du serveur, d'après des mesures
- **Binds:** AD-7, OQ-3
- **Prevents:** un serveur trop petit où le calcul hebdomadaire échoue, ou un serveur surdimensionné.
- **Mesures du 15/12/2026** sur le Mac de l'équipe, avec les vraies données (10,5 millions de prix), **sur la version actuelle en Python** :

| Élément | Pic de mémoire | Durée |
|---|---|---|
| Calcul hebdomadaire des prévisions (notebook) | ≈ 2,0 à 2,1 Go | 30 s |
| Reconstruction quotidienne du cache d'historique (pandas) | ≈ 1,7 Go | 31 s |
| Application Flask | ≈ 0,3 Go | réponses < 0,02 s, sauf prix du moment : 2,6 s |
| PostgreSQL au repos | ≈ 0,1 Go | — |

- **Ce qui change avec le MVP :**
  - la reconstruction du cache en pandas disparaît : la vue matérialisée est calculée par PostgreSQL ;
  - `prevision.py` lit une table de moyennes déjà calculées, et non plus les prix bruts ;
  - les pics devraient donc baisser, mais **rien n'est encore mesuré** pour Next.js, pour la vue matérialisée ni pour XGBoost.
- **Rule:** Serveur retenu : **OVHcloud VPS-2, 8 Go de mémoire, 4 processeurs virtuels, 75 Go de disque** (ADR-003). Le pire cas estimé passe à 4 à 5 Go avec Coolify (0,5 à 1,2 Go selon des mesures de tiers) : 8 Go reste la taille sûre.
- **Rule:** IF une tâche dépasse 4 Go, THEN on revoit le calcul avant d'agrandir le serveur.

## API de la plateforme

Routes du MVP, toutes en GET, sous `/api/v1`. Le format exact des réponses est fixé au début du lot M3.

| Route | Paramètres | Renvoie | Source |
|---|---|---|---|
| `/api/v1/etat` | — | Date du dernier prix, dernier chargement réussi, données à jour ou en retard | `chargement_log`, `v_prix_valide` |
| `/api/v1/stations` | `carburant`, et `departement` **ou** `lat` + `lon` + `rayon_km` | Stations ouvertes triées par prix, avec la date de chaque prix et sa source (`base` ou `direct`) | `v_prix_valide`, API Explore (flux 4) |
| `/api/v1/historique` | `departement` (ou `FR`), `carburant`, `depuis` | Prix moyen par jour | `mv_prix_jour_departement` |
| `/api/v1/previsions` | `departement` (ou `FR`), `carburant` | Prix prévu à 7 jours, dernier prix, modèle retenu, erreur moyenne, et conseil (INV-5) | `prevision_prix` |

## Consistency conventions

| Sujet | Convention |
|---|---|
| Langue | Base, routes et champs JSON en français et en `snake_case` (comme la base). Variables TypeScript en `camelCase` |
| Langage web | TypeScript en mode strict ; pas de JavaScript sans types |
| Accès à la base depuis Node | Bibliothèque `pg`, requêtes SQL écrites à la main et paramétrées, sans ORM (même choix que la partie Python) |
| Dates | Base : `timestamp without time zone`, heure de Paris. API : ISO 8601 (`2026-12-15`, `2026-12-15T07:00:00`). Affichage : `15/12/2026` |
| Prix | `numeric(6,3)` en base, en euros par litre ; affichage `1,968 €` |
| Identifiants | `id_pdv` (station), `carburant_id`, code département sur 2 ou 3 caractères (`2A`, `971`) |
| Erreurs d'API | Code HTTP et `{"erreur": "..."}` |
| Configuration | Python : `etl/.env` (`DATABASE_URL` avec le rôle chargeur). Next.js : `web/.env.local` (`DATABASE_URL_LECTURE`). Jamais commités |
| Journaux | Aucun secret dans les journaux |
| Écriture en base | Uniquement par le chargeur et `prevision.py`, en transaction ; jamais depuis Next.js |
| Migrations | Script SQL versionné dans `etl/migrations/`, appliqué après `pg_dump` (INV-7) |

## Stack

| Nom | Version | Statut |
|---|---|---|
| Python | 3.14.3 | en place (`.venv` du projet) |
| PostgreSQL | 18.3 | en place (serveur local) |
| pandas / NumPy / psycopg | 3.1.2 / 2.5.5 / 3.3.10 | en place |
| scikit-learn (ridge) | 1.10.0 | en place |
| xgboost | 3.4.1 | **à installer** ; dernière version publiée au 15/12/2026 (`pip index`) |
| Node.js | 24.18.1 | installé sur le Mac de l'équipe |
| Next.js / React | 16.5.1 / 19.3.1 | **à installer** ; dernières versions publiées au 15/12/2026 (`npm view`) |
| pg (client PostgreSQL pour Node) | 8.23.1 | **à installer** |
| zod (validation des paramètres) | 4.6.7 | **à installer** |
| Mastra (`@mastra/core`, `@mastra/pg`, `@mastra/memory`) | 1.89.0 / 1.40.1 / 1.44.0 | **à installer** au lot M6 (ADR-007) ; version exacte épinglée |
| Better Auth | 1.7.30 | **à installer** (ADR-009) |
| Coolify | 4.7.x (novembre 2026) | **à installer** sur le VPS (ADR-002) |
| Docker | à vérifier | **à installer** ; pas encore sur le Mac |

Les versions « à installer » sont épinglées dans `requirements.txt` et `web/package-lock.json` au moment où le lot qui les introduit commence.

## Structural seed and operations

**Environnements :**
- **Développement** : le poste de chaque développeur, avec sa base locale limitée à `localhost`.
- **Production** : le VPS (AD-7).
- **Pas d'environnement de recette** pour le MVP : les tests automatisés et une vérification manuelle après déploiement en tiennent lieu.

**Opérations :**

| Sujet | Règle |
|---|---|
| Sauvegardes | `pg_dump` quotidien, chiffré, hors serveur, conservé 30 jours ; restauration testée (AD-11) |
| Fraîcheur | Date affichée et bandeau à 36 h (AD-9) ; `chargement_log` pour l'historique |
| Disponibilité visée | Pas d'engagement chiffré ; ce qui compte, c'est OKR-1 (fraîcheur) |
| Mises à jour | Système (`unattended-upgrades`), Coolify, images, dépendances npm et Python : chaque mois, tests relancés ; Mastra épinglé, gate de l'assistant relancé à chaque montée |
| Taille du serveur | OVHcloud VPS-2 : 8 Go, 4 vCPU, 75 Go NVMe (AD-14, ADR-003) |
| Coûts | VPS : environ 7 à 8,50 € HT par mois ; domaine `.fr` : 7,79 € HT par an ; stockage des sauvegardes : à chiffrer ; modèle de langage (lot M6) : 0 €, offre gratuite de Groq, sans garantie de service (ADR-003, ADR-004, ADR-008) |
| Panne du serveur | Point unique de panne accepté ; reconstruction depuis la sauvegarde en moins d'une journée (AD-7) |
| Vérifications avant mise en service | Tests automatisés ; résultats des vues SQL identiques au code Python (AD-4) ; gate XGBoost (AD-8) ; vérification, **depuis l'extérieur**, qu'aucun port autre que 443 et 22 ne répond ; `docker compose` lancé d'abord sur un poste de l'équipe ; mesure de la mémoire sur le VPS (AD-14) ; heure des conteneurs = heure de Paris |

**Arborescence visée :**

```text
DataCarbu/
├── AGENTS.md                  règles pour les agents IA (AD-10)
├── docs/architecture/         ce document, le schéma, l'archive de la v1
├── deploiement/               Dockerfiles, réglages Coolify documentés, crontab (M5)
├── etl/                       partie Python : elle seule écrit dans la base
│   ├── charger_carburants.py  chargement idempotent (existe)
│   ├── synthese_lib.py        calculs et modèles (existe)
│   ├── prevision.py           prévisions hebdomadaires : référence, ridge, XGBoost (AD-8)
│   ├── migrations/            scripts SQL versionnés : vues, rôles (AD-4, AD-5)
│   ├── automatisation/        tâches planifiées (existe, macOS ; à porter en cron)
│   ├── app_flotte/            ancienne interface Flask, retirée à la fin de M4
│   └── tests/                 tests Python et tests des vues SQL (AD-11)
├── web/                       partie Next.js : lecture seule
│   ├── app/                   pages React et route handlers /api/v1
│   ├── lib/donnees/           accès à la base (pg), conseil (INV-5), validation (zod)
│   ├── lib/auth.ts            Better Auth (ADR-009)
│   ├── mastra/                agent « conseiller », outils, workflow « repondre » (ADR-007, lot M6)
│   └── tests/                 tests des routes et du conseil
└── openspec/                  specs de référence et changements
```

**Données principales** (noms et relations seulement ; le détail des colonnes est dans [schema.sql](../../etl/schema.sql)) :

```mermaid
erDiagram
  REGION ||--o{ DEPARTEMENT : contient
  DEPARTEMENT ||--o{ COMMUNE : contient
  COMMUNE ||--o{ STATION : situe
  STATION ||--o{ PRIX_CARBURANT : affiche
  CARBURANT ||--o{ PRIX_CARBURANT : concerne
  STATION ||--o{ RUPTURE : signale
  STATION ||--o{ FERMETURE : subit
  CARBURANT ||--o{ PREVISION_PRIX : concerne
  STATION }o--o{ SERVICE : propose
```

Les vues `v_prix_valide` et `mv_prix_jour_departement` sont construites sur `PRIX_CARBURANT`, `STATION`, `FERMETURE` et `COMMUNE`.

## Capability map

Lots de travail du MVP, dans l'ordre :

| Lot | Contenu | Emplacement | Décisions | Epic du PRD |
|---|---|---|---|---|
| Préalable | Dépôt Git, `.gitignore`, `AGENTS.md`, premiers tests | racine, `etl/tests/` | AD-10, AD-11 | Préalable |
| M1 Base | Vues SQL, rôles, rafraîchissement après chargement, tests contre le code Python | `etl/migrations/`, `etl/charger_carburants.py` | AD-3, AD-4, AD-5, AD-13 | E01, E02 |
| M2 Prévisions | `prevision.py` ; ridge et XGBoost ; gate | `etl/prevision.py` | AD-8 | E01 |
| M3 API | Route handlers `/api/v1`, validation, conseil INV-5 | `web/app/api/v1/`, `web/lib/` | AD-2, AD-12 | E02 |
| M4 Interface | Page des stations, historique, prévisions, bandeau de fraîcheur ; reprise de la charte ; retrait de Flask | `web/app/` | AD-2, AD-9 | E02 |
| M5 Déploiement | VPS OVHcloud, domaine, Coolify, pare-feu réseau, Better Auth, sauvegardes S3, restauration testée | `deploiement/`, `web/lib/auth.ts` | AD-6, AD-7, AD-14 ; ADR-002, 003, 004, 009 | E01 |
| M6 Assistant | Agent Mastra, outils en lecture seule, vérification des nombres, réponse sans IA, gate de 20 questions | `web/mastra/` | AD-1 ; ADR-007, ADR-008 | — (demande de l'entreprise) |
| — | Référentiel géographique | `etl/charger_carburants.py` | AD-5, flux 6 | E04 (après le MVP si non nécessaire) |

## Explicitly deferred decisions

| Décision reportée | Quand y revenir |
|---|---|
| E-mail du matin et service d'envoi (E03, ancienne OQ-2) | Après l'entretien avec le pilote, s'il le demande |
| Surveillance externe avec alerte (ancienne OQ-8) | Dès que le site a un deuxième utilisateur, ou après une première panne non vue |
| Inscription libre et réinitialisation du mot de passe par e-mail | Avec le service d'envoi d'e-mails |
| Format exact des réponses de `/api/v1` | Au début du lot M3 |
| Chargement plus fréquent que quotidien | Si les prix du jour ne suffisent pas au pilote ; le flux 4 donne déjà les prix du moment |
| Base managée, haute disponibilité | Deuxième client, ou engagement de disponibilité |
| Partitionnement de `prix_carburant` par année | Au-delà d'environ 50 millions de lignes, ou si les requêtes ralentissent |

## Open questions

| Id | Question | Qui répond | Pour quel lot |
|---|---|---|---|
| OQ-10 | XGBoost bat-il ridge et la référence au backtest, et pour quels carburants ? | Équipe, par la mesure | M2 |
| OQ-7 | Le modèle gratuit de Groq (gpt-oss-120b) passe-t-il le gate de 20 questions ? Sinon, quel autre modèle ? | Équipe | M6 |
| OQ-11 | ~~Le nom de domaine est-il disponible ?~~ **Fermée :** `plein-carbu.fr`, libre à l'AFNIC le 15/12/2026 (`plein_carbu.fr` impossible). | Équipe | M5 |

Questions tranchées le 15/12/2026 par les fiches de décision : OQ-9 (Express non retenu, ADR-005) et OQ-3 (OVHcloud VPS-2, ADR-003).
