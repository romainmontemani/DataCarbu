"""
Planificateur du conteneur « pipeline » (production, Docker/Coolify) : remplace launchd.

    python automatisation/planificateur.py

Lance mise_a_jour.py aux mêmes heures qu'en local (heure de Paris, variable TZ) :
  temps_reel    toutes les 10 minutes ;
  quotidienne   une fois par jour à partir de 7 h ;
  hebdomadaire  le lundi à partir de 8 h.
Une tâche manquée (conteneur arrêté) est rattrapée au démarrage ; c'est sans risque, car le chargement est
idempotent (INV-1). Les dernières exécutions sont gardées dans logs/.planificateur.json (volume persistant)
pour ne pas relancer le notebook hebdomadaire à chaque redémarrage. Le verrou de mise_a_jour.py reste
la seule protection contre deux écritures simultanées.
"""
from __future__ import annotations

import json
import logging
import signal
import subprocess
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

ICI = Path(__file__).resolve().parent
MISE_A_JOUR = ICI / "mise_a_jour.py"
ETAT = ICI.parent / "logs" / ".planificateur.json"
INTERVALLE_TEMPS_REEL = timedelta(minutes=10)
HEURE_QUOTIDIENNE = 7
HEURE_HEBDOMADAIRE = 8   # le lundi
log = logging.getLogger("planificateur")


def taches_dues(maintenant: datetime, derniers: dict[str, datetime]) -> list[str]:
    """Tâches à lancer maintenant, dans l'ordre (le fichier annuel avant les prévisions, puis le flux)."""
    dues = []
    q = derniers.get("quotidienne")
    if maintenant.hour >= HEURE_QUOTIDIENNE and (q is None or q.date() < maintenant.date()):
        dues.append("quotidienne")
    h = derniers.get("hebdomadaire")
    lundi = maintenant - timedelta(days=maintenant.weekday())
    if (maintenant.weekday() > 0 or maintenant.hour >= HEURE_HEBDOMADAIRE) \
            and (h is None or h.date() < lundi.date()):
        dues.append("hebdomadaire")
    t = derniers.get("temps_reel")
    if t is None or maintenant - t >= INTERVALLE_TEMPS_REEL:
        dues.append("temps_reel")
    return dues


def lire_etat() -> dict[str, datetime]:
    try:
        return {k: datetime.fromisoformat(v) for k, v in json.loads(ETAT.read_text()).items()}
    except (OSError, ValueError):
        return {}


def ecrire_etat(derniers: dict[str, datetime]):
    ETAT.parent.mkdir(exist_ok=True)
    ETAT.write_text(json.dumps({k: v.isoformat(timespec="seconds") for k, v in derniers.items()}))


def main():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s")
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))   # arrêt propre du conteneur
    derniers = lire_etat()
    log.info("Planificateur démarré ; dernières exécutions : %s",
             {k: v.isoformat(timespec="minutes") for k, v in derniers.items()} or "aucune")
    while True:
        for tache in taches_dues(datetime.now(), derniers):
            # noté au lancement, même en cas d'échec : l'échec est journalisé et la tâche repasse au créneau suivant
            derniers[tache] = datetime.now()
            ecrire_etat(derniers)
            code = subprocess.run([sys.executable, str(MISE_A_JOUR), tache], cwd=ICI.parent).returncode
            if code != 0:
                log.error("%s terminée avec le code %s", tache, code)
        time.sleep(30)


if __name__ == "__main__":
    main()
