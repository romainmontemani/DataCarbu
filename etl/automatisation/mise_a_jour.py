"""
Mises à jour automatiques de DataCarbu (lancées par launchd, voir installer_macos.sh).

    python mise_a_jour.py quotidienne     # nouveaux prix + cache de l'historique
    python mise_a_jour.py hebdomadaire    # recalcul du notebook de synthèse et des prévisions (prevision_prix)
    python mise_a_jour.py temps_reel      # flux instantané officiel → base (toutes les 10 minutes)

Temps réel :
  télécharge le flux instantané (prix déclarés par les stations, publié toutes les 10 minutes) et le charge
  avec les mêmes contrôles que le fichier annuel (idempotent). Si une autre mise à jour tourne, le passage
  est sauté (le suivant rattrape). Fichiers temporaires supprimés après 1 h, rapports après 2 jours.
  Notification seulement après 3 échecs de suite. Journal séparé : etl/logs/temps_reel.log.

Quotidienne :
  1. télécharge le fichier annuel de l'année en cours (et celui de l'année précédente la première semaine
     de janvier, pour ne pas perdre les derniers jours de décembre) et le charge : le chargement est
     idempotent, les prix déjà présents ne sont pas dupliqués ;
  2. recalcule le cache des prix quotidiens utilisé par le notebook et par l'application web (celle-ci
     voit aussi le nouveau chargement dans chargement_log et se met à jour d'elle-même).
Hebdomadaire :
  exécute notebook_synthese.ipynb (backtest, prévisions à 7 jours enregistrées dans prevision_prix).

Deux mises à jour ne tournent jamais en même temps (verrou). Journal : etl/logs/automatisation.log.
En cas d'échec : code de sortie 1 et notification macOS.
"""
from __future__ import annotations

import argparse
import fcntl
import logging
import os
import subprocess
import sys
import time
from datetime import date
from pathlib import Path

ETL = Path(__file__).resolve().parents[1]
PYTHON = sys.executable
LOGS = ETL / "logs"
LOGS.mkdir(exist_ok=True)
log = logging.getLogger("maj")


def journal(fichier: str):
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s",
                        handlers=[logging.FileHandler(LOGS / fichier, encoding="utf-8"), logging.StreamHandler()])


def notifier(message: str):
    """Notification dans le coin de l'écran du Mac (sans effet ailleurs)."""
    if sys.platform == "darwin":
        msg = message.replace('"', "'")[:200]
        subprocess.run(["osascript", "-e", f'display notification "{msg}" with title "DataCarbu"'],
                       capture_output=True, timeout=20)


def lancer(etape: str, cmd: list[str], timeout: int):
    log.info("%s : %s", etape, " ".join(str(c) for c in cmd[1:]))
    t0 = time.time()
    r = subprocess.run(cmd, cwd=ETL, capture_output=True, text=True, timeout=timeout)
    sortie = (r.stderr + r.stdout).strip().splitlines()   # messages du programme en dernier
    for ligne in sortie[-15:]:
        if not any(x in ligne for x in ("UserWarning", "pd.read_sql", "without encryption")):
            log.info("   | %s", ligne[:400])
    if r.returncode != 0:
        raise RuntimeError(f"{etape} a échoué (code {r.returncode}) : {sortie[-1] if sortie else ''}")
    log.info("%s terminé en %.0f s", etape, time.time() - t0)
    return sortie


def quotidienne():
    aujourdhui = date.today()
    annees = [str(aujourdhui.year)]
    if aujourdhui.month == 1 and aujourdhui.day <= 7:
        annees.insert(0, str(aujourdhui.year - 1))
    sortie = lancer("Chargement des prix", [PYTHON, "charger_carburants.py", "--telecharger", *annees], 3600)
    bilan = next((l for l in reversed(sortie) if "bilan" in l), "")
    if "ERREUR" in bilan or "REJETE" in bilan:
        raise RuntimeError(f"Chargement incomplet : {bilan.split('bilan :')[-1].strip()}")
    if "'OK'" not in bilan:
        log.info("Aucun nouveau fichier chargé : le cache de l'historique est déjà à jour")
        return
    lancer("Cache de l'historique", [PYTHON, "-c",
           "import synthese_lib as L; c = L.connexion(); s = L.serie_departements(c, rafraichir=True); "
           "print('historique jusqu au', s['jour'].max().date())"], 3600)


def hebdomadaire():
    lancer("Notebook de synthèse", [PYTHON, "-m", "nbconvert", "--to", "notebook", "--execute", "--inplace",
                                    "--ExecutePreprocessor.timeout=3000", "notebook_synthese.ipynb"], 7200)
    lancer("Contrôle des prévisions", [PYTHON, "-c",
           "import synthese_lib as L; c = L.connexion(); "
           "n, d, calc = c.execute('SELECT count(*), max(date_donnees), max(date_calcul) FROM prevision_prix "
           "WHERE date_donnees = (SELECT max(date_donnees) FROM prevision_prix)').fetchone(); "
           "print(n, 'prévisions sur les données du', d, '- calculées le', calc)"], 300)


ECHECS = LOGS / ".echecs_temps_reel"


def temps_reel():
    sortie = lancer("Flux temps réel", [PYTHON, "charger_carburants.py", "--telecharger", "instantane"], 300)
    bilan = next((l for l in reversed(sortie) if "bilan" in l), "")
    if "ERREUR" in bilan or "REJETE" in bilan:
        raise RuntimeError(f"Flux rejeté : {bilan.split('bilan :')[-1].strip()}")
    maintenant = time.time()
    for motif, age in (("data/raw/instantane_*.zip", 3600), ("logs/rapport_instantane_*.json", 2 * 86400)):
        for f in ETL.glob(motif):
            if maintenant - f.stat().st_mtime > age:
                f.unlink(missing_ok=True)
    ECHECS.unlink(missing_ok=True)


def main():
    p = argparse.ArgumentParser(description="Mises à jour automatiques DataCarbu")
    p.add_argument("type", choices=["quotidienne", "hebdomadaire", "temps_reel"])
    args = p.parse_args()
    journal("temps_reel.log" if args.type == "temps_reel" else "automatisation.log")
    with open(LOGS / ".verrou_maj", "w") as verrou:
        try:
            fcntl.flock(verrou, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            if args.type == "temps_reel":
                log.info("Une autre mise à jour est en cours : passage temps réel sauté")
                return
            log.info("Une autre mise à jour est en cours : on attend qu'elle se termine")
            fcntl.flock(verrou, fcntl.LOCK_EX)
        log.info("===== Mise à jour %s =====", args.type)
        try:
            {"quotidienne": quotidienne, "hebdomadaire": hebdomadaire, "temps_reel": temps_reel}[args.type]()
        except Exception as e:
            log.error("ÉCHEC de la mise à jour %s : %s", args.type, e)
            if args.type == "temps_reel":
                n = int(ECHECS.read_text() or 0) + 1 if ECHECS.exists() else 1
                ECHECS.write_text(str(n))
                if n == 3:
                    notifier(f"Flux temps réel en échec depuis 30 min : {e}. Voir etl/logs/temps_reel.log")
            else:
                notifier(f"Échec de la mise à jour {args.type} : {e}. Voir etl/logs/automatisation.log")
            sys.exit(1)
        log.info("===== Mise à jour %s réussie =====", args.type)


if __name__ == "__main__":
    main()
