---
title: "DataCarbu — PRD : consigne carburant fiable pour le gestionnaire de flotte"
template: prd
label: "Initiative PRD"
version: 1.5.0
status: draft
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/2-version-revue/brief-datacarbu.md, etl/README.md, etl/app_flotte/, etl/charger_carburants.py, etl/automatisation/]
---

<!-- VERSION FIGÉE : sortie de l'agent chef de produit (John) en mode « fast », avant toute relecture humaine. Ne pas modifier. -->

# DataCarbu — PRD : consigne carburant fiable pour le gestionnaire de flotte

## Table of Contents

- [Problem and users](#problem-and-users)
- [OKRs](#okrs)
- [Scope and non-goals](#scope-and-non-goals)
- [Invariants](#invariants)
- [Shared nouns and seams](#shared-nouns-and-seams)
- [Journeys](#journeys)
- [Capabilities Matrix](#capabilities-matrix)
- [Epic map](#epic-map)
- [Deferred decisions and risks](#deferred-decisions-and-risks)

## Problem and users

Lecteurs : l'équipe DataCarbu et les agents de code. Entrée : le product brief relu ([brief-datacarbu.md](../2-version-revue/brief-datacarbu.md)).

Changement d'un produit existant : chargement quotidien des prix officiels dans PostgreSQL, notebook de prévision, application Flask. Le gestionnaire de flotte ne peut pas suivre environ 9 400 stations actives dont les prix changent environ 3 fois par semaine. Il a besoin d'une consigne fiable : où faire le plein, et quand, si la prévision le justifie. Non-utilisateurs en v1 : les chauffeurs.

## OKRs

**O1 — Une consigne à laquelle le gestionnaire peut se fier.**

| Id | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production | Epics |
|---|---|---|---|---|---|---|---|
| OKR-1 | Part des stations recommandées avec un prix de moins de 14 jours et non fermées | inconnu | 95 % | 99 % | 100 % | contrôle à chaque génération | E02 |
| OKR-2 | Jours avec des données de moins de 36 h | inconnu | 90 % | 97 % | 100 % | `chargement_log`, lecture hebdomadaire | E01 |
| OKR-3 | Erreur moyenne de prévision vs référence | 2,18 vs 2,50 c€/L | ≤ référence | −10 % | −20 % | recalcul hebdomadaire | E04 |

**O2 — Le gestionnaire utilise la consigne.**

| Id | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production | Epics |
|---|---|---|---|---|---|---|---|
| OKR-4 | E-mails du matin ouverts | 0 | 50 % | 70 % | 90 % | suivi d'ouverture des e-mails | E03 |
| OKR-5 | Économie estimée affichée par flotte | ~3 300 €/an (simulation) | 2 000 € | 3 300 € | 5 000 € | calculateur | E03 |

[ASSUMPTION : toutes les bandes sont des propositions de l'agent, non validées par l'équipe.]

Contre-indicateur : nombre d'alertes envoyées par semaine (garde OKR-4 honnête : pas de spam).

## Scope and non-goals

**Maintenant :** Git et tests ; fiabilité de la consigne ; API Géo / Adresse ; alerte de chargement ; e-mail du matin ; affichage des hypothèses d'économie.
**Plus tard :** rapport mensuel direction (après le pilote) ; itinéraire ; filtre poids lourds ; hébergement serveur (quand un utilisateur externe arrive).
**Jamais :** application grand public ; collecte de données nominatives des chauffeurs.

| Reste identique | Change | Ajouté | Ne doit pas changer |
|---|---|---|---|
| Format du flux officiel, schéma des prix | Liste « moins chères » (fermetures exclues) | E-mail du matin, alerte de chargement | Idempotence du chargement ; charte graphique |

## Invariants

- **INV-1 — Chargement idempotent :** The loader shall produce the same database state when the same file is loaded twice.
- **INV-2 — Prix recommandé récent :** IF a station price is older than 14 days, THEN the recommendation service shall exclude the station.
- **INV-3 — Prix plausible :** IF a price is outside 0.30–4.00 €, THEN the recommendation service shall exclude the price.
- **INV-4 — Secrets hors code :** The project shall keep database credentials outside versioned files.
- **INV-5 — Prévision honnête :** IF the forecast change is smaller than the validation MAE, THEN the app shall show no timing advice.
- **INV-6 — Accessibilité :** The app shall respect the DataCarbu graphic charter.

## Shared nouns and seams

| Nom | Ce que c'est | États | Enregistré dans |
|---|---|---|---|
| Station | point de vente | active, fermée temporairement, fermée définitivement | `station`, `fermeture` |
| Prix | prix d'un carburant à une date | récent, ancien, implausible | `prix_carburant` |
| Prévision | prix prévu à 7 jours | retenue, non retenue | `prevision_prix` |
| Chargement | import d'un fichier | OK, IGNORE, ERREUR, REJETE | `chargement_log` |
| Consigne | recommandation du jour par département | générée, envoyée | à créer |
| Commune | commune INSEE | rattachée, introuvable | `commune` |

Interfaces externes : flux XML et API officielle des prix (État), API Géo, API Adresse, Brent (source du notebook), serveur d'e-mail [ASSUMPTION : SMTP à choisir].

## Journeys

**UJ-1 — Claire, gestionnaire de flotte, le matin.** Elle ouvre l'e-mail du jour (E03) → lit les 5 stations recommandées pour son département (E02) → voit s'il faut avancer un plein (E04) → transmet la consigne aux chauffeurs.

**UJ-2 — L'équipe DataCarbu, quand le chargement échoue.** Le chargement quotidien n'a rien produit (E01) → une alerte part → l'équipe relance → la consigne affiche la date des données.

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| CAP-1 | Données fiables et à jour | E01 | OKR-2 |
| CAP-2 | Recommandation de stations | E02 | OKR-1 |
| CAP-3 | Diffusion de la consigne | E03 | OKR-4, OKR-5 |
| CAP-4 | Prévision utile | E04 | OKR-3 |

## Epic map

### E01: Socle fiable
CAP-1. Git, tests automatisés, intégration API Géo / Adresse, alerte de chargement. Vérifiable : une alerte part quand on simule un échec. OKR-2.
Saved for this epic: rattacher 9 stations sans commune ; géocoder 69 stations ; alerte après 36 h.

### E02: Recommandation fiable
CAP-2. Exclure les stations fermées, dater chaque prix. Vérifiable : aucune station fermée dans la liste. OKR-1. Dépend de E01.

### E03: E-mail du matin
CAP-3. Récapitulatif quotidien par département de dépôt avec hypothèses d'économie. Vérifiable : un e-mail reçu chaque matin à 7 h 30. OKR-4, OKR-5. Dépend de E02.

### E04: Prévision utile
CAP-4. Afficher la consigne de moment selon INV-5. OKR-3.

**Premier epic : E01**, car il conditionne tout le reste.

## Deferred decisions and risks

| Id | Question | Qui décide | Quand |
|---|---|---|---|
| OQ-1 | Utilisateur réel à interroger | Équipe | avant E03 |
| OQ-2 | Service d'envoi d'e-mails | E03 | début E03 |
| OQ-3 | Hébergement | Équipe | avant ouverture externe |

Risques : le Mac éteint empêche la mise à jour quotidienne (mitigation : alerte E01) ; les API publiques changent (mitigation : repli sur le flux XML).
