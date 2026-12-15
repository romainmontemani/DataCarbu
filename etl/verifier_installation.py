"""
Vérifie, dans l'ordre, tout ce dont l'application du gestionnaire de flotte a besoin, et dit quoi faire
pour chaque point manquant.

    python verifier_installation.py          (depuis le dossier etl/)
"""
from __future__ import annotations

import os
import socket
import sys
from pathlib import Path
from urllib.parse import urlsplit

ICI = Path(__file__).resolve().parent
OK, KO, INFO = "[ OK ]", "[ À FAIRE ]", "[ info ]"
problemes = 0


def ok(msg):
    print(f"{OK} {msg}")


def ko(msg, solution):
    global problemes
    problemes += 1
    print(f"{KO} {msg}\n          → {solution.replace(chr(10), chr(10) + '            ')}")


def fin():
    print()
    print("Tout est prêt : lancez  cd app_flotte && python app.py" if not problemes
          else f"{problemes} point(s) à régler. Corrigez le premier, puis relancez ce script.")
    sys.exit(1 if problemes else 0)


print("Vérification de l'installation DataCarbu\n")

# 1. Bibliothèques Python ----------------------------------------------------------------------------
manque = []
for module in ["pandas", "psycopg", "dotenv", "flask", "requests", "sklearn"]:
    try:
        __import__(module)
    except ImportError:
        manque.append(module)
if manque:
    ko(f"Bibliothèques Python manquantes : {', '.join(manque)}",
       "pip install -r requirements.txt   (avec l'environnement .venv activé)")
    fin()
ok("Bibliothèques Python installées")

# 2. Adresse de la base -----------------------------------------------------------------------------
from dotenv import load_dotenv  # noqa: E402

fichier_env = ICI / ".env"
if os.getenv("DATABASE_URL"):
    ok("DATABASE_URL défini dans le terminal")
elif fichier_env.exists():
    load_dotenv(fichier_env)
    if os.getenv("DATABASE_URL"):
        ok(f"Fichier {fichier_env} trouvé")
    else:
        ko(f"Le fichier {fichier_env} existe mais ne contient pas de ligne DATABASE_URL=...",
           "Ajoutez : DATABASE_URL=postgresql://UTILISATEUR:MOT_DE_PASSE@localhost:5433/NOM_BASE")
        fin()
else:
    ko(f"Fichier {fichier_env} absent : l'application ne sait pas où est la base",
       f"cp {ICI / '.env.example'} {fichier_env}\n"
       f"puis ouvrez-le (open -e {fichier_env}) et remplacez UTILISATEUR, MOT_DE_PASSE, le port et NOM_BASE")
    fin()

dsn = os.environ["DATABASE_URL"]
u = urlsplit(dsn)
if "UTILISATEUR" in dsn or "MOT_DE_PASSE" in dsn or "NOM_BASE" in dsn:
    ko("DATABASE_URL contient encore les valeurs d'exemple (UTILISATEUR, MOT_DE_PASSE ou NOM_BASE)",
       f"Ouvrez {fichier_env} et mettez vos vrais identifiants PostgreSQL")
    fin()
print(f"{INFO} Base visée : utilisateur « {u.username} », serveur {u.hostname}:{u.port or 5432}, "
      f"base « {u.path.lstrip('/')} » (mot de passe masqué)")

# 3. Serveur PostgreSQL joignable --------------------------------------------------------------------
if u.hostname in (None, "", "localhost", "127.0.0.1") and "host=/" not in dsn:
    try:
        socket.create_connection(("127.0.0.1", u.port or 5432), timeout=3).close()
        ok(f"Un serveur PostgreSQL répond sur le port {u.port or 5432}")
    except OSError:
        ko(f"Aucun serveur PostgreSQL ne répond sur le port {u.port or 5432}",
           "Démarrez PostgreSQL (application Postgres, Docker, ou brew services start postgresql) "
           "ou corrigez le port dans .env")
        fin()

# 4. Connexion (identifiants) ------------------------------------------------------------------------
import psycopg  # noqa: E402

try:
    conn = psycopg.connect(dsn, connect_timeout=5)
    ok("Connexion à la base réussie (identifiants corrects)")
except psycopg.OperationalError as e:
    m = str(e).strip().splitlines()[0] if str(e).strip() else repr(e)
    if "password" in m.lower() or "authentication" in m.lower():
        ko("Mot de passe ou utilisateur refusé par PostgreSQL", "Corrigez UTILISATEUR / MOT_DE_PASSE dans .env")
    elif "does not exist" in m:
        ko(f"La base « {u.path.lstrip('/')} » n'existe pas sur ce serveur",
           "Corrigez NOM_BASE dans .env, ou créez-la : createdb NOM_BASE, puis "
           "python charger_carburants.py --init-schema --init-ref DOSSIER_CSV")
    else:
        ko(f"Connexion impossible : {m}", "Vérifiez l'adresse dans .env")
    fin()

# 5. Tables et données -------------------------------------------------------------------------------
def existe(table):
    return conn.execute("SELECT to_regclass(%s) IS NOT NULL", (table,)).fetchone()[0]


tables = ["region", "departement", "commune", "carburant", "station", "prix_carburant", "rupture", "chargement_log"]
absentes = [t for t in tables if not existe(t)]
if absentes:
    ko(f"Tables absentes : {', '.join(absentes)} (schéma ancien ou base vide)",
       "Base vide : python charger_carburants.py --init-schema --init-ref DOSSIER_DES_CSV\n"
       "Base existante à l'ancien format : psql ... -f migration_schema_existant.sql")
    fin()
ok("Toutes les tables du schéma sont présentes")

n_dep = conn.execute("SELECT count(*) FROM departement").fetchone()[0]
(ko("Table departement vide", "python charger_carburants.py --init-ref DOSSIER_DES_CSV")
 if not n_dep else ok(f"Référentiels chargés ({n_dep} départements)"))

debut, fin_, n = conn.execute("SELECT min(date_maj), max(date_maj), count(*) FROM prix_carburant "
                              "WHERE date_maj >= '2025-01-01'").fetchone()
if not n:
    ko("Aucun prix depuis janvier 2025 : l'historique de la page serait vide",
       "python charger_carburants.py --telecharger 2025-2026   (quelques minutes)")
else:
    ok(f"{n:,} prix depuis 2025".replace(",", " ") + f", du {debut:%d/%m/%Y} au {fin_:%d/%m/%Y}")
    if debut.year > 2025 or debut.month > 1:
        print(f"{INFO} L'historique commence le {debut:%d/%m/%Y} : chargez 2025 pour avoir toute la période "
              "(python charger_carburants.py --telecharger 2025)")

n_ok = conn.execute("SELECT count(*) FROM chargement_log WHERE statut = 'OK'").fetchone()[0]
(ok(f"{n_ok} chargement(s) réussi(s) dans chargement_log") if n_ok else
 ko("Aucun chargement réussi enregistré dans chargement_log (la base n'a pas été remplie par le script Python)",
    "python charger_carburants.py --telecharger 2025-2026"))

if not existe("prevision_prix"):
    ko("Table prevision_prix absente : le tableau « La semaine prochaine » ne peut pas s'afficher",
       "Exécutez une fois le notebook notebook_synthese.ipynb (Run All) avec cette même base")
else:
    nb, dmax = conn.execute("SELECT count(*), max(date_donnees) FROM prevision_prix").fetchone()
    (ok(f"{nb} prévisions enregistrées (calculées sur les données du {dmax:%d/%m/%Y})") if nb else
     ko("Table prevision_prix vide", "Exécutez une fois le notebook notebook_synthese.ipynb (Run All)"))
conn.close()

# 6. API temps réel ----------------------------------------------------------------------------------
import requests  # noqa: E402

try:
    r = requests.get("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/"
                     "prix-des-carburants-en-france-flux-instantane-v2/records", params={"limit": 1}, timeout=15)
    r.raise_for_status()
    ok(f"API des prix en direct joignable ({r.json()['total_count']:,} stations)".replace(",", " "))
except Exception as e:
    print(f"{INFO} API des prix en direct injoignable ({e}). La page fonctionnera sans le bloc « En ce moment ».")

fin()
