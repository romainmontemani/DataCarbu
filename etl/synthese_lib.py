"""
Fonctions de calcul du notebook de synthèse (notebook_synthese.ipynb).
Le notebook reste lisible : il appelle ces fonctions et commente les résultats.
"""
from __future__ import annotations

import os
from datetime import datetime
from pathlib import Path

import numpy as np
import pandas as pd

ICI = Path(__file__).resolve().parent
CACHE = ICI / "synthese" / "cache"
CARBURANTS = {1: "Gazole", 2: "SP95", 3: "E85", 4: "GPLc", 5: "E10", 6: "SP98"}
VALIDITE_JOURS = 14          # un prix non mis à jour depuis plus de 14 jours n'est plus compté
HORIZON = 7


def connexion():
    import psycopg
    dsn = os.getenv("DATABASE_URL")
    if not dsn:
        from dotenv import load_dotenv
        load_dotenv(ICI / ".env")
        dsn = os.getenv("DATABASE_URL")
    if not dsn:
        raise SystemExit(
            "Adresse de la base introuvable : DATABASE_URL n'est pas défini.\n"
            f"Copiez {ICI / '.env.example'} en {ICI / '.env'} et complétez-le, par exemple :\n"
            "  DATABASE_URL=postgresql://UTILISATEUR:MOT_DE_PASSE@localhost:5433/NOM_BASE\n"
            "ou définissez la variable dans le terminal : export DATABASE_URL=...")
    if any(m in dsn for m in ("UTILISATEUR", "MOT_DE_PASSE", "NOM_BASE")):
        raise SystemExit(
            f"Le fichier {ICI / '.env'} contient encore les valeurs d'exemple.\n"
            "Remplacez UTILISATEUR, MOT_DE_PASSE et NOM_BASE par vos vrais identifiants PostgreSQL, puis enregistrez.")
    return psycopg.connect(dsn)


def _ecrire_cache(obj, fichier: Path):
    """Écriture atomique : un lecteur (l'application web) ne voit jamais un fichier à moitié écrit."""
    tmp = fichier.with_suffix(f".{os.getpid()}.tmp")
    pd.to_pickle(obj, tmp)
    os.replace(tmp, fichier)


def departement_du_cp(cp):
    if not isinstance(cp, str) or len(cp) != 5:
        return None
    if cp.startswith("97"):
        return cp[:3]
    if cp.startswith("20"):
        return "2A" if cp < "20200" else "2B"
    return cp[:2]


# ---------------------------------------------------------------------------
# Données
# ---------------------------------------------------------------------------
def stations(conn) -> pd.DataFrame:
    st = pd.read_sql("""
        SELECT s.id_pdv, s.latitude::float AS latitude, s.longitude::float AS longitude, s.pop, s.cp_source,
               c.id_departement, d.nom_departement, r.nom_region
        FROM station s
        LEFT JOIN commune c USING (id_commune)
        LEFT JOIN departement d USING (id_departement)
        LEFT JOIN region r USING (id_region)""", conn)
    manque = st["id_departement"].isna()
    st.loc[manque, "id_departement"] = st.loc[manque, "cp_source"].map(departement_du_cp)
    deps = pd.read_sql("SELECT d.id_departement, d.nom_departement, r.nom_region FROM departement d "
                       "JOIN region r USING (id_region)", conn).set_index("id_departement")
    st["nom_departement"] = st["id_departement"].map(deps["nom_departement"])
    st["nom_region"] = st["id_departement"].map(deps["nom_region"])
    return st


def prix_quotidiens_stations(conn, carburant_id: int, debut: str, rafraichir=False) -> pd.DataFrame:
    """Matrice jour × station du prix affiché (dernier prix connu, reporté au plus VALIDITE_JOURS jours).
    rafraichir=True ignore le cache et le réécrit (après un nouveau chargement de la base)."""
    fichier = CACHE / f"stations_{carburant_id}_{debut}.pkl"
    if fichier.exists() and not rafraichir:
        return pd.read_pickle(fichier)
    px = pd.read_sql("SELECT id_pdv, date_maj, prix::float AS prix FROM prix_carburant "
                     "WHERE carburant_id = %s AND date_maj >= %s::date - 30 ORDER BY date_maj",
                     conn, params=(carburant_id, debut))
    px["jour"] = px["date_maj"].dt.normalize()
    dernier = px.drop_duplicates(["id_pdv", "jour"], keep="last")
    m = dernier.pivot(index="jour", columns="id_pdv", values="prix")
    jours = pd.date_range(m.index.min(), m.index.max(), freq="D")
    m = m.reindex(jours).ffill(limit=VALIDITE_JOURS)
    m = m.loc[debut:].astype("float32")
    CACHE.mkdir(parents=True, exist_ok=True)
    _ecrire_cache(m, fichier)
    return m


def serie_departements(conn, debut="2025-01-01", rafraichir=False) -> pd.DataFrame:
    """Prix moyen quotidien par département et carburant (format long), + moyenne nationale."""
    st = stations(conn).set_index("id_pdv")
    lignes = []
    for cid, nom in CARBURANTS.items():
        m = prix_quotidiens_stations(conn, cid, debut, rafraichir)
        dep = st["id_departement"].reindex(m.columns)
        moy = m.T.groupby(dep.values).mean().T            # jour × département
        nb = m.T.groupby(dep.values).count().T
        long = moy.stack().rename("prix").to_frame().join(nb.stack().rename("nb_stations"))
        long.index.names = ["jour", "id_departement"]
        long = long.reset_index()
        long["carburant_id"], long["carburant"] = cid, nom
        nat = m.mean(axis=1).rename("prix").to_frame()
        nat["nb_stations"] = m.count(axis=1)
        nat = nat.reset_index().rename(columns={"index": "jour"})
        nat["id_departement"], nat["carburant_id"], nat["carburant"] = "FR", cid, nom
        lignes += [long, nat]
    return pd.concat(lignes, ignore_index=True)


def brent_eur(debut="2024-11-01") -> pd.Series:
    """Cours du Brent en €/baril (FRED, séries publiques DCOILBRENTEU et DEXUSEU), jours calendaires, valeur
    connue la veille (décalage d'un jour : on n'utilise que ce qui est publié au moment de la prévision)."""
    fichier = CACHE / f"brent_{datetime.now():%Y%m%d}.pkl"
    if fichier.exists():
        return pd.read_pickle(fichier)
    lire = lambda i: pd.read_csv(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={i}&cosd={debut}",
                                 index_col=0, parse_dates=True, na_values=".").iloc[:, 0]
    b = (lire("DCOILBRENTEU") / lire("DEXUSEU")).dropna()
    b = b.reindex(pd.date_range(b.index.min(), pd.Timestamp.today().normalize(), freq="D")).ffill().shift(1)
    b.name = "brent_eur"
    CACHE.mkdir(parents=True, exist_ok=True)
    _ecrire_cache(b, fichier)
    return b


# ---------------------------------------------------------------------------
# Modèle de prévision à 7 jours
# ---------------------------------------------------------------------------
def variables(serie: pd.DataFrame, brent: pd.Series | None = None, min_stations=5) -> pd.DataFrame:
    """Variables explicatives connues à la date t, et cible = prix(t+7) - prix(t)."""
    nat = serie[serie["id_departement"] == "FR"][["jour", "carburant_id", "prix"]].rename(columns={"prix": "nat"})
    d = serie[(serie["id_departement"] != "FR") & (serie["nb_stations"] >= min_stations)].copy()
    d = d.merge(nat, on=["jour", "carburant_id"])
    d = d.sort_values(["carburant_id", "id_departement", "jour"])
    g = d.groupby(["carburant_id", "id_departement"])
    for k in (1, 3, 7, 14, 28):
        d[f"dep_var_{k}j"] = d["prix"] - g["prix"].shift(k)
        d[f"nat_var_{k}j"] = d["nat"] - g["nat"].shift(k)
    d["ecart_nat"] = d["prix"] - d["nat"]
    d["ecart_nat_var_7j"] = d["ecart_nat"] - g["ecart_nat"].shift(7)
    d["jour_semaine"] = d["jour"].dt.dayofweek
    if brent is not None:
        b = brent.to_frame()
        for k in (7, 14, 28):
            b[f"brent_var_{k}j"] = b["brent_eur"].pct_change(k, fill_method=None) * 100
        d = d.merge(b.drop(columns="brent_eur"), left_on="jour", right_index=True, how="left")
    d["cible"] = g["prix"].shift(-HORIZON) - d["prix"]
    d["jour_cible"] = d["jour"] + pd.Timedelta(days=HORIZON)
    # le décalage par shift suppose des jours consécutifs : on écarte les ruptures de série
    d["continu"] = (g["jour"].shift(-HORIZON) - d["jour"]).dt.days == HORIZON
    return d


COLONNES_X = (["carburant_id", "jour_semaine", "ecart_nat", "ecart_nat_var_7j"]
              + [f"{p}_var_{k}j" for p in ("dep", "nat") for k in (1, 3, 7, 14, 28)]
              + [f"brent_var_{k}j" for k in (7, 14, 28)])


def modeles():
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.linear_model import RidgeCV
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler
    return {
        "Régression linéaire (ridge)": lambda: make_pipeline(StandardScaler(), RidgeCV(alphas=np.logspace(-2, 3, 12))),
        "Gradient boosting": lambda: HistGradientBoostingRegressor(
            max_iter=300, learning_rate=0.05, max_leaf_nodes=31, min_samples_leaf=200,
            categorical_features=[0], random_state=0),
    }


def backtest(d: pd.DataFrame, debut_test: str, refit="MS") -> pd.DataFrame:
    """Validation « à origine glissante » : chaque mois de la période de test, on réentraîne sur tout le passé
    disponible (cibles connues uniquement) puis on prévoit les jours du mois. Aucune information future n'est utilisée."""
    d = d.dropna(subset=COLONNES_X)
    test = d[(d["jour"] >= debut_test) & d["continu"] & d["cible"].notna()].copy()
    test["Référence (prix inchangé)"] = test["prix"]
    for nom in modeles():
        test[nom] = np.nan
    bornes = pd.date_range(debut_test, test["jour"].max() + pd.offsets.MonthBegin(1), freq=refit)
    for debut, fin in zip(bornes[:-1], bornes[1:]):
        # au jour `debut`, on ne connaît que les cibles dont la date cible est passée
        app = d[(d["jour_cible"] < debut) & d["continu"] & d["cible"].notna()]
        masque = (test["jour"] >= debut) & (test["jour"] < fin)
        for nom, fabrique in modeles().items():
            m = fabrique().fit(app[COLONNES_X], app["cible"])
            test.loc[masque, nom] = test.loc[masque, "prix"] + m.predict(test.loc[masque, COLONNES_X])
    test["reel"] = test["prix"] + test["cible"]
    return test


def scores(test: pd.DataFrame, par=None) -> pd.DataFrame:
    noms = ["Référence (prix inchangé)"] + list(modeles())
    def f(g):
        out = {}
        for n in noms:
            err = (g[n] - g["reel"]) * 100
            out[(n, "MAE")] = err.abs().mean()
            out[(n, "RMSE")] = np.sqrt((err ** 2).mean())
        return pd.Series(out)
    res = test.groupby(par).apply(f) if par else f(test).to_frame().T
    return res


def diebold_mariano(test: pd.DataFrame, modele: str, h=HORIZON) -> tuple[float, float]:
    """Test de Diebold-Mariano (perte absolue) sur la série quotidienne des écarts de perte moyens,
    variance HAC (Newey-West, h-1 retards) car les prévisions à 7 jours se chevauchent."""
    from scipy import stats
    perte = lambda n: (test[n] - test["reel"]).abs()
    dif = (perte(modele) - perte("Référence (prix inchangé)")).groupby(test["jour"]).mean()
    n, moy = len(dif), dif.mean()
    x = dif - moy
    var = (x ** 2).mean() + 2 * sum((1 - k / h) * (x[k:].values * x[:-k].values).mean() for k in range(1, h))
    dm = moy / np.sqrt(var / n)
    return dm, 2 * stats.t.sf(abs(dm), df=n - 1)


def previsions_finales(d: pd.DataFrame, modele: str) -> pd.DataFrame:
    """Entraîne sur tout l'historique et prévoit J+7 depuis la dernière date disponible."""
    dd = d.dropna(subset=COLONNES_X)
    dernier = dd["jour"].max()
    app = dd[dd["continu"] & dd["cible"].notna()]
    x = dd[dd["jour"] == dernier].copy()
    if modele == "Référence (prix inchangé)":
        x["prix_prevu"] = x["prix"]
    else:
        m = modeles()[modele]().fit(app[COLONNES_X], app["cible"])
        x["prix_prevu"] = x["prix"] + m.predict(x[COLONNES_X])
    x["modele"] = modele
    return x


DDL_PREVISION = """
    CREATE TABLE IF NOT EXISTS prevision_prix (
        date_calcul      timestamp    NOT NULL,             -- quand le calcul a été fait
        date_donnees     date         NOT NULL,             -- dernier jour de prix utilisé
        horizon_jours    smallint     NOT NULL,
        date_cible       date         NOT NULL,             -- jour prévu
        carburant_id     smallint     NOT NULL REFERENCES carburant (carburant_id),
        zone_type        text         NOT NULL CHECK (zone_type IN ('departement', 'national')),
        zone_code        varchar(3)   NOT NULL,             -- code département, ou 'FR'
        prix_prevu       numeric(6,3) NOT NULL,             -- €/L
        prix_dernier     numeric(6,3),                      -- prix moyen à date_donnees
        modele           text         NOT NULL,
        retenu           boolean      NOT NULL DEFAULT false, -- meilleur modèle en validation pour ce carburant
        mae_validation   numeric(6,3),                      -- erreur moyenne en validation (c€/L)
        PRIMARY KEY (date_donnees, horizon_jours, carburant_id, zone_type, zone_code, modele)
    )"""


def ajouter_national(prev: pd.DataFrame) -> pd.DataFrame:
    """Prévision nationale = moyenne des départements pondérée par le nombre de stations."""
    prev = prev.assign(zone_type="departement", zone_code=prev["id_departement"])
    w = prev.assign(px=prev["prix_prevu"] * prev["nb_stations"], pd_=prev["prix"] * prev["nb_stations"])
    nat = w.groupby(["modele", "carburant_id", "jour", "jour_cible"], as_index=False).agg(
        px=("px", "sum"), pd_=("pd_", "sum"), n=("nb_stations", "sum"))
    nat["prix_prevu"], nat["prix"] = nat["px"] / nat["n"], nat["pd_"] / nat["n"]
    nat["zone_type"], nat["zone_code"] = "national", "FR"
    return pd.concat([prev, nat[prev.columns.intersection(nat.columns)]], ignore_index=True)


def enregistrer_previsions(conn, prev: pd.DataFrame, date_calcul: datetime, retenus: dict, mae: dict) -> int:
    """Écrit les prévisions dans prevision_prix. Idempotent : relancer le calcul sur les mêmes données remplace
    les lignes au lieu de les dupliquer."""
    conn.execute(DDL_PREVISION)
    lignes = [(date_calcul, r.jour.date(), HORIZON, r.jour_cible.date(), int(r.carburant_id), r.zone_type,
               r.zone_code, round(float(r.prix_prevu), 3), round(float(r.prix), 3), r.modele,
               retenus[int(r.carburant_id)] == r.modele, round(float(mae[(int(r.carburant_id), r.modele)]), 3))
              for r in prev.itertuples()]
    with conn.cursor() as cur:
        cur.executemany("""
            INSERT INTO prevision_prix VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (date_donnees, horizon_jours, carburant_id, zone_type, zone_code, modele)
            DO UPDATE SET date_calcul = EXCLUDED.date_calcul, date_cible = EXCLUDED.date_cible,
                          prix_prevu = EXCLUDED.prix_prevu, prix_dernier = EXCLUDED.prix_dernier,
                          retenu = EXCLUDED.retenu, mae_validation = EXCLUDED.mae_validation""", lignes)
    conn.commit()
    return len(lignes)


# ---------------------------------------------------------------------------
# Prescriptif
# ---------------------------------------------------------------------------
def ecart_moins_cher_proche(conn, carburant_id: int, debut: str, rayon_km=5) -> pd.DataFrame:
    """Pour chaque station (route), prix moyen sur la période et écart avec la station la moins chère à moins de
    `rayon_km` km. Mesure l'économie possible en choisissant sa station dans un même secteur."""
    from scipy.spatial import cKDTree
    m = prix_quotidiens_stations(conn, carburant_id, "2025-01-01").loc[debut:]
    moy = m.mean().dropna().rename("prix")
    st = stations(conn).set_index("id_pdv")
    s = st.join(moy, how="inner").dropna(subset=["latitude", "longitude"])
    lat, lon = np.radians(s["latitude"]), np.radians(s["longitude"])
    xyz = np.c_[np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)]
    voisins = cKDTree(xyz).query_ball_point(xyz, 2 * np.sin(rayon_km / 6371 / 2))
    prix = s["prix"].to_numpy()
    s["min_secteur"] = [prix[v].min() for v in voisins]
    s["med_secteur"] = [np.median(prix[v]) for v in voisins]
    s["nb_secteur"] = [len(v) for v in voisins]
    return s
