# Comparaison API publiques ↔ base DataCarbu

Généré le 15/12/2026 à 09:50 par `etl/explorer_api.py`. Base comparée : export CSV de la base. Le détail de chaque écart est dans les CSV du même dossier.

## 1. API Prix des carburants (flux instantané v2)

### Format

| Sujet | API | Notre base |
|---|---|---|
| Structure | 1 ligne par station, **1 colonne par carburant** (`gazole_prix`, `gazole_maj`…) + copies JSON brutes du XML (`prix`, `rupture`, `horaires`, `services`) | 1 ligne par relevé (`prix_carburant`) |
| Coordonnées | `latitude`/`longitude` en **texte ×100 000** (comme le XML) + `geom` en degrés décimaux | degrés décimaux |
| Dates | `2026-12-15T04:52:04+00:00` dans les colonnes typées, alors que le relevé brut indique `2026-12-15 04:52:04` : l'heure de Paris est **étiquetée UTC** (+00:00). Le relevé le plus récent (2026-12-15 09:19:59) est postérieur à l'heure UTC de publication du jeu, ce qui le confirme. | timestamp sans fuseau (heure de Paris) |
| Automate 24/24 | `Oui` / `Non` | 1 / vide |
| Services | liste JSON de libellés | table `proposer_service` (identifiants) |
| Horaires | JSON brut (`horaires`) + texte (`horaires_jour`, souvent vide) | texte « Lundi 06.30-20.00 ; … » |
| Géographie | `departement`, `code_departement`, `region`, `code_region` déjà joints | via `commune` → `departement` → `region` |
| Commune | `ville` en texte libre + `cp`, **pas de code INSEE** | `id_commune` (identifiant interne, pas de code INSEE) |
| Champs JSON `prix`, `rupture`… | **liste, ou objet seul quand il n'y a qu'un élément** (171 stations n'ont qu'un prix) : à traiter des deux façons | — |
| Fermetures | **absentes** (pas de champ `fermeture`) | table `fermeture` |
| Ruptures | type + début, **pas de date de fin** | début, fin, type |
| Fraîcheur | jeu mis à jour le 2026-12-15T08:37:07.482000+00:00 | photographie du chargement |

### Stations

| | Nombre |
|---|---|
| Stations dans notre base | 14,271 |
| Stations dans l'API | 9,841 |
| Stations présentes des deux côtés | 9,335 |
| **Nouvelles** (dans l'API, pas en base) | **506** |
| **Absentes de l'API** (fermées ou sorties du flux) | **4,936** |
| … dont fermeture définitive connue en base | 572 |
| … dont fermeture temporaire connue en base | 37 |
| … sans aucune fermeture enregistrée | 4,327 |
| … qui avaient un prix daté dans notre base (vraies disparitions récentes) | 5 |

Notre base contient 5,154 stations **sans aucun prix daté** : ce sont des stations inactives héritées du fichier source. Elles expliquent presque toutes les « absentes de l'API ». Il faudrait les marquer comme inactives plutôt que de les mélanger aux stations en service.

Sur les stations présentes des deux côtés :

| Écart | Stations |
|---|---|
| Coordonnées absentes en base | 0 |
| Position décalée de plus de 500 m | 1 |
| Position décalée de plus de 5 km | 1 |
| Adresse différente (après normalisation) | 1 |
| Type de zone `pop` (R/A) différent | 0 |
| Indicateur automate 24/24 différent | 8 |
| Services différents | 16 |
| Carburants proposés différents | 2,255 |
| Distance médiane base ↔ API | 0 m |

### Prix moyens

| Carburant | Notre base | API (maintenant) | Stations base / API |
|---|---|---|---|
| GAZOLE | 1.684 € | 1.980 € | 9,098 / 9,547 |
| SP95 | 1.742 € | 1.973 € | 2,938 / 2,837 |
| E85 | 0.765 € | 0.881 € | 3,633 / 3,992 |
| GPLC | 0.969 € | 1.084 € | 1,106 / 1,325 |
| E10 | 1.695 € | 1.904 € | 7,214 / 7,649 |
| SP98 | 1.796 € | 2.009 € | 7,681 / 7,870 |

Dernier relevé en base : 2026-01-31 23:59:00. Les écarts de prix reflètent surtout l'ancienneté de notre photographie.

## 2. API Géo (communes, départements, régions)

| | Notre base | API Géo |
|---|---|---|
| Communes | 37,502 | 34,969 |
| Départements | 101 | 101 |
| Régions | 18 | 18 |

| Écart sur les communes | Nombre |
|---|---|
| Rapprochées (même département + même nom) | 34,788 |
| **En base mais plus dans l'API** (communes fusionnées / déléguées) | **2,714** |
| … auxquelles des stations sont rattachées | 492 stations |
| Dans l'API mais pas en base (nouvelles communes, noms changés) | 185 |
| Code postal vide en base, disponible dans l'API | 29,219 |
| Code postal en base absent des CP de la commune dans l'API | 58 |
| Population différente de plus de 5 % | 7,677 |
| Écart total de population | base 68,423,871 / API 67,934,114 |
| Départements différents (nom ou région) | 0 |
| Régions différentes | 0 |

Format : nos codes région d'outre-mer sont sur 1 chiffre (`1` pour la Guadeloupe), l'API les donne sur 2 caractères (`01`). 5 régions concernées. Il faut aligner nos codes sur le format officiel pour pouvoir joindre avec l'API.

**Champ manquant chez nous : le code INSEE** (`code`). C'est l'identifiant officiel, stable, utilisé par toutes les autres API (Géo, Adresse, INSEE). Notre `id_commune` est un numéro interne. Le fichier `communes_correspondance_insee.csv` donne la correspondance pour les communes rapprochées.

## 3. API Adresse (géocodage des stations)

| | Stations |
|---|---|
| Géocodées | 14,271 |
| Au numéro de rue (`housenumber`) | 5,940 |
| À la rue (`street`) | 6,690 |
| Seulement au lieu-dit ou à la commune | 718 |
| Non trouvées | 923 |
| Résultat fiable (score ≥ 0,7, rue ou numéro) | 9,475 |
| **Coordonnées manquantes en base, récupérables** | **35** |
| Résultat fiable mais à plus de 1 km de nos coordonnées | 625 |
| … dont **latitude et longitude inversées en base** | 27 (sur 48 stations inversées au total) |
| Distance médiane (résultats fiables) | 94 m |

Le géocodeur renvoie aussi le **code INSEE** de la commune (`result_citycode`) : c'est le moyen le plus simple de rattacher chaque station à une commune officielle, sans rapprochement par nom.
