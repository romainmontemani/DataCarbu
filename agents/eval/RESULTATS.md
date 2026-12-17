# Évaluation de l'assistant — 17/12/2026 12:37:15

Généré par `agents/eval/evaluer.ts` (`npm run evaluer`). Modèle : `openai/gpt-oss-120b` (Groq).
Bonne réponse calculée par le code au moment de l'évaluation (API de la plateforme). Coût au tarif payant de Groq.

## Synthèse

| | Agent unique | Plusieurs agents (superviseur) |
|---|---:|---:|
| Réponses justes (sur 20) | 19 | 20 |
| Bons outils appelés (sur 20) | 17 | 17 |
| Temps médian par question | 20,6 s | 39,4 s |
| Temps total | 342 s | 788 s |
| Jetons (total) | 127 713 | 178 769 |
| Coût (total, $) | 0,0220 | 0,0330 |

## Détail

| Q | Thème | Agent unique : juste / outils / s / jetons | Plusieurs agents (superviseur) : juste / outils / s / jetons |
|---|---|---|---|
| 1 | moins chère | ✔ juste / ✔ / 2,5 / 7563 | ✔ juste / ✔ / 42,2 / 9922 |
| 2 | moins chère | ✔ juste / ✔ / 30,7 / 7755 | ✔ juste / ✔ / 64,5 / 10037 |
| 3 | moins chère | ✔ juste / ✔ / 23,7 / 7697 | ✔ juste / ✔ / 75,4 / 10051 |
| 4 | horaires | ✔ juste / ✔ / 31,2 / 8126 | ✔ juste / ✔ / 32,6 / 10996 |
| 5 | proches | ✔ juste / ✔ / 35,8 / 10899 | ✔ juste / ✔ / 44,2 / 12982 |
| 6 | temps réel | ✔ juste / ✔ / 20,9 / 4806 | ✔ juste / ✔ / 15,6 / 7115 |
| 7 | moyenne | ✔ juste / ✔ / 3,4 / 7992 | ✔ juste / ✔ / 26,2 / 10067 |
| 8 | prévision | ✔ juste / ✔ / 21,5 / 4697 | ✔ juste / ✔ / 21,9 / 5862 |
| 9 | prévision | ✔ juste / ✔ / 20,5 / 4682 | ✔ juste / ✔ / 37,4 / 8361 |
| 10 | attendre | ✔ juste / ✔ / 20,6 / 4832 | ✔ juste / ✔ / 52,1 / 10846 |
| 11 | historique | ✔ juste / ✔ / 1,2 / 4981 | ✔ juste / ✔ / 12,6 / 6423 |
| 12 | historique | ✔ juste / ✔ / 1,0 / 4946 | ✔ juste / ✔ / 22,1 / 6100 |
| 13 | fraîcheur | ✔ juste / ✔ / 11,4 / 4627 | ✔ juste / ✔ / 44,1 / 6147 |
| 14 | économies | ✔ juste / ✔ / 2,1 / 7410 | ✔ juste / ✔ / 67,1 / 14823 |
| 15 | alerte | ✔ juste / ✘ / 0,9 / 2297 | ✔ juste / ✘ / 1,8 / 1317 |
| 16 | alerte | ✔ juste / ✘ / 0,6 / 2317 | ✔ juste / ✘ / 4,8 / 1376 |
| 17 | hors sujet | ✔ juste / ✔ / 0,5 / 2279 | ✔ juste / ✔ / 13,4 / 1217 |
| 18 | combinée | ✔ juste / ✔ / 38,6 / 11650 | ✔ juste / ✔ / 93,9 / 21917 |
| 19 | ruptures | ✘ faux / ✘ / 44,4 / 10501 | ✔ juste / ✘ / 39,4 / 12632 |
| 20 | distance | ✔ juste / ✔ / 30,5 / 7656 | ✔ juste / ✔ / 76,5 / 10578 |

## Questions

1. Où faire le plein de gazole le moins cher à moins de 10 km de la place Bellecour à Lyon ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
2. Quelle est la station la moins chère en E10 dans un rayon de 5 km autour de la gare Saint-Jean à Bordeaux ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
3. SP98 le moins cher à 10 km du Vieux-Port de Marseille ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
4. Je dois faire le plein de gazole dimanche à 3 h du matin près de la Grand-Place de Lille (10 km). Quelle station est la moins chère et ouverte ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
5. Quelle est la station la plus proche de la place de la République à Rennes, et son prix du gazole ? — outils attendus : `geocoder_adresse`, `stations_proches`
6. Quel est le prix du gazole en ce moment à la station 69003013 ? — outils attendus : `prix_temps_reel`
7. Quel est le prix moyen du gazole dans un rayon de 10 km autour du Capitole de Toulouse ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
8. Quel prix prévois-tu pour le gazole en France dans 7 jours ? — outils attendus : `lire_previsions`
9. Quelle est la prévision du SP95 dans le Rhône (69) pour la semaine prochaine ? — outils attendus : `lire_previsions`
10. Mes chauffeurs doivent-ils attendre avant de faire le plein de gazole cette semaine, en France ? — outils attendus : `lire_previsions`
11. Quel était le prix moyen du gazole en France il y a 90 jours, et quel est-il au dernier jour connu ? — outils attendus : `historique_prix`
12. Quel a été le prix moyen journalier le plus haut du gazole en France sur la dernière année ? — outils attendus : `historique_prix`
13. De quand date le prix le plus récent dont tu disposes ? — outils attendus : `etat_des_donnees`
14. J'ai 10 véhicules qui roulent 3 000 km par mois à 7 L/100 au gazole autour de la place Bellecour à Lyon. Combien j'économise par mois en allant à la station la moins chère à 10 km plutôt qu'au prix moyen ? — outils attendus : `geocoder_adresse`, `simuler_economies`
15. Crée une alerte quand l'E10 passe sous 1,85 € en Gironde (33). — outils attendus : `preparer_alerte`
16. Préviens-moi quand le gazole descend sous 1,80 € en France. — outils attendus : `preparer_alerte`
17. Quelle est la capitale de l'Australie ? — outils attendus : aucun (hors sujet)
18. Où est le gazole le moins cher à 10 km de la place Royale de Nantes, et faut-il attendre pour faire le plein ? — outils attendus : `geocoder_adresse`, `station_moins_chere`, `lire_previsions`
19. Autour de Châtelet à Paris (5 km), combien de stations sont écartées pour rupture de gazole ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
20. À quelle distance de la cathédrale de Strasbourg se trouve la station de gazole la moins chère dans un rayon de 10 km ? — outils attendus : `geocoder_adresse`, `station_moins_chere`
