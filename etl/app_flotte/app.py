"""
Application web du gestionnaire de flotte (Flask).

Lancement (depuis le dossier etl/, avec DATABASE_URL défini ou un fichier etl/.env) :
    python app_flotte/app.py                 # http://127.0.0.1:5000
    python app_flotte/app.py --port 8000 --hote 0.0.0.0

La page interroge les routes /api/... : historique et prévisions depuis la base, prix en direct depuis
l'API officielle (rafraîchie toutes les 10 minutes). Les graphiques se mettent à jour sans recharger la page.
"""
from __future__ import annotations

import argparse
import logging
import threading

from flask import Flask, abort, jsonify, render_template, request

from donnees import ORDRE, Direct, Historique, json_safe, previsions

PERIODES = {"90": 90, "365": 365, "tout": None}


def creer_app(historique: Historique | None = None, direct: Direct | None = None) -> Flask:
    app = Flask(__name__)
    app.json.ensure_ascii = False
    hist = historique or Historique()
    if hist.serie is None:
        hist.charger()
    live = direct or Direct()
    threading.Thread(target=live.obtenir, daemon=True).start()   # 1er appel à l'API dès le démarrage
    deps_valides = {d["code"] for d in hist.departements()}

    def carburant():
        c = request.args.get("carburant", "Gazole")
        if c not in ORDRE:
            abort(400, "carburant inconnu")
        return c

    def departement():
        d = request.args.get("dep") or None
        if d is not None and d not in deps_valides:
            abort(400, "département inconnu")
        return d

    @app.before_request
    def _verifier_base():
        if request.path.startswith("/api/"):
            hist.verifier()

    @app.after_request
    def _entetes(r):
        r.headers["X-Content-Type-Options"] = "nosniff"
        if request.path.startswith("/api/"):
            r.headers["Cache-Control"] = "no-store"
        return r

    @app.get("/")
    def accueil():
        return render_template("index.html", carburants=ORDRE, departements=hist.departements(),
                               dernier_jour=hist.dernier_jour())

    @app.get("/api/historique")
    def api_historique():
        p = request.args.get("periode", "365")
        if p not in PERIODES:
            abort(400, "période inconnue")
        return jsonify(json_safe(hist.courbe(carburant(), departement(), PERIODES[p])))

    @app.get("/api/departements")
    def api_departements():
        return jsonify(json_safe(hist.classement(carburant())))

    @app.get("/api/previsions")
    def api_previsions():
        return jsonify(json_safe({"zone": departement() or "FR", "lignes": previsions(departement() or "FR")}))

    @app.get("/api/diagnostic")
    def api_diagnostic():
        return jsonify(json_safe(hist.diagnostic()))

    @app.get("/api/direct")
    def api_direct():
        return jsonify(json_safe(live.resume(carburant(), departement())))

    @app.get("/api/etat")
    def api_etat():
        return jsonify({"historique_jusqu_au": str(hist.dernier_jour().date()),
                        "historique_charge_a": hist.charge_a.isoformat(timespec="seconds"),
                        "direct_recupere_a": live.recupere_a.isoformat(timespec="seconds") if live.recupere_a else None,
                        "direct_erreur": live.erreur})

    @app.errorhandler(400)
    def _400(e):
        return jsonify({"erreur": e.description}), 400

    return app


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Application web du gestionnaire de flotte")
    a.add_argument("--hote", default="127.0.0.1")
    a.add_argument("--port", type=int, default=5000)
    a.add_argument("--debug", action="store_true")
    args = a.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    creer_app().run(host=args.hote, port=args.port, debug=args.debug, threaded=True)
