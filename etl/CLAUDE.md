# etl/ — Python (seul à écrire dans la base)

Complète le [CLAUDE.md racine](../CLAUDE.md), qui prime.

## Organisation

| Fichier ou dossier | Rôle |
|---|---|
| `charger_carburants.py` | Chargeur unique (flux instantané, fichier annuel) : contrôles qualité, `ON CONFLICT`, `chargement_log` |
| `automatisation/mise_a_jour.py` | Tâches `temps_reel` (10 min), `quotidienne` (7 h), `hebdomadaire` (lundi) ; verrou commun |
| `automatisation/installer_macos.sh` | Planification launchd en local (`etat`, `lancer <tâche>`) |
| `automatisation/planificateur.py` | Même calendrier en production (service `pipeline` de `docker-compose.yml`) |
| `automatisation/initialiser_base.py` | À chaque déploiement (service `initialisation`) : migrations 001, 005, 002, 003, 004 ; toute nouvelle migration s'ajoute à `ORDRE` |
| `tests/` | pytest (`requirements-dev.txt`) |
| `Dockerfile` | Image commune aux services `python` (gunicorn) et `pipeline` |
| `synthese_lib.py`, `notebook_synthese.ipynb` | Calculs, backtest et prévisions (`prevision_prix`) |
| `migrations/` | Scripts SQL versionnés, numérotés `NNN_description.sql`, idempotents |
| `app_flotte/` | Service Flask des graphiques (transitoire, décision A/B en attente) |
| `logs/` | Journaux (ignorés par Git) |

## Règles

- **Idempotence (INV-1)** : toute écriture passe par `ON CONFLICT` ; charger deux fois le même fichier ne change rien.
  → Le pipeline tourne toutes les 10 min et peut être relancé sans risque.
- **Une transaction par chargement**, journalisée dans `chargement_log` (OK, ERREUR, REJETE). → Jamais de base à moitié chargée.
- **Migrations** : nouveau fichier `NNN_…sql`, jamais modifier un fichier déjà appliqué ; `pg_dump` avant (INV-7) ;
  mots de passe en variables `psql -v`, jamais dans le fichier. → L'historique des migrations reconstruit la base à l'identique.
- **Une seule tâche à la fois** (verrou `logs/.verrou_maj`) ; `temps_reel` saute son tour si occupé. → Pas de conflit d'écriture.
- **Sources externes** : `timeout` obligatoire, échec journalisé, dernière donnée valable conservée. → Une API publique tombe ; le site doit rester utilisable.
- **Pas de calcul métier dupliqué** : une règle (14 jours, 0,30–4,00 €) vit à un seul endroit et est testée. → Python et Next.js doivent donner les mêmes chiffres.

## Vérifier avant la PR

```bash
../.venv/bin/python -m pytest                     # suite à créer (US-03)
../.venv/bin/python charger_carburants.py --telecharger instantane --dry-run
```
