---
title: "DataCarbu — Product Brief"
template: brief
label: "Product Brief"
version: 1.4.0
status: draft
created: 2026-12-15
updated: 2026-12-15
sources: [_bmad-output/brainstorm-datacarbu-flotte/brainstorm-datacarbu-flotte.md, etl/README.md, etl/statistiques/rapport_statistiques.md]
---

<!-- VERSION FIGÉE : sortie de l'agent analyste (Mary) en mode « fast », avant toute relecture humaine. Ne pas modifier. -->

# DataCarbu — Product Brief

## Executive summary

DataCarbu aide les gestionnaires de flotte à réduire leur facture de carburant. L'outil collecte chaque jour les prix officiels des 15 000 stations françaises, les analyse et transforme ces données en une consigne simple : où et quand faire le plein.

Une flotte type économise environ 3 300 € par an en suivant les consignes de DataCarbu. Contrairement aux comparateurs grand public, DataCarbu prévoit l'évolution des prix à 7 jours et raisonne à l'échelle d'une flotte, pas d'un automobiliste.

La v1 livre une application web avec la consigne du jour par département, des alertes de prix, un rapport mensuel pour la direction et un calcul d'économie par véhicule.

## Problem

Le carburant représente 25 à 30 % du coût total d'un véhicule de flotte [ASSUMPTION: ordre de grandeur courant, non sourcé]. Les chauffeurs font le plein là où c'est pratique, souvent sur autoroute, où le gazole coûte en moyenne 15 centimes de plus par litre. Les gestionnaires n'ont ni le temps ni les outils pour suivre 15 000 stations dont les prix changent plusieurs fois par semaine.

Les comparateurs existants (prix-carburants.gouv.fr, applications grand public) donnent un prix à un instant donné mais aucune consigne adaptée à une flotte, aucune prévision et aucun suivi de l'économie réalisée.

## Solution

Une application web, consultable sur ordinateur et sur mobile, qui :

- affiche chaque matin le prix cible du jour et les stations recommandées par département ;
- prévoit l'évolution des prix à 7 jours et conseille d'acheter maintenant ou d'attendre ;
- envoie des alertes quand le prix dépasse un seuil défini par le gestionnaire ;
- calcule l'économie réalisée par véhicule et produit un rapport mensuel pour la direction.

Les données se mettent à jour automatiquement chaque jour à partir de la source officielle.

## What makes it different

- **Prévision** : un modèle qui bat la référence naïve (erreur moyenne de 2,18 c€/L contre 2,50).
- **Pensé flotte** : consignes par dépôt et calcul d'économie à l'échelle de la flotte.
- **Données officielles complètes** : historique de 10,5 millions de prix, mis à jour quotidiennement.
- **Accessible** : interface sobre, lisible, conforme aux bonnes pratiques d'accessibilité.

## Who it serves

**Utilisateur principal : le gestionnaire de flotte** d'une PME de transport ou de services (20 à 200 véhicules) [ASSUMPTION: taille de flotte cible]. Il veut réduire le budget carburant sans complexifier le travail des chauffeurs. Pour lui, réussir, c'est présenter chaque mois à sa direction une économie chiffrée.

**Utilisateurs secondaires :** les chauffeurs, qui reçoivent la consigne ; la direction financière, qui lit le rapport mensuel.

## Success criteria

- 10 % d'économie sur le budget carburant après 3 mois [ASSUMPTION: objectif].
- 80 % des pleins réalisés dans une station recommandée [ASSUMPTION: objectif].
- Le gestionnaire consulte la consigne au moins 4 jours sur 5.
- Prévision avec une erreur moyenne inférieure à 2,5 c€/L.

## Scope

**Dans la v1 :** consigne du jour par département, prévision à 7 jours, alertes de seuil par e-mail, calculateur d'économie, rapport mensuel PDF, mise à jour quotidienne automatique, intégration des API Géo et Adresse.

**Hors v1 :** recommandation sur itinéraire, rapprochement avec les cartes carburant, gestion multi-flottes, véhicules électriques.

## Vision

DataCarbu devient la référence du pilotage carburant pour les flottes françaises : intégré aux logiciels de tournées et aux cartes carburant, il optimise automatiquement chaque plein et s'étend à la recharge électrique.
