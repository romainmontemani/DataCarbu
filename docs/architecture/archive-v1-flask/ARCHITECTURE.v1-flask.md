---
title: "DataCarbu — Architecture"
template: arch-spine (BMAD Method v7.2.1, agent architecte)
version: 1.0.0
status: superseded (remplacé par la v2 MVP, 15/12/2026)
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/2-version-revue/prd-datacarbu.md, etl/README.md, etl/app_flotte/, etl/charger_carburants.py, etl/synthese_lib.py, etl/automatisation/, configuration PostgreSQL et réseau relevées le 15/12/2026]
proposition_ia: ../../../_bmad-output/1-proposition-ia/architecture.proposition-ia.md
journal: ../../../_bmad-output/journal-de-revue.md (section Architecture, A-1 à A-15)
---

# DataCarbu — Architecture

Ce document permet à un développeur de reprendre DataCarbu demain. Il décrit :
- **ce qui existe** aujourd'hui, avec le fichier correspondant ;
- **l'architecture visée** pour le pilote, avec le schéma, les flux de données et ce qui est exposé à Internet ;
- **les décisions** qui s'imposent à tout développement (`AD-1` à `AD-14`).

Statut « draft » : le choix de l'hébergeur (OQ-3) et l'usage d'un modèle de langage (AD-7) restent à valider par l'équipe. Le dimensionnement du serveur repose sur des mesures faites le 15/12/2026 (AD-14).

## Table of Contents

- [Démarrage rapide](#démarrage-rapide) — lancer le projet sur un poste
- [Context and inherited invariants](#context-and-inherited-invariants) — PRD, OKR et invariants dont on hérite
- [Schéma d'architecture](#schéma-darchitecture) — vue d'ensemble, flux numérotés, exposition à Internet
- [État actuel et écarts](#état-actuel-et-écarts) — ce qui tourne aujourd'hui sur le Mac, et les risques
- [Design paradigm and boundaries](#design-paradigm-and-boundaries) — composants et sens des dépendances
- [AI and probabilistic boundaries](#ai-and-probabilistic-boundaries) — modèle de prédiction, modèle de langage, agents IA
- [Invariants and decisions](#invariants-and-decisions) — AD-1 à AD-14
- [Consistency conventions](#consistency-conventions) — règles communes
- [Stack](#stack) — versions vérifiées
- [Structural seed and operations](#structural-seed-and-operations) — environnements, sauvegardes, coûts, arborescence
- [Capability map](#capability-map) — epics et emplacement dans le code
- [Explicitly deferred decisions](#explicitly-deferred-decisions) — décisions reportées
- [Open questions](#open-questions) — questions ouvertes

## Démarrage rapide

```bash
cd DataCarbu/etl
python3 -m venv ../.venv && ../.venv/bin/pip install -r requirements.txt
cp .env.example .env                 # renseigner DATABASE_URL (jamais commité)
../.venv/bin/python verifier_installation.py      # vérifie base, tables, données, API
../.venv/bin/python app_flotte/app.py             # site sur http://127.0.0.1:5000
./automatisation/installer_macos.sh etat          # tâches planifiées (macOS)
```

Le chargement, l'historique et la reprise sur une base neuve sont décrits dans [etl/README.md](../../../etl/README.md).

## Context and inherited invariants

**Entrée :** le [PRD relu](../../../_bmad-output/2-version-revue/prd-datacarbu.md) (statut draft).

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
- Python et pandas ; SQL écrit à la main avec psycopg 3, sans ORM ;
- noms de tables et de colonnes en français et en `snake_case` (`prix_carburant`, `id_pdv`, `date_maj`) ;
- chargement idempotent par clé primaire `(id_pdv, carburant_id, date_maj)` et journal `chargement_log` ;
- textes de l'interface en français.

## Schéma d'architecture

![Architecture cible de DataCarbu](architecture.v1-flask.svg)

*Architecture visée pour le pilote. En orange : le seul point exposé à Internet. En pointillés : les services tiers et les postes de l'équipe. [PNG pour Google Docs ou diaporama](architecture.v1-flask.png)*

### Flux de données

| N° | De → vers | Ce qui circule | Fréquence | Sens réseau | Exposé à Internet ? |
|---|---|---|---|---|---|
| 1 | Gestionnaire → proxy HTTPS | Pages web, appels `/api/v1` | à la demande | **entrant, 443** | **Oui**, seul point d'entrée, avec authentification |
| 2 | Proxy → application Flask | Mêmes requêtes, en HTTP interne | à la demande | interne | Non |
| 3 | Worker → sources publiques des prix | Fichier XML du jour, ou annuel en début d'année | quotidien, 7 h | sortant HTTPS | Non (appel sortant) |
| 4 | Worker → API Géo et géocodage IGN | Codes communes, adresses à géocoder (mises en cache) | quotidien, nouvelles stations seulement | sortant HTTPS | Non |
| 5 | Worker → FRED | Cours du Brent et taux euro/dollar | hebdomadaire | sortant HTTPS | Non |
| 6 | Worker → PostgreSQL | Prix, ruptures, fermetures, journal de chargement | quotidien | interne | Non |
| 7 | Modèle de prédiction ↔ PostgreSQL | Lit l'historique, écrit `prevision_prix` | hebdomadaire, lundi 8 h | interne | Non |
| 8 | Application → PostgreSQL | Lectures SQL (rôle en lecture seule) | à la demande | interne | Non |
| 9 | Application → API Explore (prix instantanés) | Prix du moment, cache de 10 min | au plus toutes les 10 min | sortant HTTPS | Non |
| 10 | Assistant IA ↔ application | Appels de fonctions en lecture seule (consigne, prévisions, stations) | à la demande | interne | Non |
| 11 | Assistant IA → API Claude | Chiffres déjà calculés et question du gestionnaire, **sans identité** | e-mail quotidien et questions | sortant HTTPS | Non |
| 12 | Worker → service d'e-mails | E-mail du matin au gestionnaire pilote | quotidien, après le flux 6 | sortant SMTP/TLS | Non |
| 13 | Worker → surveillance externe | Signal « vivant » après un chargement réussi | quotidien | sortant HTTPS | Non |
| 14 | PostgreSQL → stockage de sauvegardes | `pg_dump` chiffré | quotidien | sortant | Non |
| 15 | Agents IA de développement ↔ dépôt Git | Code, specs OpenSpec, documents BMAD | à la demande | poste de l'équipe | Non |
| 16 | Poste de l'équipe → serveur | Déploiement : `git pull`, `docker compose up` | à chaque livraison | **entrant SSH 22**, par clé uniquement, fail2ban | Restreint aux clés de l'équipe |
| 17 | Agents IA de développement → API Claude | Contexte de code (jamais `.env` ni données de production) | à la demande | sortant | Non |

**Ce qui est exposé à Internet :** uniquement le proxy HTTPS (443), plus SSH (22) qui n'accepte que les clés de l'équipe. **Ce qui ne l'est pas :** PostgreSQL, l'application Flask, le worker, l'assistant IA, les secrets et les journaux. Tous les échanges avec des services tiers sont **sortants**.

## État actuel et écarts

Aujourd'hui, tout tourne sur **un seul Mac** :

| Composant | Aujourd'hui (vérifié le 15/12/2026) | Cible | Écart à traiter |
|---|---|---|---|
| Base | PostgreSQL 18.3, port 5433, 1,5 Go | Conteneur sans port publié | **`listen_addresses = '*'` : le port 5433 écoute sur tout le réseau, pare-feu macOS désactivé, SSL désactivé.** Seule protection : `pg_hba` n'accepte que 127.0.0.1 et ::1 (scram-sha-256). Corriger avec AD-2. |
| Application | Flask, serveur de développement, 127.0.0.1:5000 | gunicorn derrière Caddy | Le serveur de développement de Flask ne doit pas être exposé (AD-3). |
| Tâches | launchd : chargement quotidien à 7 h, prévisions le lundi à 8 h | cron dans un conteneur worker | Si le Mac est éteint, rien ne tourne, alerte comprise (risque R-1 du PRD). |
| Prévisions | Notebook exécuté par nbconvert | Script Python (AD-6) | Un notebook est difficile à tester et à relire. |
| Assistant IA, e-mail, surveillance | N'existent pas | Voir AD-7, AD-8, AD-9 | Epics E01 et E03. |
| Code | **Pas de dépôt Git** | Dépôt Git | Préalable du PRD (AD-11). |

## Design paradigm and boundaries

**Paradigme : monolithe modulaire en Python**, un seul dépôt et deux processus applicatifs : l'application web et le worker planifié. Il n'y a ni microservices ni file de messages : un utilisateur pilote et un chargement par jour ne les justifient pas.

```mermaid
flowchart TD
  WEB["app_flotte (Flask) : interface + /api/v1"] --> DON["donnees.py : lecture, règles INV-2 à INV-5"]
  ASS["assistant (option, AD-7)"] --> DON
  DON --> LIB["synthese_lib.py : calculs, prévisions"]
  WRK["automatisation (worker)"] --> CH["charger_carburants.py : chargement idempotent"]
  WRK --> PREV["prevision.py (AD-6)"]
  WRK --> MAIL["e-mail du matin (E03)"]
  MAIL --> DON
  PREV --> LIB
  CH --> DB[(PostgreSQL)]
  DON --> DB
  LIB --> DB
```

Sens des dépendances : l'interface, l'assistant et l'e-mail passent **tous** par `donnees.py`. Les règles métier (INV-2 à INV-5) n'existent donc qu'à un seul endroit. Seuls le chargeur et le calcul des prévisions écrivent dans la base.

**Propriété des données :**
- **chargeur** : `station`, `prix_carburant`, `rupture`, `fermeture`, `commune`, `chargement_log` ;
- **calcul des prévisions** : `prevision_prix` ;
- **application et assistant** : lecture seule.

**Authentification :** un seul utilisateur en v1. L'authentification se fait au niveau du proxy HTTPS (AD-4), et l'application ne gère aucun compte.

**Mesure des OKR :**
- OKR-1 : `chargement_log` et le signal de la surveillance externe ;
- OKR-2 : `prevision_prix.mae_validation` ;
- appels au modèle de langage : un journal avec le coût et la durée de chaque appel (AD-8).

## AI and probabilistic boundaries

Trois composants « intelligents », aux règles très différentes :

| Composant | Nature | Ce qu'il a le droit de faire | Ce qu'il n'a pas le droit de faire |
|---|---|---|---|
| **Modèle de prédiction** | Statistique (régression ridge), déterministe une fois entraîné | Écrire `prevision_prix`, chaque semaine | Être utilisé pour un carburant où il ne bat pas la référence (OKR-2, Passable) |
| **Modèle de langage** (API Claude) | Probabiliste | **Mettre en phrases** des chiffres déjà calculés ; répondre aux questions en appelant des fonctions en lecture seule | Calculer ou inventer un chiffre ; écrire dans la base ; exécuter du SQL ; recevoir une donnée personnelle |
| **Agents IA de développement** (Claude Code, BMAD, OpenSpec) | Probabiliste, hors production | Proposer du code et des specs dans le dépôt Git | Accéder à la base ou aux secrets de production ; livrer sans relecture humaine |

Les règles détaillées sont dans AD-7 (assistant), AD-8 (coût et repli) et AD-10 (agents de développement).

## Invariants and decisions

### AD-1 — Monolithe Flask existant, sans réécriture `[ADOPTED]`
- **Binds:** all
- **Prevents:** une réécriture (par exemple en FastAPI) qui ferait diverger l'interface et l'API, et coûterait du temps sans gain mesurable pour un seul utilisateur.
- **Rule:** Le projet garde Flask. L'API de la plateforme est servie par la même application, sous le préfixe `/api/v1`.
- **Why:** les 6 routes JSON (`/api/historique`, `/api/departements`, `/api/previsions`, `/api/diagnostic`, `/api/direct`, `/api/etat`) existent et fonctionnent ([app.py](../../../etl/app_flotte/app.py)).

### AD-2 — PostgreSQL jamais joignable depuis le réseau
- **Binds:** all
- **Prevents:** une base ouverte à Internet ou au réseau local, comme aujourd'hui (`listen_addresses = '*'`).
- **Rule:** En production, le conteneur PostgreSQL ne publie aucun port. Sur un poste de développement, `listen_addresses` vaut `localhost`.
- **Rule:** Deux rôles existent : `datacarbu_chargeur` (écriture) et `datacarbu_lecture` (SELECT seulement). L'application et l'assistant utilisent `datacarbu_lecture`.

### AD-3 — Un seul point d'entrée : un proxy HTTPS
- **Binds:** all
- **Prevents:** l'exposition du serveur de développement Flask ou d'un port interne.
- **Rule:** Caddy reçoit tout le trafic sur 443, fournit le certificat TLS et transmet à gunicorn sur le réseau interne. Le pare-feu du serveur n'ouvre que 443 et 22.
- **Rule:** SSH n'accepte que les clés (mot de passe et compte `root` désactivés), et fail2ban bloque les tentatives répétées. Filtrer par adresse IP n'est pas retenu : l'équipe n'a pas d'adresse fixe. IF l'équipe dispose un jour d'un VPN, THEN SSH n'écoute plus que sur le VPN.

### AD-4 — Authentification au proxy pour le pilote
- **Binds:** E02, E03
- **Prevents:** un site de pilotage ouvert à tous ; ou un système de comptes construit pour un seul utilisateur.
- **Rule:** Caddy exige un identifiant et un mot de passe (`basic_auth`, mot de passe haché) pour toutes les routes, `/api/v1` compris.
- **Why:** un utilisateur en v1 ; un vrai système de comptes attend le deuxième utilisateur (voir les décisions reportées).

### AD-5 — Un hébergement simple : un VPS en France, Docker Compose
- **Binds:** all
- **Prevents:** le risque R-1 (Mac éteint), et à l'inverse une infrastructure cloud surdimensionnée (Kubernetes, base managée, file de messages).
- **Rule:** La production tourne sur un seul VPS hébergé en France, avec trois services Docker Compose : `proxy` (Caddy), `app` (gunicorn + Flask), `db` (PostgreSQL 18). Le worker est un quatrième service qui lance cron.
- **Why:** 1,5 Go de données, un chargement par jour, un utilisateur. L'hébergeur précis reste à choisir (OQ-3).
- **Compromis accepté :** un seul serveur est un point unique de panne. S'il tombe, l'interface et l'e-mail s'arrêtent. Pour le pilote, c'est un choix assumé : la surveillance externe prévient l'équipe (AD-9) et la sauvegarde hors serveur permet de tout reconstruire sur un nouveau VPS (AD-11). Objectif de reconstruction : moins d'une journée, à vérifier lors du test de restauration. Un second serveur ne se justifie qu'avec un engagement de disponibilité envers un client.

| Option | Avantages | Inconvénients | Verdict |
|---|---|---|---|
| Garder le Mac | Rien à payer, rien à migrer | Éteint ou en veille : pas de données ni d'e-mail ; impossible d'exposer proprement | Refusé pour le pilote |
| **VPS + Docker Compose** | Simple, peu coûteux, données en France, reproductible | Mises à jour du système à notre charge | **Retenu** |
| Cloud managé (base managée, conteneurs managés) | Sauvegardes et mises à jour gérées | Coût et complexité hors de proportion pour le pilote | Reporté (deuxième client) |

### AD-6 — Prévisions par un script, pas par un notebook
- **Binds:** CAP-4, E01
- **Prevents:** un calcul hebdomadaire qui échoue sans test, ou qui dépend de Jupyter en production.
- **Rule:** Le worker lance `prevision.py`, qui appelle les fonctions de `synthese_lib.py`. Le notebook reste un support d'analyse et de présentation.
- **Rule:** IF le modèle ne bat pas la référence pour un carburant, THEN `prevision.py` enregistre la référence comme modèle retenu (règle actuelle, OKR-2).

### AD-7 — Assistant IA : il rédige, il ne calcule pas
- **Binds:** E03 et toute fonction qui utilise un modèle de langage
- **Prevents:** un chiffre inventé dans un e-mail ; une injection de requête qui modifierait la base ; la fuite d'une donnée personnelle.
- **Rule:** Le code calcule tous les chiffres (prix, écarts, prévisions, économies) ; le modèle de langage les reçoit et ne fait que les formuler.
- **Rule:** L'assistant n'a que des outils en lecture seule, appelés via `donnees.py` : consigne du jour, prévisions, stations d'un département. Il n'a pas d'accès SQL.
- **Rule:** Le code fournit au modèle une liste de **valeurs déjà mises en forme**, telles qu'elles doivent apparaître : prix (`1,689 €/L`), écarts (`7,5 c€/L`), économies, dates (`16/12/2026`), nombres de stations. Le modèle doit les recopier telles quelles et ne jamais écrire de nombre en toutes lettres.
- **Rule:** IF une suite de chiffres du texte produit (nombre, date, pourcentage) ne figure pas dans cette liste, THEN l'application rejette le texte et envoie la version sans modèle de langage. Les chiffres qui font partie d'un nom propre fourni (adresse, nom de station) sont acceptés s'ils figurent dans ce nom.
- **Rule:** Le modèle de langage ne reçoit ni nom, ni adresse e-mail, ni identifiant du gestionnaire.
- **Localisation des données :** l'API Claude traite les requêtes hors de France. Le serveur, la base et les sauvegardes restent en France ; seules des données publiques (prix, stations, prévisions) partent vers l'API. C'est cette règle, et non l'hébergement, qui protège les données personnelles. Elle doit être revue si un jour des données de la flotte (véhicules, trajets, consommations) entrent dans la base.
- **Statut :** option. Le PRD n'exige pas de modèle de langage ; l'e-mail du matin fonctionne avec un gabarit fixe. L'équipe décide si l'assistant entre dans la v1 (OQ-6).

### AD-8 — Modèle de langage : configuration, plafonds et repli
- **Binds:** AD-7
- **Prevents:** une facture qui dérape ; un e-mail non envoyé parce que l'API est indisponible.
- **Rule:** Le nom du modèle est un réglage (`LLM_MODELE` dans `.env`), jamais écrit en dur. Valeur par défaut : `claude-opus-5-5` (le modèle courant d'Anthropic au 15/12/2026). Le choix d'un modèle moins cher (`claude-sonnet-5-5` ou `claude-haiku-5-5`) revient à l'équipe, après mesure de la qualité (OQ-7).
- **Rule:** L'application appelle l'API Messages avec le SDK Python officiel `anthropic`. Les réponses sont structurées (`output_config.format`) ; l'effort de réflexion vaut `low`. Le repli côté serveur est activé (`fallbacks: "default"`).
- **Rule:** IF l'appel échoue, dépasse 30 s ou renvoie un refus, THEN l'application envoie l'e-mail du gabarit fixe.
- **Rule:** L'application refuse tout appel au-delà de 50 appels par jour. Une limite de dépense mensuelle est réglée dans la console Anthropic (proposition : 30 $). Chaque appel est journalisé : jetons, coût estimé, durée.
- **Ordre de grandeur, estimation non mesurée :** aux tarifs du 15/12/2026 (4 $ et 20 $ par million de jetons en entrée et en sortie pour `claude-opus-5-5`) :
  - un e-mail par jour (environ 4 000 jetons en entrée, 1 000 en sortie) coûte environ 0,04 $ par jour ;
  - 10 questions par jour (environ 6 000 jetons en entrée et 1 500 en sortie chacune) coûtent environ 0,5 $ par jour.
  - Le total est d'environ 15 à 20 $ par mois.
- **Gate avant mise en service :** un jeu de 20 consignes réelles ; 100 % des nombres du texte doivent correspondre aux données (Passable = Bon = 100 %, puisque c'est une règle).

### AD-9 — Surveillance externe de la fraîcheur
- **Binds:** E01
- **Prevents:** une alerte qui ne part pas parce que la machine qui devait l'envoyer est elle-même en panne (R-1).
- **Rule:** Après chaque chargement OK, le worker envoie un signal à un service de surveillance externe. Si le signal manque pendant 36 h, ce service alerte l'équipe.
- **Rule:** IF les données ont plus de 36 h au moment de l'envoi, THEN l'e-mail du matin indique la date des données en tête.

### AD-10 — Agents IA de développement : dépôt seulement
- **Binds:** all
- **Prevents:** un agent qui lit les secrets ou modifie la production ; du code livré sans relecture.
- **Rule:** Les agents (Claude Code avec BMAD et OpenSpec) travaillent sur une copie de travail du dépôt et une base de développement locale. Ils n'ont accès ni au `.env` de production ni au serveur.
- **Rule:** Toute modification passe par Git et franchit la colonne Kanban « Spec validée » avant d'être implémentée, puis est relue avant le déploiement.
- **Rule:** `AGENTS.md` reprend les invariants INV-1 à INV-9 et les décisions AD-1 à AD-14.

### AD-11 — Git, tests et sauvegardes avant le premier déploiement
- **Binds:** all
- **Prevents:** un déploiement impossible à reproduire, ou une migration sans retour possible (INV-7).
- **Rule:** Le premier déploiement suppose quatre choses :
  - un dépôt Git dont le `.gitignore` exclut `.env`, `sauvegardes/` et `etl/data/` ;
  - des tests automatisés du chargeur (idempotence) et des routes `/api/v1` ;
  - une sauvegarde `pg_dump` quotidienne, chiffrée et stockée hors du serveur, conservée 30 jours ;
  - une restauration testée une fois.

### AD-12 — L'API de la plateforme est en lecture seule et versionnée
- **Binds:** E02, E03, AD-7
- **Prevents:** des consommateurs (interface, assistant, outils futurs) qui cassent quand une route change.
- **Rule:** Les routes JSON passent sous `/api/v1/...` ; les anciennes routes `/api/...` restent comme alias jusqu'à la fin du pilote.
- **Rule:** L'API ne propose que la méthode GET. Une erreur renvoie le code HTTP adapté et le corps `{"erreur": "<message en français>"}`, comme aujourd'hui.

### AD-13 — Exécution dans les conteneurs : un processus, un cache partagé, l'heure de Paris
- **Binds:** AD-5, AD-6, E01
- **Prevents:** des données en double en mémoire et des recalculs concurrents ; une application qui lit un cache périmé ; un chargement décalé d'une heure ou deux.
- **Rule:** Le dossier de cache `etl/synthese/cache/` (≈ 103 Mo de fichiers `.pkl`, reconstruit par le chargement quotidien) est un **volume Docker partagé** : le worker l'écrit, l'application le lit.
- **Rule:** gunicorn tourne avec **un seul processus et plusieurs fils** (`--workers 1 --threads 4`). Raison : `donnees.py` garde l'historique en mémoire et le recalcule dans un fil de fond ; avec plusieurs processus, chacun chargerait et recalculerait sa propre copie.
- **Rule:** IF on a besoin de plusieurs processus gunicorn un jour, THEN on déplace d'abord ces calculs hors de l'application (table en base ou fichier produit par le worker). On ne se contente pas d'augmenter `--workers`.
- **Rule:** Tous les conteneurs fixent `TZ=Europe/Paris`. Le cron du worker (7 h chaque jour, 8 h le lundi) et la lecture des dates du flux officiel, qui sont en heure de Paris, en dépendent.

### AD-14 — Dimensionnement du serveur, d'après des mesures
- **Binds:** AD-5, OQ-3
- **Prevents:** un serveur trop petit, où le calcul hebdomadaire échoue faute de mémoire ; ou un serveur surdimensionné et payé pour rien.
- **Mesures du 15/12/2026**, sur le Mac de l'équipe, avec les vraies données (10,5 millions de prix) :

| Élément | Pic de mémoire | Durée |
|---|---|---|
| Calcul hebdomadaire des prévisions (notebook exécuté comme par la tâche du lundi) | ≈ 2,0 à 2,1 Go | 30 s (≈ 4 cœurs occupés) |
| Reconstruction quotidienne du cache (`serie_departements`) | ≈ 1,7 Go | 31 s |
| Application Flask (démarrage, puis appel de chaque route) | ≈ 0,3 Go | réponses < 0,02 s, sauf `/api/direct` : 2,6 s |
| PostgreSQL au repos | ≈ 0,1 Go | — |

- **Rule:** Serveur retenu : **8 Go de mémoire, 2 processeurs virtuels, 40 Go de disque**. Le pire moment cumule une tâche lourde (≈ 2,1 Go), l'application (≈ 0,3 Go), PostgreSQL pendant une grosse lecture (≈ 0,3 à 0,5 Go, estimé) et le système (≈ 0,5 Go), soit ≈ 3,5 Go. 4 Go est le strict minimum et ne laisse aucune marge à un historique qui grossit chaque jour.
- **Rule:** Les deux tâches lourdes ne tournent jamais en même temps : le worker les lance l'une après l'autre et prend un verrou (comme `mise_a_jour.py` aujourd'hui).
- **Rule:** IF le pic mémoire d'une tâche dépasse 4 Go, THEN on revoit le calcul (lecture par morceaux, agrégation dans PostgreSQL) avant d'agrandir le serveur. Le worker journalise le pic de chaque tâche pour le suivre.
- **Limites des mesures :** faites sous macOS, et non dans Docker sous Linux. La mémoire de PostgreSQL pendant la grosse lecture est estimée, pas isolée. Le futur `prevision.py` (AD-6) devra être mesuré à nouveau ; il devrait consommer un peu moins que le notebook. À refaire sur le VPS avant la mise en service.

## Consistency conventions

| Sujet | Convention |
|---|---|
| Langue | Code, tables, colonnes et messages en français, en `snake_case` (existant) |
| Dates | Base : `timestamp without time zone`, heure de Paris (le flux officiel l'est déjà). API : ISO 8601 (`2026-12-15`, `2026-12-15T07:00:00`) |
| Prix | `numeric(6,3)` en base, en euros par litre ; affichage `1,968 €` |
| Identifiants | `id_pdv` (station), `carburant_id`, code département sur 2 ou 3 caractères (`2A`, `971`) |
| Erreurs d'API | Code HTTP et `{"erreur": "..."}` |
| Configuration | Variables d'environnement lues dans `etl/.env` : `DATABASE_URL`, `LLM_MODELE`, `ANTHROPIC_API_KEY`, `SMTP_*`, `SURVEILLANCE_URL` |
| Journaux | Module `logging` ; aucun secret ni adresse e-mail dans les journaux |
| Écriture en base | Uniquement par le chargeur et `prevision.py`, en transaction ; jamais depuis l'application web |
| Migrations | Script SQL versionné dans le dépôt, appliqué après `pg_dump` (INV-7) |

## Stack

Versions **relevées dans l'environnement du projet** le 15/12/2026 : c'est la configuration testée. Les composants « à installer » seront épinglés dans l'epic qui les introduit, après vérification de leur version.

| Nom | Version | Origine |
|---|---|---|
| Python | 3.14.3 | `.venv` du projet |
| PostgreSQL | 18.3 | serveur local |
| Flask | 3.1.3 | `.venv` |
| pandas | 3.1.2 | `.venv` |
| NumPy | 2.5.5 | `.venv` |
| psycopg | 3.3.10 | `.venv` |
| scikit-learn | 1.10.0 | `.venv` |
| statsmodels / SciPy | 0.15.0 / 1.18.1 | `.venv` |
| requests | 2.34.2 | `.venv` |
| python-dotenv | 1.2.4 | `.venv` |
| gunicorn, Caddy, Docker Compose, SDK `anthropic` | à installer, versions à vérifier | E01 et E03 |

## Structural seed and operations

**Environnements :**
- **Développement** : le poste de chaque développeur, avec sa base locale limitée à `localhost`.
- **Production** : le VPS (AD-5).
- **Pas d'environnement de recette** pour le pilote : les tests automatisés et une vérification manuelle après déploiement en tiennent lieu.

**Opérations :**

| Sujet | Règle |
|---|---|
| Sauvegardes | `pg_dump` quotidien, chiffré, hors serveur, conservé 30 jours ; restauration testée (AD-11) |
| Surveillance | Signal externe quotidien et alerte à 36 h (AD-9) ; `chargement_log` pour l'historique |
| Disponibilité visée | Pas d'engagement chiffré pour le pilote ; ce qui compte, c'est OKR-1 (fraîcheur) |
| Mises à jour | Système et images Docker mis à jour chaque mois |
| Taille du serveur | 8 Go de mémoire, 2 processeurs virtuels, 40 Go de disque, d'après les mesures (AD-14) |
| Coûts | VPS de cette taille : à chiffrer avec l'hébergeur (OQ-3). Modèle de langage : environ 15 à 20 $/mois estimés, plafonné (AD-8) |
| Panne du serveur | Point unique de panne accepté pour le pilote ; reconstruction depuis la sauvegarde en moins d'une journée (AD-5) |
| Vérifications avant mise en service | Tests automatisés ; gate des nombres de l'assistant (AD-8) ; vérification, **depuis l'extérieur**, qu'aucun port autre que 443 et 22 ne répond ; `docker compose` lancé d'abord sur un poste de l'équipe ; mesure de la mémoire refaite sur le VPS (AD-14) ; heure du conteneur = heure de Paris (AD-13) |

**Arborescence visée (seule la partie nouvelle est détaillée) :**

```text
DataCarbu/
├── AGENTS.md                  règles pour les agents IA (AD-10)
├── docs/architecture/         ce document et le schéma
├── deploiement/               docker-compose.yml, Caddyfile, crontab (E01)
├── etl/
│   ├── charger_carburants.py  chargement idempotent (existe)
│   ├── synthese_lib.py        calculs et modèle (existe)
│   ├── prevision.py           calcul hebdomadaire des prévisions (AD-6)
│   ├── app_flotte/            interface et /api/v1 (existe)
│   ├── assistant/             option AD-7
│   ├── automatisation/        tâches planifiées (existe, macOS)
│   └── tests/                 tests automatisés (AD-11)
└── openspec/                  specs de référence et changements
```

**Données principales** (noms et relations seulement ; le détail des colonnes est dans [schema.sql](../../../etl/schema.sql)) :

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

## Capability map

| Epic | Capacité | Emplacement | Décisions |
|---|---|---|---|
| Préalable | Git, tests | dépôt, `etl/tests/` | AD-11 |
| E01 Fraîcheur surveillée | CAP-1 | `etl/automatisation/`, `deploiement/` | AD-5, AD-6, AD-9, AD-13, AD-14 |
| E02 Recommandation sans station fermée | CAP-2 | `etl/app_flotte/donnees.py` | AD-1, AD-12, INV-4 |
| E03 E-mail du matin | CAP-3 | worker et `etl/assistant/` (option) | AD-7, AD-8, AD-9 |
| E04 Référentiel géographique | CAP-2 | `etl/charger_carburants.py` | AD-2, flux 4 |

## Explicitly deferred decisions

| Décision reportée | Epic ou responsable | Quand y revenir |
|---|---|---|
| Système de comptes (connexion, plusieurs utilisateurs) | Équipe | Arrivée d'un deuxième utilisateur |
| Format exact des réponses de `/api/v1` | E02 (arch-epic) | Au début de E02 |
| Schéma de la table de cache de géocodage | E04 | Au début de E04 |
| Contenu et gabarit de l'e-mail | E03 | Après l'entretien avec le pilote (OQ-1) |
| Base managée, haute disponibilité | Équipe | Deuxième client, ou engagement de disponibilité |
| Partitionnement de `prix_carburant` par année | Équipe | Au-delà d'environ 50 millions de lignes, ou si les requêtes ralentissent |

## Open questions

| Id | Question | Qui répond | Pour quel epic |
|---|---|---|---|
| OQ-3 | Quel hébergeur de VPS en France, pour quel budget ? (repris du PRD) | Équipe | E01 |
| OQ-2 | Quel service d'envoi d'e-mails ? (repris du PRD) | E03 | E03 |
| OQ-6 | Le modèle de langage entre-t-il dans la v1, ou l'e-mail reste-t-il un gabarit fixe ? | Équipe et gestionnaire pilote | E03 |
| OQ-7 | Quel modèle Claude, après mesure de la qualité et du coût sur 20 consignes ? | Équipe | E03 |
| OQ-8 | Quel service de surveillance externe ? | Équipe | E01 |
