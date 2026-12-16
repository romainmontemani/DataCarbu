# Plein Carbu — guide utilisateur

**Plein Carbu vous dit où et quand faire le plein de votre flotte**, à partir des prix officiels de 9 400 stations françaises. Les prix sont mis à jour toutes les 10 minutes.

## 1. Accéder au site

- Ouvrez **http://bpfxug9l93ok4apahzgeayt8.151.80.143.204.sslip.io** (bientôt **plein-carbu.fr**). **Aucun compte n'est nécessaire.**
- « **Connexion équipe** », en haut, sert seulement à l'équipe : écrans **Actions à valider** et **Agents**. Ces comptes sont créés par l'équipe, sans inscription en ligne.

## 2. Les écrans

| Écran | À quoi il sert |
|---|---|
| **Vue nationale** | Prix moyen de chaque carburant, carte de France, historique des prix et prévision. |
| **Autour d'une adresse** | Saisissez une adresse ou cliquez « Utiliser ma position », puis choisissez le carburant et le rayon. Vous obtenez : la **station la moins chère**, ouverte et sans rupture ; la carte de toutes les stations, avec chaque prix et sa date de mise à jour ; la **prévision à 7 jours** de votre département. |
| **Simulateur** | Indiquez votre dépôt, le nombre de véhicules, les kilomètres et la consommation. Il calcule l'**économie par mois et par an** si vous faites le plein à la station conseillée plutôt qu'à une station moyenne du rayon. |
| **Assistant** | Posez votre question en français : « gazole le moins cher près de la gare de Lyon-Part-Dieu ? », « le SP95 va-t-il baisser en Gironde ? ». Comptez 10 à 40 secondes pour la réponse. Il est aussi accessible depuis **tous les écrans** par le bouton « Assistant » en bas à droite. |
| **Actions à valider** *(équipe)* | Les propositions de l'assistant (alerte de prix) et le rapport hebdomadaire attendent ici un **Valider** ou **Refuser**. |
| **Agents** *(équipe)* | Ce que font les agents, leur coût, les derniers appels aux données ; bouton « Lancer maintenant » pour le contrôle de la collecte ou le rapport hebdomadaire. |

## 3. Lire les résultats

- **Prix** : au litre, avec la date de mise à jour (par exemple « 1,968 € — 15/12/2026 à 14:05 »). Un prix de plus de 14 jours n'est jamais affiché.
- **Ouverture** : « Ouverte », « Fermée à cette heure » ou « Horaires inconnus ». Pour un plein prévu plus tard, renseignez « Passage prévu » : les stations fermées à cette heure-là sont écartées.
- **Stations écartées** : celles en **rupture** du carburant, en **fermeture temporaire** ou **fermées à l'heure choisie**. Leur nombre est indiqué.
- **Tendance** : « Hausse », « Baisse » ou « Stable ». « Stable » veut dire que l'écart prévu est plus petit que l'erreur habituelle du modèle. Il est alors inutile d'attendre pour faire le plein.

## 4. Ce que l'assistant fait, et ne fait pas

- Il **ne donne que des chiffres lus dans les données officielles**. Si un nombre de sa réponse n'y figure pas, un avertissement s'affiche.
- Il **n'envoie et n'enregistre rien seul**. Une alerte qu'il propose reste « en attente » tant que vous ne l'avez pas validée.
- Il ne connaît que les carburants. Il ne demande et ne conserve aucune donnée personnelle.

## 5. En cas de problème

| Message | Que faire |
|---|---|
| « Adresse introuvable » | Ajoutez la commune ou le code postal. |
| « Aucune station ouverte… dans ce rayon » | Élargissez le rayon ou changez l'heure de passage. |
| « Assistant indisponible pour le moment » | Les autres écrans restent utilisables. Réessayez quelques minutes plus tard. |
| Date des données ancienne (en haut de page) | Le flux officiel est en retard. L'équipe est prévenue chaque matin par la surveillance automatique. |

Code source ouvert : **github.com/romainmontemani/DataCarbu**.
