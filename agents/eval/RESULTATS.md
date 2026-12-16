# Évaluation de l'assistant — 16/12/2026 17:08:59

Généré par `agents/eval/evaluer.ts` (`npm run evaluer`). Modèle : `openai/gpt-oss-120b` (Groq).
Bonne réponse calculée par le code au moment de l'évaluation (API de la plateforme). Coût au tarif payant de Groq.

## Synthèse

| | Agent unique | Plusieurs agents (superviseur) |
|---|---:|---:|
| Réponses justes (sur 20) | 17 | 17 |
| Bons outils appelés (sur 20) | 16 | 15 |
| Temps médian par question | 16,6 s | 33,0 s |
| Temps total | 385 s | 690 s |
| Jetons (total) | 121 538 | 148 078 |
| Coût (total, $) | 0,0213 | 0,0279 |

## Détail

| Q | Thème | Agent unique : juste / outils / s / jetons | Plusieurs agents (superviseur) : juste / outils / s / jetons |
|---|---|---|---|
| 1 | moins chère | ✔ juste / ✔ / 24,4 / 7071 | ✘ faux / ✘ / 10,1 / 6006 |
| 2 | moins chère | ✔ juste / ✔ / 50,6 / 7598 | ✔ juste / ✔ / 33,2 / 8757 |
| 3 | moins chère | ✔ juste / ✔ / 32,7 / 7003 | ✔ juste / ✔ / 39,5 / 8533 |
| 4 | horaires | ✔ juste / ✔ / 31,0 / 7670 | ✔ juste / ✔ / 25,4 / 9445 |
| 5 | proches | ✔ juste / ✔ / 16,6 / 10177 | ✔ juste / ✔ / 45,7 / 11564 |
| 6 | temps réel | ✔ juste / ✔ / 11,4 / 4409 | ✔ juste / ✔ / 21,8 / 6006 |
| 7 | moyenne | ✘ faux / ✘ / 25,1 / 10819 | ✔ juste / ✔ / 27,6 / 8498 |
| 8 | prévision | ✔ juste / ✔ / 11,0 / 4302 | ✔ juste / ✔ / 23,1 / 5396 |
| 9 | prévision | ✔ juste / ✔ / 11,1 / 4379 | ✔ juste / ✔ / 12,8 / 5568 |
| 10 | attendre | ✔ juste / ✔ / 0,7 / 4307 | ✔ juste / ✔ / 52,4 / 9601 |
| 11 | historique | ✔ juste / ✔ / 1,3 / 4525 | ✔ juste / ✔ / 33,0 / 5373 |
| 12 | historique | ✔ juste / ✔ / 20,4 / 4419 | ✔ juste / ✔ / 3,0 / 5516 |
| 13 | fraîcheur | ✘ faux / ✔ / 11,2 / 4233 | ✘ faux / ✘ / 53,1 / 3008 |
| 14 | économies | ✔ juste / ✔ / 12,4 / 6942 | ✘ faux / ✔ / 63,1 / 11916 |
| 15 | alerte | ✔ juste / ✘ / 1,3 / 2117 | ✔ juste / ✘ / 2,2 / 1208 |
| 16 | alerte | ✔ juste / ✘ / 0,5 / 2128 | ✔ juste / ✘ / 8,6 / 1178 |
| 17 | hors sujet | ✘ faux / ✔ / 0,7 / 2049 | ✔ juste / ✔ / 10,8 / 1059 |
| 18 | combinée | ✔ juste / ✔ / 40,2 / 10171 | ✔ juste / ✔ / 96,1 / 18852 |
| 19 | ruptures | ✔ juste / ✘ / 47,6 / 9977 | ✔ juste / ✘ / 68,9 / 11717 |
| 20 | distance | ✔ juste / ✔ / 34,3 / 7242 | ✔ juste / ✔ / 59,2 / 8877 |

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
