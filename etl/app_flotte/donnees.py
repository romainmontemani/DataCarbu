"""
Sources de données de l'application Flask.

- Historique : la base PostgreSQL (mêmes calculs que le notebook de synthèse, via synthese_lib).
  Rechargé automatiquement quand un nouveau fichier a été chargé avec succès (table chargement_log).
- Direct : l'API officielle du flux instantané (data.economie.gouv.fr), rafraîchie toutes les 10 minutes
  par l'État. On l'interroge au plus une fois toutes les 10 minutes ; en cas d'échec on garde la dernière
  réponse valable et on le signale.
"""
from __future__ import annotations

import logging
import sys
import threading
import time
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import synthese_lib as L  # noqa: E402

log = logging.getLogger("flotte")

ORDRE = ["Gazole", "E10", "SP95", "SP98", "E85", "GPLc"]          # ordre d'affichage
ID = {nom: cid for cid, nom in L.CARBURANTS.items()}
URL_DIRECT = ("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/"
              "prix-des-carburants-en-france-flux-instantane-v2/exports/json")
CHAMPS_DIRECT = ["id", "adresse", "ville", "cp", "code_departement", "departement", "pop",
                 "carburants_rupture_temporaire"] + [f"{c.lower()}_{s}" for c in ORDRE for s in ("prix", "maj")]
DEBUT_CRISE, FIN_CRISE = "2026-03-01", "2026-10-31"


def _f(v, d=4):
    return None if v is None or pd.isna(v) else round(float(v), d)


# ---------------------------------------------------------------------------
# Historique (base)
# ---------------------------------------------------------------------------
class Historique:
    def __init__(self, verifier_toutes_les_s=900):
        self.verrou = threading.Lock()
        self.intervalle = verifier_toutes_les_s
        self.version = None          # dernier id_chargement OK pris en compte
        self.serie = None            # jour × département × carburant (format long)
        self.noms = {}               # code département -> nom
        self.ruptures = None
        self.brent = None
        self.charge_a = None
        self._derniere_verif = 0.0
        self._recalcul_en_cours = False

    @staticmethod
    def _version(conn):
        return conn.execute("SELECT max(id_chargement) FROM chargement_log WHERE statut = 'OK' AND fichier NOT LIKE 'instantane%%'").fetchone()[0]

    def charger(self, rafraichir=False):
        t0 = time.time()
        with L.connexion() as conn:
            version = self._version(conn)
            serie = L.serie_departements(conn, rafraichir=rafraichir)
            noms = dict(conn.execute("SELECT id_departement, nom_departement FROM departement").fetchall())
            rupt = pd.DataFrame(conn.execute(
                "SELECT date_trunc('month', rupture_debut)::date AS mois, count(*) AS n FROM rupture "
                "WHERE rupture_type = 'temporaire' AND rupture_debut >= '2025-01-01' GROUP BY 1 ORDER BY 1").fetchall(),
                columns=["mois", "n"])
        try:
            brent = L.brent_eur()
        except Exception as e:                      # FRED injoignable : le graphique du brut sera masqué
            log.warning("Cours du Brent indisponible : %s", e)
            brent = None
        rupt["mois"] = pd.to_datetime(rupt["mois"])
        rupt = rupt[rupt["mois"] <= serie["jour"].max()]
        with self.verrou:
            self.serie, self.noms, self.ruptures, self.brent = serie, noms, rupt, brent
            self.version, self.charge_a = version, datetime.now()
        log.info("Historique chargé en %.1f s (jusqu'au %s)", time.time() - t0, serie["jour"].max().date())

    def verifier(self):
        """Appelé à chaque requête : au plus toutes les `intervalle` s, regarde si la base a reçu un nouveau
        fichier ; si oui, recalcule l'historique en arrière-plan (les requêtes continuent d'être servies)."""
        if time.time() - self._derniere_verif < self.intervalle or self._recalcul_en_cours:
            return
        self._derniere_verif = time.time()
        try:
            with L.connexion() as conn:
                v = self._version(conn)
        except Exception as e:
            log.warning("Base injoignable : %s", e)
            return
        if v != self.version:
            self._recalcul_en_cours = True

            def tache():
                try:
                    self.charger(rafraichir=True)
                except Exception:
                    log.exception("Recalcul de l'historique impossible")
                finally:
                    self._recalcul_en_cours = False
            threading.Thread(target=tache, daemon=True).start()

    # --- vues -------------------------------------------------------------
    def dernier_jour(self):
        return self.serie["jour"].max()

    def departements(self):
        codes = sorted(self.serie.loc[self.serie["id_departement"] != "FR", "id_departement"].unique())
        return [{"code": c, "nom": self.noms.get(c, c)} for c in codes]

    def courbe(self, carburant: str, dep: str | None, jours: int | None):
        s = self.serie[self.serie["carburant"] == carburant]
        if jours:
            s = s[s["jour"] > self.dernier_jour() - pd.Timedelta(days=jours)]
        nat = s[s["id_departement"] == "FR"].set_index("jour")["prix"]
        loc = s[s["id_departement"] == dep].set_index("jour")["prix"] if dep else None
        hebdo = jours is None or jours > 120
        if hebdo:                                     # au-delà de 4 mois : une valeur par semaine (lisible)
            nat = nat.resample("W-MON", label="left", closed="left").mean()
            loc = loc.resample("W-MON", label="left", closed="left").mean() if loc is not None else None
        out = {"pas": "semaine" if hebdo else "jour", "dates": [d.strftime("%Y-%m-%d") for d in nat.index],
               "national": [_f(v) for v in nat.values]}
        if loc is not None:
            out["departement"] = [_f(v) for v in loc.reindex(nat.index).values]
        out["crise"] = [DEBUT_CRISE, FIN_CRISE] if carburant == "Gazole" else None
        return out

    def classement(self, carburant: str, jours=30, min_stations=5):
        s = self.serie[(self.serie["carburant"] == carburant)
                       & (self.serie["jour"] > self.dernier_jour() - pd.Timedelta(days=jours))]
        nat = s[s["id_departement"] == "FR"]["prix"].mean()
        d = s[(s["id_departement"] != "FR") & (s["nb_stations"] >= min_stations)].groupby("id_departement")["prix"].mean()
        d = d.sort_values()
        return {"jours": jours, "national": _f(nat),
                "departements": [{"code": c, "nom": self.noms.get(c, c), "prix": _f(p), "ecart": _f(p - nat)}
                                 for c, p in d.items()]}

    def diagnostic(self):
        nat = self.serie[(self.serie["carburant"] == "Gazole") & (self.serie["id_departement"] == "FR")]
        nat = nat.set_index("jour")["prix"]
        mois = nat.resample("MS").mean()
        out = {"mois": [d.strftime("%Y-%m") for d in mois.index], "gazole_ht": [_f(v / 1.2) for v in mois.values],
               "brut": None, "ruptures": {"mois": [d.strftime("%Y-%m") for d in self.ruptures["mois"]],
                                          "n": [int(v) for v in self.ruptures["n"]]},
               "crise": [DEBUT_CRISE, FIN_CRISE]}
        if self.brent is not None:
            out["brut"] = [_f(v) for v in (self.brent / 159).resample("MS").mean().reindex(mois.index).values]
        return out


def previsions(zone: str):
    """Dernières prévisions à 7 jours (modèle retenu) pour la France ('FR') ou un département."""
    with L.connexion() as conn:
        lignes = conn.execute("""
            SELECT c.carburant, p.date_donnees, p.date_cible, p.prix_dernier, p.prix_prevu, p.mae_validation, p.modele
            FROM prevision_prix p JOIN carburant c USING (carburant_id)
            WHERE p.retenu AND p.zone_code = %s
              AND p.date_donnees = (SELECT max(date_donnees) FROM prevision_prix)""", (zone,)).fetchall()
    res = [{"carburant": c, "date_donnees": str(dd), "date_cible": str(dc), "prix_dernier": _f(pd_, 3),
            "prix_prevu": _f(pp, 3), "erreur_cts": _f(m, 2), "reference": m_ == "Référence : prix inchangé"}
           for c, dd, dc, pd_, pp, m, m_ in lignes]
    return sorted(res, key=lambda r: ORDRE.index(r["carburant"]) if r["carburant"] in ORDRE else 99)


# ---------------------------------------------------------------------------
# Direct (API officielle)
# ---------------------------------------------------------------------------
class Direct:
    def __init__(self, duree_cache_s=600, validite_jours=L.VALIDITE_JOURS):
        self.verrou = threading.Lock()
        self.duree = duree_cache_s
        self.validite = pd.Timedelta(days=validite_jours)
        self.table = None             # une ligne par station × carburant au prix valide
        self.ruptures = {}
        self.recupere_a = None
        self.erreur = None
        self._essai = 0.0
        self.session = requests.Session()
        self.session.headers["User-Agent"] = "DataCarbu-flotte/1.0"

    def _telecharger(self):
        r = self.session.get(URL_DIRECT, params={"select": ",".join(CHAMPS_DIRECT)}, timeout=60)
        r.raise_for_status()
        brut = pd.DataFrame(r.json())
        lignes = []
        for nom in ORDRE:
            p, m = f"{nom.lower()}_prix", f"{nom.lower()}_maj"
            if p not in brut:
                continue
            x = brut[["id", "adresse", "ville", "cp", "code_departement", "departement", "pop", p, m]].rename(
                columns={p: "prix", m: "maj"}).dropna(subset=["prix", "maj"])
            # les dates de l'API sont l'heure de Paris étiquetée à tort +00:00 : on garde l'heure telle quelle
            x["maj"] = pd.to_datetime(x["maj"].astype(str).str[:19], errors="coerce")
            x["carburant"] = nom
            lignes.append(x)
        t = pd.concat(lignes, ignore_index=True)
        t["prix"] = pd.to_numeric(t["prix"], errors="coerce")
        maintenant = pd.Timestamp.now(tz="Europe/Paris").tz_localize(None)
        t = t[(t["maj"] >= maintenant - self.validite) & t["prix"].between(0.3, 4)]   # même règle que l'historique
        rupt = {}
        for v in brut["carburants_rupture_temporaire"].dropna():
            for c in (v if isinstance(v, list) else str(v).replace(";", ",").split(",")):
                c = c.strip()
                if c:
                    rupt[c] = rupt.get(c, 0) + 1
        return t, rupt, len(brut)

    def obtenir(self):
        """Renvoie les données en direct, en les rafraîchissant si elles ont plus de `duree` secondes."""
        with self.verrou:
            frais = self.recupere_a and (datetime.now() - self.recupere_a).total_seconds() < self.duree
            # après un échec, on ne réessaie pas plus d'une fois par minute
            if not frais and time.time() - self._essai > 60:
                self._essai = time.time()
                try:
                    self.table, self.ruptures, self.nb_stations = self._telecharger()
                    self.recupere_a, self.erreur = datetime.now(), None
                except Exception as e:
                    log.warning("API temps réel indisponible : %s", e)
                    self.erreur = str(e)
            return self.table

    def resume(self, carburant: str, dep: str | None, n_stations=5):
        t = self.obtenir()
        if t is None:
            return {"disponible": False, "erreur": self.erreur}
        nat = t.groupby("carburant")["prix"].agg(["mean", "count"])
        out = {
            "disponible": True,
            "erreur": self.erreur,      # renseigné si le dernier rafraîchissement a échoué (données plus anciennes)
            "recupere_a": self.recupere_a.isoformat(timespec="seconds"),
            "derniere_maj": t["maj"].max().isoformat(timespec="minutes"),
            "national": {c: {"prix": _f(nat.loc[c, "mean"]), "stations": int(nat.loc[c, "count"])}
                         for c in ORDRE if c in nat.index},
            "ruptures": {c: self.ruptures.get(c, 0) for c in ORDRE},
        }
        if dep:
            d = t[(t["code_departement"] == dep) & (t["carburant"] == carburant)].sort_values("prix")
            out["departement"] = {
                "code": dep, "prix": _f(d["prix"].mean()), "stations": int(len(d)),
                "moins_cheres": [{"adresse": r.adresse, "ville": r.ville, "cp": r.cp, "prix": _f(r.prix, 3),
                                  "autoroute": r.pop == "A", "maj": r.maj.isoformat(timespec="minutes")}
                                 for r in d.head(n_stations).itertuples()],
            }
        return out


def json_safe(o):
    if isinstance(o, dict):
        return {k: json_safe(v) for k, v in o.items()}
    if isinstance(o, list):
        return [json_safe(v) for v in o]
    if isinstance(o, float) and not np.isfinite(o):
        return None
    return o
