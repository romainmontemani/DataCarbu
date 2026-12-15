---
title: "Intention issue du brainstorming : DataCarbu pour le gestionnaire de flotte"
source: ideas.md
mode: autonomous
status: final
created: 2026-12-15
---

# Intention issue du brainstorming

**Sujet.** Que doit devenir DataCarbu pour un gestionnaire de flotte ?
**Séance.** Mode « Idéer pour moi » (toutes les idées viennent de l'IA). 4 techniques : Job to Be Done, Build on What Works, Worst Possible Idea, SCAMPER. 95 idées et 6 questions ouvertes ; journal complet : [ideas.md](ideas.md).

## Fil rouge

DataCarbu a déjà les données (10,5 M de prix depuis 2025, mise à jour quotidienne) et les analyses (statistiques, prévision à 7 jours meilleure que la référence naïve). Il manque deux choses :

- **la confiance** : des prix recommandés fiables et datés, et une économie prouvée ;
- **la consigne** : une recommandation actionnable (où et quand faire le plein), envoyée au gestionnaire plutôt que cherchée par lui.

## Besoin principal (Job to Be Done)

« Dépenser moins en carburant sans que mes chauffeurs perdent du temps. »

## Priorités retenues (MoSCoW)

| Priorité | Contenu |
|---|---|
| Must | Fiabilité des prix recommandés (fraîcheur 14 jours, plausibilité, stations fermées exclues, date visible) |
| Must | Projet sous Git et tests automatisés minimaux avant tout développement avec des agents IA |
| Must | Intégration API Géo / Adresse au chargement (9 stations sans commune, 69 sans coordonnées) |
| Must | Alerte si le chargement quotidien n'a rien produit depuis 36 h |
| Should | Consigne du jour par département de dépôt et récapitulatif quotidien par e-mail |
| Should | Économie nette avec hypothèses visibles et modifiables |
| Should | Rapport mensuel pour la direction |
| Could | Recommandation sur itinéraire, filtre poids lourds, carte des départements |
| Won't (cette fois) | Multi-flottes, rapprochement cartes carburant, électrique, revente d'un indice |

## Questions ouvertes

1. Qui est l'utilisateur réel ? Aucun gestionnaire de flotte n'a été interrogé.
2. Quelle taille de flotte vise-t-on ?
3. Les cartes carburant limitent-elles le choix des stations ?
4. Quel hébergement et quel budget pour un serveur ?
5. Sur quelles hypothèses repose l'économie annoncée de 3 300 €/an ?

**Décision de séance :** valider le besoin auprès d'au moins un gestionnaire de flotte réel avant de figer le PRD.
