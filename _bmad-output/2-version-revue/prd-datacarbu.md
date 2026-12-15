---
title: "DataCarbu — PRD : consigne carburant fiable pour le gestionnaire de flotte"
template: prd
label: "Initiative PRD"
version: 1.5.0
status: draft
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/2-version-revue/brief-datacarbu.md, etl/README.md, etl/app_flotte/donnees.py, etl/app_flotte/static/app.js, etl/charger_carburants.py, etl/synthese_lib.py, etl/automatisation/mise_a_jour.py, base DataCarbu (requêtes du 15/12/2026)]
proposition_ia: ../1-proposition-ia/prd-datacarbu.proposition-ia.md
journal: ../journal-de-revue.md
---

<!-- Version relue et corrigée (P-1 à P-17 dans journal-de-revue.md). Statut « draft » : bloqué par OQ-1 (aucun utilisateur réel interrogé) ; les bandes des OKR restent à valider par l'équipe. -->

# DataCarbu — PRD : consigne carburant fiable pour le gestionnaire de flotte

## Table of Contents

- [Problem and users](#problem-and-users) — pour qui, pourquoi maintenant
- [OKRs](#okrs) — comment juger la livraison
- [Scope and non-goals](#scope-and-non-goals) — dedans, plus tard, jamais ; ce qui ne doit pas changer
- [Invariants](#invariants) — règles que tout epic respecte
- [Shared nouns and seams](#shared-nouns-and-seams) — vocabulaire commun et systèmes externes
- [Journeys](#journeys) — parcours du gestionnaire et de l'équipe
- [Capabilities Matrix](#capabilities-matrix) — capacités, epics, OKR
- [Epic map](#epic-map) — découpage et premier epic
- [Deferred decisions and risks](#deferred-decisions-and-risks) — questions ouvertes et risques

## Problem and users

**Lecteurs :** l'équipe DataCarbu et les agents de code. **Entrée :** le [product brief relu](brief-datacarbu.md).

**Produit existant.** Le chargement quotidien des prix officiels dans PostgreSQL, les prévisions hebdomadaires et l'application Flask fonctionnent déjà. Ce PRD décrit un **changement**. L'application applique déjà trois règles :
- elle ne recommande que des prix de moins de 14 jours, compris entre 0,30 et 4,00 € ;
- elle propose un calculateur d'économie ;
- elle ne conseille d'avancer ou de retarder un plein que si la variation prévue dépasse l'erreur du modèle.

**Problème.** Le gestionnaire de flotte ne peut pas suivre les quelque 9 400 stations actives, dont le prix du gazole change environ 3 fois par semaine. Deux défauts empêchent aujourd'hui de lui confier la consigne :
- **Confiance.** 26 stations qui ont publié un prix depuis 14 jours sont pourtant enregistrées comme fermées définitivement, et la liste des moins chères ne les exclut pas. Personne n'est prévenu si les données cessent d'être mises à jour.
- **Accès.** Le gestionnaire doit ouvrir le site sur le poste où il tourne ; la consigne ne vient pas à lui.

**Utilisateurs.** Un gestionnaire de flotte qui fait le plein sur le réseau public [ASSUMPTION : persona non validé, OQ-1], et l'équipe DataCarbu, qui exploite les données. Les chauffeurs ne sont pas utilisateurs directs : le gestionnaire leur transmet la consigne.

## OKRs

**O1 — Une consigne à laquelle le gestionnaire peut se fier.**

| Id | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production | Epics |
|---|---|---|---|---|---|---|---|
| OKR-1 | Jours où les données ont moins de 36 h au moment de l'envoi de la consigne | pas encore de mesure (automatisation installée le 15/12/2026) | 90 % | 97 % | 100 % | `chargement_log`, lu chaque lundi | E01 |
| OKR-2 | Gain d'erreur du modèle retenu par rapport à « prix inchangé », pour chaque carburant où il est retenu | 2,18 contre 2,50 c€/L tous carburants confondus (−13 %) ; gazole : 4,06 c€/L | gain ≥ 0 pour chaque carburant retenu | gain global ≥ 13 % (maintenu) | gain global ≥ 20 % | recalcul hebdomadaire (`prevision_prix.mae_validation`) | aucun epic de cette initiative (suivi seulement) |

**O2 — La consigne sert réellement au gestionnaire pilote.**

| Id | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production | Epics |
|---|---|---|---|---|---|---|---|
| OKR-3 | Matins où le gestionnaire pilote déclare avoir utilisé la consigne, sur 4 semaines | 0 (pas de pilote) | 2 sur 5 | 3 sur 5 | 5 sur 5 | entretien à la 4e semaine | E03 |

[ASSUMPTION : les bandes de OKR-1 et OKR-3 sont des propositions, à valider par l'équipe. OKR-3 suppose qu'un gestionnaire pilote a été trouvé (OQ-1).]

**Contre-indicateurs :**
- Nombre de messages envoyés au gestionnaire par semaine. Il garde OKR-3 honnête : au plus un e-mail par jour, et aucune alerte « données » ne lui est adressée.
- Nombre de recommandations retirées par les nouvelles exclusions. Il garde O1 honnête : si trop de stations disparaissent, la règle est trop stricte.

## Scope and non-goals

**Préalable (avant tout epic, pas un epic) :** mettre le projet sous Git avec un `.gitignore` qui exclut `.env` et `sauvegardes/`, et ajouter des tests automatisés minimaux du chargement et des routes Flask.

**Maintenant :** fraîcheur des données surveillée ; recommandation sans station fermée et datée ; e-mail du matin au gestionnaire pilote ; référentiel géographique complété par l'API Géo et l'API Adresse.

**Plus tard :**
- rapport mensuel pour la direction, si le pilote le demande ;
- itinéraires et filtre poids lourds, si le pilote le demande ;
- hébergement sur serveur, dès qu'un deuxième utilisateur ou un utilisateur externe arrive (OQ-3) ;
- mesure de l'économie réelle, si des relevés de cartes carburant sont disponibles (OQ-4).

**Jamais :** application grand public ; collecte de données nominatives des chauffeurs ; traceur d'ouverture dans les e-mails.

| Reste identique | Change | Ajouté | Ne doit pas changer |
|---|---|---|---|
| Flux officiel, tables `prix_carburant`, `prevision_prix` | Liste « Les moins chères maintenant » : stations fermées exclues, date du prix affichée | Contrôle de fraîcheur, e-mail du matin, rattachement géographique | Idempotence du chargement ; règles 14 jours et 0,30-4,00 € ; seuil « erreur du modèle » du conseil de moment ; charte graphique |

## Invariants

- **INV-1 — Chargement idempotent :** Le chargeur doit produire le même état de la base quand il charge deux fois le même fichier.
- **INV-2 — Prix récent :** SI le prix d'une station date de plus de 14 jours, ALORS le service de recommandation doit exclure ce prix.
- **INV-3 — Prix plausible :** SI un prix sort de l'intervalle 0,30-4,00 €, ALORS le service de recommandation doit exclure ce prix.
- **INV-4 — Station fermée exclue :** SI une station a une fermeture définitive commencée, ou une fermeture temporaire en cours, ALORS le service de recommandation doit exclure cette station.
- **INV-5 — Conseil de moment honnête :** SI la variation prévue est inférieure à l'erreur de validation du modèle, ALORS l'application doit afficher « stable » sans conseil d'achat.
- **INV-6 — Secrets hors du dépôt :** Le dépôt Git ne doit contenir aucun mot de passe ni le fichier `.env`.
- **INV-7 — Migration sûre :** SI un changement modifie le schéma de la base, ALORS l'équipe doit faire une sauvegarde `pg_dump` avant d'appliquer la migration.
- **INV-8 — État lisible sans couleur :** SI l'application affiche un état (hausse, baisse, stable, rupture), ALORS l'application doit l'afficher avec un mot et un pictogramme.
- **INV-9 — Date visible :** L'application et l'e-mail doivent afficher la date des données utilisées.

## Shared nouns and seams

| Nom | Ce que c'est | États | Enregistré dans |
|---|---|---|---|
| Station | point de vente, identifié par `id_pdv` | ouverte ; fermée temporairement (`T`) ; fermée définitivement (`D`) | `station`, `fermeture` |
| Prix | prix d'un carburant dans une station à une date | récent (≤ 14 jours) ; ancien ; hors intervalle | `prix_carburant` |
| Rupture | carburant indisponible dans une station | en cours ; terminée | `rupture` |
| Prévision | prix prévu à 7 jours par carburant et zone | retenue ; non retenue | `prevision_prix` |
| Chargement | import d'un fichier officiel | OK ; IGNORE ; ERREUR ; REJETE | `chargement_log` |
| Commune | commune INSEE d'une station | rattachée ; introuvable | `commune`, `station.id_commune` |
| Département du dépôt | zone pour laquelle le gestionnaire reçoit la consigne | choisi ; non choisi | à créer (E03) |
| Consigne du jour | stations recommandées et conseil de moment pour un département et un carburant | calculée ; envoyée | calculée à la demande (pas de table) |

```mermaid
flowchart LR
  ETAT["Flux XML et API officielle<br>des prix (État)"] -->|prix, ruptures, fermetures| CH[Chargeur DataCarbu]
  GEO[API Géo] -->|communes| CH
  ADR[API Adresse] -->|coordonnées| CH
  CH --> DB[(PostgreSQL DataCarbu)]
  FRED["FRED (Brent, euro/dollar)"] -->|cours| PREV[Recalcul hebdomadaire des prévisions]
  DB --> PREV --> DB
  DB --> APP[Application Flask]
  ETAT -->|prix instantanés| APP
  APP -->|e-mail du matin| SMTP["Service d'e-mail (OQ-2)"] --> G[Gestionnaire pilote]
```

Les systèmes externes appartiennent à des tiers : l'État (data.economie.gouv.fr), l'IGN et Etalab (API Géo et Adresse), la Réserve fédérale de Saint-Louis (FRED). DataCarbu ne maîtrise ni leur format ni leur disponibilité.

## Journeys

**UJ-1 — Le gestionnaire pilote, le matin** [ASSUMPTION : déroulé à confirmer avec lui, OQ-1]
1. Il reçoit l'e-mail du jour pour le département de son dépôt (E03).
2. Il lit les stations recommandées, toutes ouvertes et avec un prix daté (E02).
3. Il voit si la semaine justifie d'avancer ou de retarder les gros pleins (existant, INV-5).
4. Il transmet la consigne aux chauffeurs, en dehors de DataCarbu.

**UJ-2 — L'équipe DataCarbu, quand les données ne sont plus à jour**
1. Le contrôle de fraîcheur constate que le dernier chargement OK date de plus de 36 h (E01).
2. L'équipe reçoit l'alerte ; l'e-mail du gestionnaire n'est pas envoyé, ou part avec la mention « données du … ».
3. L'équipe relance le chargement.

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| CAP-1 | Fraîcheur des données garantie | E01 | OKR-1 |
| CAP-2 | Recommandation de stations fiable | E02, E04 | O1 (INV-2 à INV-4) |
| CAP-3 | Diffusion de la consigne | E03 | OKR-3 |
| CAP-4 | Prévision utile | existant (aucun epic) | OKR-2 |

## Epic map

### E01: Fraîcheur des données surveillée
CAP-1. Un contrôle indépendant du chargement vérifie chaque jour la date du dernier chargement OK et alerte l'équipe. Vérifiable : en simulant un chargement vieux de 37 h, l'alerte part. OKR-1. Prérequis : Git et tests.
Saved for this epic: le contrôle doit pouvoir alerter même si le poste qui charge les données est éteint (voir risque R-1).

### E02: Recommandation sans station fermée
CAP-2. La liste des moins chères exclut les stations fermées (INV-4) et affiche la date de chaque prix (INV-9). Vérifiable : aucune des 26 stations actives marquées fermées définitivement n'apparaît. Sert O1.
Saved for this epic: la règle d'exclusion se teste sur un jeu de données figé.

### E03: E-mail du matin
CAP-3. Chaque matin, le gestionnaire pilote reçoit la consigne de son département. Vérifiable : 5 jours ouvrés de suite, l'e-mail arrive après le chargement quotidien. OKR-3. Dépend de E01 (pas d'envoi sur données périmées) et de E02.
Saved for this epic: rappeler dans l'e-mail les hypothèses du calcul d'économie ; un seul e-mail par jour.

### E04: Référentiel géographique complet
CAP-2. Le chargeur rattache les stations à leur commune (API Géo) et géocode celles qui n'ont pas de coordonnées (API Adresse, avec cache). Vérifiable : 0 station sans commune et 0 sans coordonnées, hors adresses introuvables listées. Améliore la recherche par secteur de 5 km.
Saved for this epic: 9 stations sans commune et 69 sans coordonnées au 15/12/2026 ; c'est la tâche mise en pause en décembre.

**Premier epic proposé : E02.** Il corrige un défaut mesuré : 26 stations fermées peuvent être recommandées. C'est un petit changement, et le pilote OpenSpec peut porter dessus. [ASSUMPTION : choix à confirmer par l'équipe ; l'IA avait proposé E01.]

## Deferred decisions and risks

| Id | Question | Qui décide | Quand |
|---|---|---|---|
| OQ-1 | Quel gestionnaire de flotte réel servira de pilote ? Valider avec lui le persona, UJ-1 et OKR-3. | Équipe DataCarbu | Avant E03 |
| OQ-2 | Quel service d'envoi d'e-mails, avec quel compte ? | Epic E03 | Au début de E03 |
| OQ-3 | Où héberger l'application et les tâches planifiées (poste actuel ou serveur) ? | Équipe DataCarbu | Avant E03, ou avant tout deuxième utilisateur |
| OQ-4 | Peut-on obtenir des relevés de cartes carburant pour mesurer l'économie réelle ? | Équipe et gestionnaire pilote | Après 4 semaines de pilote |
| OQ-5 | Que proposent déjà les cartes carburant et les logiciels de flotte ? | Analyste (recherche) | Avant d'élargir au-delà du pilote |

| Id | Risque | Ce qui est fait |
|---|---|---|
| R-1 | Le chargement et l'e-mail tournent sur un Mac : s'il est éteint, rien ne part, **pas même l'alerte**. | E01 doit prévoir un contrôle externe, par exemple un service de surveillance qui alerte en l'absence de signal. OQ-3 tranche l'hébergement. |
| R-2 | Une API publique change de format. | Le flux XML officiel reste la source de repli ; les tests du préalable détectent la rupture. |
| R-3 | Le modèle ne voit pas venir les retournements brusques (mars et novembre 2026). | INV-5 limite le conseil de moment ; OKR-2 est suivi chaque semaine. |
| R-4 | L'adresse e-mail du gestionnaire est une donnée personnelle. | Une seule adresse, stockée hors du dépôt (INV-6), supprimée à la fin du pilote si demandé. |
