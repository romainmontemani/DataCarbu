# Maquettes

| Fichier | Écran | Statut |
|---|---|---|
| `accueil-v0.png` | Page d'accueil : prix, carte, graphiques (capture de l'application du 15/12/2026) | **À valider** par l'équipe et un client pilote (US-64) |
| `connexion-v0.png` | Connexion (comptes créés par l'équipe) | **À valider par Léa** |
| `autour-v0.png` | Autour d'une adresse : station la moins chère, carte tous carburants, prévision à 7 jours, liste | **À valider par Léa** |
| `simulateur-v0.png` | Simulateur d'économies pour N véhicules | **À valider par Léa** |
| `assistant-v0.png` | Discussion avec l'agent superviseur | **À valider par Léa** |
| `actions-v0.png` | Validation des actions proposées par les agents | **À valider par Léa** |
| `chatbot-v0.png` | Bulle « Assistant » en bas à droite de chaque écran, fenêtre de discussion (même conversation que la page Assistant) | **À valider par Léa** |
| `agents-v0.png` | Agents : usage et coût sur 30 jours, équipe d'agents et outils, workflows (lancement à la demande), derniers appels d'outils | **À valider par Léa** |

Règles :
- Une maquette passe au statut **Validée** par une pull request approuvée ; la date et le valideur sont notés ici.
- Tant qu'un écran n'a pas de maquette validée, on ne change pas sa mise en page ; seules les corrections de charte sont permises.
- Toute nouvelle page commence par une maquette ajoutée ici (capture, Figma exporté ou croquis), puis le code.

## Écarts assumés sur les écrans du 16/12/2026

Les six nouveaux écrans ont été codés **avant** leur maquette, à cause du délai de la partie 3 : c'est une exception à la règle ci-dessus. Les captures v0 servent donc de maquettes à valider. Leurs écarts et leurs justifications :

| Écart | Justification |
|---|---|
| Navigation à 5 entrées plus « Se déconnecter », au lieu des ancres de la page unique | La plateforme a plusieurs écrans ; l'onglet actif est souligné en orange (et non coloré), il reste lisible sans la couleur. |
| Bouton « Chercher » de 56 px à côté de champs de 48 px | Bouton principal à 56 px (charte) ; cibles d'au moins 48 px. |
| Carte « autour » à deux remplissages (orange plein, papier) au lieu de la rampe à 5 teintes | La question est « ouverte ou non », pas « combien » ; la station la moins chère est **plus grosse**, l'état ne dépend pas de la seule couleur, et la légende reprend les mots. |
| Tendance avec flèche et mot (→ Stable, ↗ Hausse, ↘ Baisse) | Ni rouge ni vert (charte) ; l'état n'est jamais porté par la seule couleur (INV-8). |
| Ouverture en toutes lettres (« Ouverte », « Fermée à cette heure », « Horaires inconnus ») | Même raison ; « inconnu » est distinct de « fermé » (INV-4). |
| Messages de l'assistant en blocs bordés, sans bulle ni ombre | Charte : bordures de 2 px, coins de 4 px, pas d'ombre. |
| Écran « Agents » plus dense (tableaux techniques, identifiants d'outils en police à chasse fixe) | Écran de contrôle (audit, coût), pas un écran de décision au dépôt : la règle des 5 secondes s'applique aux écrans de prix. |
| Bulle de l'assistant arrondie (28 px) et pictogramme dessiné | Seul élément flottant : sa forme le distingue des boutons de la page ; pas d'ombre, bordure d'encre de 2 px ; pas d'émoji coloré (hors charte). |
