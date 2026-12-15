# Chargement automatisé des prix des carburants

`charger_carburants.py` lit le flux XML officiel (prix-carburants.gouv.fr), nettoie les données, applique des
contrôles de qualité et les insère dans PostgreSQL. **On peut le relancer autant de fois qu'on veut : il ne crée
jamais de doublons.** Le même script sert au flux quotidien et à l'historique complet (2007 → aujourd'hui).

## Installation

```bash
cd etl
python3 -m venv ../.venv && ../.venv/bin/pip install -r requirements.txt
cp .env.example .env        # puis renseigner DATABASE_URL
```

## Première mise en place

**Base neuve :**
```bash
python charger_carburants.py --init-schema --init-ref ..      # tables + référentiels (CSV du dossier parent)
```

**Base existante (ancien modèle, celui des CSV) :** `prix_carburant` y contient aussi les ruptures et sa clé
n'inclut pas `date_maj`, ce qui empêche de stocker l'historique. Le script refuse de tourner tant que ce n'est pas
corrigé. Pour migrer :
```bash
pg_dump -Fc "$DATABASE_URL" > sauvegarde_avant_migration.dump
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f migration_schema_existant.sql
psql "$DATABASE_URL" -f schema.sql
```

## Utilisation

```bash
python charger_carburants.py --telecharger instantane          # flux du moment (à planifier, ex. cron horaire)
python charger_carburants.py --telecharger 2007-2025           # historique complet (~19 fichiers annuels)
python charger_carburants.py chemin/fichier.zip dossier/       # fichiers locaux (.xml ou .zip)
python charger_carburants.py --dry-run fichier.zip             # contrôles seuls, rien n'est écrit
```

Code de sortie : `1` si un fichier a été rejeté ou est en erreur, sinon `0`. C'est utile pour la supervision.

## Ce que fait le script

| Étape | Détail |
|---|---|
| Lecture | Lecture en flux (fichiers annuels de plus de 300 Mo), `.zip` lu directement, encodage ISO-8859-1. Gère l'ancien format (2007-2016 : `<ouverture>`, prix en millièmes) et l'actuel (`<horaires>`, prix en euros). |
| Nettoyage | Coordonnées ÷ 100 000 ; mises à NULL si hors de la métropole et des DROM. CP sur 5 chiffres. Prix en millièmes convertis. Dates aux deux formats. Libellés de services anciens convertis vers le référentiel. Espaces superflus supprimés. Doublons retirés. |
| Communes | Rapprochement (CP, ville) → `commune.id_commune` sur le nom normalisé (accents, ST/SAINT, CEDEX, arrondissements) dans le département déduit du CP, puis par CP, puis par préfixe (`FAVERGES` → Faverges-Seythenex). Les stations non rapprochées sont chargées avec `id_commune` NULL et listées dans le rapport. |
| Contrôles ligne à ligne | Rejet d'un prix si la station ou le carburant est inconnu, si la date est invalide ou dans le futur, ou si le prix sort de [0,20 € ; 5,00 €]. Une date de fin antérieure à la date de début est mise à NULL. |
| Contrôles bloquants | Fichier vide, plus de 5 % de prix rejetés, plus de 10 % de stations sans commune : **le fichier entier est refusé, rien n'est écrit** (seuils réglables : `--seuil-rejet-prix`, `--seuil-sans-commune`). Un XML tronqué ou un zip corrompu est journalisé en ERREUR et les fichiers suivants sont quand même traités. |
| Insertion | Un fichier = une transaction. COPY vers des tables temporaires, puis `INSERT … ON CONFLICT`. |
| Traçabilité | Table `chargement_log` (fichier, SHA-256, statut, rapport JSON), plus `logs/chargement.log` et `logs/rapport_*.json`. |

### Pourquoi il n'y a pas de doublons

- Chaque table a une clé naturelle. Un prix est identifié par **(station, carburant, date_maj)** : l'historique
  s'accumule et une relance ne crée aucune ligne.
- Une station n'est mise à jour que par un fichier **au moins aussi récent** (`station.date_source`). On peut donc
  charger les années dans le désordre sans écraser une adresse récente par une ancienne.
- Les services d'une station sont remplacés par ceux du fichier le plus récent.
- Un fichier déjà chargé avec succès (même empreinte) est ignoré ; `--force` le retraite, toujours sans doublon.

## Volumétrie mesurée (tests sur une base locale)

| Fichier | Prix | Durée |
|---|---|---|
| Flux instantané | 33 000 | ~2 s |
| Année 2015 (ancien format) | 3,3 M | ~45 s |
| Année 2024 | 4,6 M | ~55 s |

Estimation pour l'historique complet : environ 15 à 20 minutes et 60 à 70 M de lignes dans `prix_carburant`.

## Application web du gestionnaire de flotte (Flask)

Dossier `app_flotte/` : la page de synthèse devenue interactive, servie par Flask.

```bash
pip install -r requirements.txt          # ajoute flask
cd app_flotte
python app.py                            # http://127.0.0.1:5000   (options : --port, --hote, --debug)
```

Il faut `DATABASE_URL` (ou `etl/.env`) et une base qui contient l'historique et la table `prevision_prix`
(remplie par le notebook de synthèse).

| Fichier | Rôle |
|---|---|
| `app.py` | serveur Flask : la page `/` et les routes JSON `/api/...` |
| `donnees.py` | historique (base, via `synthese_lib`) et direct (API officielle du flux instantané) |
| `templates/index.html` | la page (Jinja) |
| `static/style.css`, `static/app.js` | charte graphique, graphiques et mises à jour sans rechargement |

Routes : `/api/historique?carburant=&dep=&periode=90|365|tout`, `/api/departements?carburant=`,
`/api/previsions?dep=`, `/api/diagnostic`, `/api/direct?carburant=&dep=`, `/api/etat`.

Temps réel :
- la page interroge `/api/direct` toutes les minutes (pas d'appel quand l'onglet est caché) ;
- le serveur n'appelle l'API officielle qu'une fois toutes les 10 minutes (son rythme de mise à jour) et garde
  la dernière réponse valable si elle ne répond pas (la page l'indique) ;
- l'historique se recalcule tout seul en arrière-plan quand `charger_carburants.py` a chargé un nouveau
  fichier (vérification de `chargement_log` toutes les 15 minutes).

Les réglages sont dans l'adresse (`/?carburant=SP98&dep=29&periode=90`) : un lien partagé rouvre la même vue.
Pour un serveur en production, utiliser un serveur WSGI (par exemple `gunicorn "app:creer_app()"`) plutôt que
le serveur de développement de Flask.

## Mises à jour automatiques (macOS)

Dossier `automatisation/`. Une fois installées, plus aucune commande à lancer à la main :

| Quand | Quoi |
|---|---|
| tous les jours à 7 h | téléchargement et chargement du fichier de l'année en cours (et de l'année précédente la 1re semaine de janvier), puis recalcul du cache de l'historique. Rien n'est refait si le fichier n'a pas changé. |
| tous les lundis à 8 h | exécution de `notebook_synthese.ipynb` : backtest et nouvelles prévisions à 7 jours dans `prevision_prix` |

```bash
cd etl
./automatisation/installer_macos.sh                      # installer (ou réinstaller après un déplacement du projet)
./automatisation/installer_macos.sh etat                 # état des tâches + fin du journal
./automatisation/installer_macos.sh lancer quotidienne   # lancer tout de suite (ou hebdomadaire)
./automatisation/installer_macos.sh desinstaller         # tout retirer
```

- Planificateur : launchd (`~/Library/LaunchAgents/com.datacarbu.maj-*.plist`). Mac en veille à l'heure prévue :
  la tâche part au réveil. Mac éteint : la tâche est sautée, celle du lendemain rattrape (le fichier annuel
  contient toute l'année).
- Journal : `etl/logs/automatisation.log`. En cas d'échec, une notification macOS s'affiche.
- **Pipeline temps réel** (toutes les 10 minutes) : `mise_a_jour.py temps_reel` télécharge le flux instantané officiel
  et le charge dans la base avec les mêmes contrôles que le fichier annuel (idempotent, tracé dans `chargement_log`).
  Le site Next.js (`web/`) lit ces prix (cache de 1 min) et affiche la fraîcheur du pipeline dans son en-tête (`/api/v1/etat`).
  Le fichier annuel quotidien reste la source de l'historique complet ; l'application Flask ne recalcule son historique
  que sur ce chargement quotidien. Journal : `etl/logs/temps_reel.log` ; notification après 3 échecs de suite.
  En production (Coolify) : tâche planifiée `*/10 * * * *` avec la même commande.
- Deux mises à jour ne tournent jamais en même temps (verrou `logs/.verrou_maj`).
- L'application web n'a pas besoin d'être redémarrée : elle voit le nouveau chargement dans `chargement_log`
  et lit les nouvelles prévisions à chaque requête.
- Les horaires se changent en tête de `installer_macos.sh`, puis on relance le script.
- Sur un serveur Linux, la même chose se fait avec cron :
  `0 7 * * * cd /chemin/etl && ../.venv/bin/python automatisation/mise_a_jour.py quotidienne` et
  `0 8 * * 1 cd /chemin/etl && ../.venv/bin/python automatisation/mise_a_jour.py hebdomadaire`.
