# ADR-012 — Site public, connexion réservée à l'équipe

**Statut :** acceptée (décision du porteur du projet, 16/12/2026) · **Remplace en partie :** [ADR-009](ADR-009-authentification.md) (périmètre de la connexion)

## Contexte

- ADR-009 fermait tout le site derrière une connexion : comptes créés par l'équipe, pas d'inscription libre.
- Le projet est open source et ses données sont publiques (prix officiels des carburants).
- Le porteur du projet veut que l'application soit visible par tout le monde, sans compte.

## Décision

| Partie | Accès |
|---|---|
| Vue nationale, autour d'une adresse, simulateur, API de lecture `/api/v1` | **Public**, sans compte |
| Assistant IA (bulle et écran) | **Public**, sans plafond (`QUESTIONS_PAR_JOUR=0`) ; chaque visiteur a un identifiant anonyme (cookie `pc_visiteur`) : sa mémoire reste séparée |
| Écran Agents (coûts, traces, lancement des workflows), actions à valider, et leurs API | **Équipe** : session Better Auth (ADR-009 inchangé pour ces écrans) |

- Liste des chemins réservés : `web/lib/acces.ts`, testée par `web/tests/acces.test.ts`.
- La validation humaine des actions proposées par les agents reste réservée à l'équipe (ADR-011).

## Conséquences

- Aucun obstacle pour un visiteur ; la page de connexion devient « Espace de l'équipe ».
- **Coût et quota du modèle** : sans plafond, n'importe qui peut épuiser le quota gratuit de Groq (100 requêtes/jour, soit 15 à 30 questions). Le site reste utilisable ; seul l'assistant répond « quota atteint ». Pour rouvrir un plafond : `QUESTIONS_PAR_JOUR` dans Coolify, sans changer le code. **Complété le 16/12 (PR #47)** : 20 questions par heure et par adresse IP, 120 requêtes `/api/v1` par minute (`LIMITE_ASSISTANT_PAR_HEURE`, `LIMITE_API_PAR_MINUTE`).
- L'API de lecture devient publique : aucune donnée personnelle n'y figure (prix et stations seulement).
