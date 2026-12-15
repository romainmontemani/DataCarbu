---
title: "DataCarbu — Product Brief"
template: brief
label: "Product Brief"
version: 1.4.0
status: draft
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/brainstorm-datacarbu-flotte/brainstorm-datacarbu-flotte.md, etl/README.md, etl/statistiques/rapport_statistiques.md, etl/notebook_synthese.ipynb, base DataCarbu (requêtes du 15/12/2026)]
proposition_ia: ../1-proposition-ia/brief-datacarbu.proposition-ia.md
journal: ../journal-de-revue.md
---

<!-- Version relue et corrigée. Les écarts avec la proposition de l'IA et leurs raisons sont dans journal-de-revue.md (B-1 à B-14). Statut « draft » : bloqué par la question ouverte Q-1 (aucun utilisateur réel interrogé). -->

# DataCarbu — Product Brief

## Executive summary

DataCarbu aide un gestionnaire de flotte à payer son carburant moins cher. L'outil charge chaque jour les prix officiels des stations françaises, environ 9 400 stations actives, et les transforme en une consigne simple : **dans quelle station faire le plein**. Il indique aussi quand une hausse ou une baisse est assez nette pour justifier d'avancer ou de retarder un plein.

Le levier principal est le lieu du plein, pas le moment. Selon nos analyses, éviter l'autoroute économise environ 15 c€/L. Choisir la station la moins chère dans un rayon de 5 km économise 7,5 c€/L en médiane. Le jour de la semaine n'a presque aucun effet. Pour une flotte simulée de 20 utilitaires, l'économie possible est d'environ 3 300 € par an, soit environ 3,5 % du budget carburant. Ce chiffre reste une **estimation à confirmer** sur une flotte réelle.

La v1 rend la consigne **fiable** (prix récents, plausibles et datés) et la **pousse** chaque matin au gestionnaire par e-mail. Elle montre aussi les hypothèses du calcul d'économie et les laisse modifier. Avant d'ajouter des fonctions, le projet passe sous Git et reçoit des tests automatisés, condition pour développer sereinement avec des agents IA.

## Problem

Un gestionnaire de flotte ne peut pas suivre lui-même les prix : environ 9 400 stations publient un prix sur 14 jours, et chacune change son prix de gazole environ 3 fois par semaine (base DataCarbu, 90 derniers jours). Les chauffeurs font donc le plein là où c'est pratique, y compris sur autoroute. Le gazole y coûte environ 15 c€/L de plus que sur route : c'est l'écart médian entre les deux groupes de stations, significatif selon le rapport statistique.

Les sites publics, dont prix-carburants.gouv.fr, donnent les prix du moment station par station. [À VÉRIFIER : nous n'avons pas étudié les outils des émetteurs de cartes carburant ni les logiciels de gestion de flotte, qui proposent peut-être déjà ce service.]

## Solution

Une application web (ordinateur et mobile), déjà en partie construite avec Flask, qui :

- donne chaque matin, pour le département du dépôt, le prix de référence du jour et les stations les moins chères dont le prix est **récent** (moins de 14 jours) et **plausible** ;
- signale une hausse ou une baisse prévue seulement si elle dépasse l'erreur habituelle du modèle. Sinon, elle affiche « pas de consigne de moment » ;
- envoie ce récapitulatif chaque matin par e-mail au gestionnaire ;
- calcule l'économie possible à partir des hypothèses du gestionnaire : nombre de véhicules, kilométrage, consommation (calculateur **déjà présent** dans l'application) ;
- affiche la date de mise à jour des données et alerte l'équipe si le chargement quotidien échoue.

## What makes it different

- **Une consigne, pas un tableau de prix** : l'outil dit où aller et le justifie en une phrase.
- **Une prévision honnête** : le modèle n'est utilisé que là où il bat la référence « prix inchangé ». Toutes carburants confondus, son erreur moyenne est de 2,18 c€/L contre 2,50 pour la référence. Pour l'E85 et le GPLc, on garde la référence. L'outil ne parle du moment que lorsque la variation prévue dépasse cette erreur.
- **Des hypothèses visibles** : l'économie annoncée est toujours accompagnée de son calcul.

[À VÉRIFIER : ce qui nous distingue des outils des cartes carburant. Voir Q-3.]

## Who it serves

**Utilisateur principal : un gestionnaire de flotte** d'entreprise qui fait le plein sur le réseau public. [ASSUMPTION : persona non validé. Aucun gestionnaire de flotte n'a encore été interrogé (Q-1). La taille de flotte visée n'est pas fixée ; la simulation utilise 20 utilitaires (Q-2).] Il veut une consigne fiable en moins d'une minute le matin, et un chiffre qu'il peut défendre devant sa direction.

**Utilisateurs secondaires :** la direction, qui lit l'économie estimée ; l'équipe DataCarbu, qui doit savoir immédiatement si les données ne sont plus à jour.

Les chauffeurs ne sont pas des utilisateurs directs en v1 : le gestionnaire leur transmet la consigne.

## Success criteria

Chaque critère indique comment il est mesuré.

- **Fiabilité** : 100 % des stations recommandées ont un prix de moins de 14 jours et ne sont pas fermées. Mesure : contrôle automatique à chaque génération de la consigne.
- **Fraîcheur** : les données ont moins de 36 h, 7 jours sur 7. Mesure : journal de chargement et alerte.
- **Prévision** : l'erreur moyenne reste inférieure à celle de la référence pour chaque carburant où le modèle est retenu. Mesure : recalcul hebdomadaire.
- **Usage et valeur** : objectifs à fixer avec le premier gestionnaire pilote (Q-1). Faute de données sur les pleins réels, l'économie *réalisée* ne peut pas encore être mesurée ; seule l'économie *possible* est estimée.

## Scope

**Dans la v1 :**
1. Mise sous Git et tests automatisés du chargement et de l'application.
2. Fiabilité de la consigne : la règle « prix de moins de 14 jours, entre 0,3 et 4 € » **existe déjà** ; reste à exclure les stations fermées et à dater chaque prix affiché.
3. Intégration des API Géo et Adresse au chargement : rattacher les 9 stations sans commune et géocoder les 69 sans coordonnées.
4. Alerte en cas d'échec du chargement quotidien.
5. Consigne du jour par département de dépôt et e-mail du matin.
6. Calcul d'économie : le calculateur existe ; reste à afficher les hypothèses dans l'e-mail et pour la direction.

**Hors v1 :** rapport mensuel pour la direction (après le pilote), recommandation sur itinéraire, filtre poids lourds, rapprochement avec les cartes carburant, multi-flottes, véhicules électriques, hébergement sur serveur. La v1 tourne sur le poste actuel ; voir Q-4.

## Vision

Si le pilote confirme l'intérêt, DataCarbu peut mesurer l'économie réelle en croisant les relevés des cartes carburant avec les prix publics, puis proposer des stations sur l'itinéraire des tournées.

## Open questions

| Id | Question | Responsable | Quand y revenir |
|---|---|---|---|
| Q-1 | Qui est l'utilisateur réel ? Interroger au moins un gestionnaire de flotte. | Équipe DataCarbu | Avant de figer le PRD |
| Q-2 | Quelle taille de flotte et quel type de véhicules vise-t-on ? | Équipe DataCarbu | Avec Q-1 |
| Q-3 | Que proposent déjà les cartes carburant et les logiciels de flotte ? | Analyste (recherche) | Avant de fixer la différenciation |
| Q-4 | Où l'application est-elle hébergée, avec quel budget ? | Équipe DataCarbu | Avant toute ouverture à un utilisateur externe |
