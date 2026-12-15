#!/usr/bin/env python3
"""
Exploration des API publiques et comparaison avec notre base DataCarbu.

API interrogées (gratuites, sans clé) :
    - Prix des carburants, flux instantané v2 (data.economie.gouv.fr, Opendatasoft Explore v2.1)
    - API Géo (geo.api.gouv.fr) : communes, départements, régions, population
    - API Adresse / Géoplateforme (data.geopf.fr/geocodage) : géocodage des adresses des stations

« Notre base » = l'export CSV de la base (station.csv, commune.csv, ...) du dossier --base,
ou directement PostgreSQL si --dsn est fourni.

Sorties dans exploration/AAAA-MM-JJ/ : rapport.md (synthèse) + un CSV par écart, pour analyse.

    python explorer_api.py                       # compare avec les CSV du dossier parent
    python explorer_api.py --sans-geocodage      # plus rapide (saute l'API Adresse)
"""
from __future__ import annotations

import argparse
import io
import json
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import requests

ICI = Path(__file__).resolve().parent
URL_CARBU = ("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/"
             "prix-des-carburants-en-france-flux-instantane-v2")
URL_GEO = "https://geo.api.gouv.fr"
URL_GEOCODAGE_CSV = "https://data.geopf.fr/geocodage/search/csv"
CARBURANTS = {"gazole": 1, "sp95": 2, "e85": 3, "gplc": 4, "e10": 5, "sp98": 6}

session = requests.Session()
session.headers["User-Agent"] = "DataCarbu-exploration/1.0"


def get(url, **params):
    for essai in range(4):
        r = session.get(url, params=params, timeout=120)
        if r.status_code in (429, 502, 503, 504):
            time.sleep(2 ** essai)
            continue
        r.raise_for_status()
        return r
    r.raise_for_status()


def norm(v) -> str:
    if v is None or (isinstance(v, float) and np.isnan(v)) or v is pd.NA:
        return ""
    v = unicodedata.normalize("NFKD", str(v)).encode("ascii", "ignore").decode().upper()
    v = re.sub(r"[^A-Z0-9 ]", " ", v)
    v = re.sub(r"\bSTE\b", "SAINTE", re.sub(r"\bST\b", "SAINT", v))
    return re.sub(r"\s+", " ", v).strip()


def liste_json(x) -> list:
    """Champs JSON issus du XML : un objet seul quand il n'y a qu'un élément, une liste sinon."""
    if not isinstance(x, str):
        return []
    v = json.loads(x)
    return v if isinstance(v, list) else [v]


def distance_m(lat1, lon1, lat2, lon2):
    """Distance haversine en mètres (vectorisée)."""
    lat1, lon1, lat2, lon2 = (np.radians(pd.to_numeric(x, errors="coerce").astype(float)) for x in (lat1, lon1, lat2, lon2))
    a = np.sin((lat2 - lat1) / 2) ** 2 + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    return 6_371_000 * 2 * np.arcsin(np.sqrt(a))


# ---------------------------------------------------------------------------
# Notre base
# ---------------------------------------------------------------------------
def lire_base(args) -> dict[str, pd.DataFrame]:
    tables = ["station", "commune", "departement", "region", "prix_carburant", "proposer_service", "service", "fermeture"]
    if args.dsn:
        import psycopg
        with psycopg.connect(args.dsn) as conn:
            return {t: pd.read_sql(f"SELECT * FROM {t}", conn).astype("string") for t in tables}
    return {t: pd.read_csv(args.base / f"{t}.csv", dtype="string") for t in tables}


# ---------------------------------------------------------------------------
# 1. API Prix des carburants
# ---------------------------------------------------------------------------
def api_carburants() -> tuple[pd.DataFrame, dict]:
    meta = get(URL_CARBU).json()
    df = pd.DataFrame(get(f"{URL_CARBU}/exports/json").json())
    info = {
        "maj_jeu_de_donnees": meta["metas"]["default"].get("data_processed"),
        "nb_enregistrements": len(df),
        "champs": [(f["name"], f["type"], f.get("label")) for f in meta["fields"]],
    }
    return df, info


def comparer_carburants(api: pd.DataFrame, base: dict, rapport: list, sortie: Path):
    st = base["station"].copy()
    st["id_pdv"] = st["id_pdv"].astype("Int64")
    api = api.copy()
    api["id"] = api["id"].astype("Int64")
    rapport.append("## 1. API Prix des carburants (flux instantané v2)\n")

    # --- Format ---
    nb_objets_seuls = api["prix"].dropna().map(lambda x: isinstance(json.loads(x), dict)).sum()
    exemple = liste_json(api["prix"].dropna().iloc[0])[0]
    maj_brute = exemple["@maj"]
    ligne = api[api["prix"] == api["prix"].dropna().iloc[0]].iloc[0]
    maj_api = ligne[f"{exemple['@nom'].lower()}_maj"]
    # le flux est en heure de Paris : on compare la date la plus récente à l'heure de publication
    maj_max = max(p["@maj"] for x in api["prix"] for p in liste_json(x))
    rapport += [
        "### Format\n",
        "| Sujet | API | Notre base |", "|---|---|---|",
        "| Structure | 1 ligne par station, **1 colonne par carburant** (`gazole_prix`, `gazole_maj`…) "
        "+ copies JSON brutes du XML (`prix`, `rupture`, `horaires`, `services`) | 1 ligne par relevé (`prix_carburant`) |",
        "| Coordonnées | `latitude`/`longitude` en **texte ×100 000** (comme le XML) + `geom` en degrés décimaux | degrés décimaux |",
        f"| Dates | `{maj_api}` dans les colonnes typées, alors que le relevé brut indique `{maj_brute}` : "
        f"l'heure de Paris est **étiquetée UTC** (+00:00). Le relevé le plus récent ({maj_max}) est postérieur à "
        "l'heure UTC de publication du jeu, ce qui le confirme. | timestamp sans fuseau (heure de Paris) |",
        "| Automate 24/24 | `Oui` / `Non` | 1 / vide |",
        "| Services | liste JSON de libellés | table `proposer_service` (identifiants) |",
        "| Horaires | JSON brut (`horaires`) + texte (`horaires_jour`, souvent vide) | texte « Lundi 06.30-20.00 ; … » |",
        "| Géographie | `departement`, `code_departement`, `region`, `code_region` déjà joints | via `commune` → `departement` → `region` |",
        "| Commune | `ville` en texte libre + `cp`, **pas de code INSEE** | `id_commune` (identifiant interne, pas de code INSEE) |",
        f"| Champs JSON `prix`, `rupture`… | **liste, ou objet seul quand il n'y a qu'un élément** "
        f"({nb_objets_seuls:,} stations n'ont qu'un prix) : à traiter des deux façons | — |",
        "| Fermetures | **absentes** (pas de champ `fermeture`) | table `fermeture` |",
        "| Ruptures | type + début, **pas de date de fin** | début, fin, type |",
        f"| Fraîcheur | jeu mis à jour le {info_maj(api)} | photographie du chargement |", "",
    ]

    # --- Stations ---
    ids_api, ids_base = set(api["id"].dropna()), set(st["id_pdv"].dropna())
    nouvelles = api[api["id"].isin(ids_api - ids_base)]
    absentes = st[st["id_pdv"].isin(ids_base - ids_api)].copy()
    fe = base["fermeture"].copy()
    fe["id_pdv"] = fe["id_pdv"].astype("Int64")
    derniere_fe = fe.sort_values("fermeture_debut").drop_duplicates("id_pdv", keep="last").set_index("id_pdv")
    absentes["fermeture_connue"] = absentes["id_pdv"].map(derniere_fe["fermeture_type"]).fillna("aucune")
    dernier_prix = base["prix_carburant"].assign(id_pdv=lambda d: d["id_pdv"].astype("Int64")) \
        .groupby("id_pdv")["date_maj"].max()
    absentes["dernier_prix_en_base"] = absentes["id_pdv"].map(dernier_prix)
    nouvelles[["id", "cp", "ville", "adresse", "pop", "latitude", "longitude"]].to_csv(sortie / "stations_nouvelles.csv", index=False)
    absentes.to_csv(sortie / "stations_absentes_de_l_api.csv", index=False)

    communes = st.merge(api, left_on="id_pdv", right_on="id", suffixes=("_base", "_api"))
    communes["distance_m"] = distance_m(communes["latitude_base"], communes["longitude_base"],
                                        communes["geom"].str["lat"], communes["geom"].str["lon"]).round()
    communes["adresse_differente"] = communes["adresse_base"].map(norm) != communes["adresse_api"].map(norm)
    communes["pop_differente"] = communes["pop_base"].fillna("") != communes["pop_api"].fillna("")
    communes["automate_different"] = (communes["automate_24_24"].fillna("0") == "1") != (communes["horaires_automate_24_24"] == "Oui")

    # services
    svc = base["proposer_service"].merge(base["service"], on="id_service")
    svc_base = svc.groupby(svc["id_pdv"].astype("Int64"))["libelle"].agg(set)
    svc_api = communes.set_index("id_pdv")["services_service"].map(lambda l: set(l) if isinstance(l, list) else set())
    diff_svc = pd.DataFrame({"base": svc_base.reindex(svc_api.index).map(lambda s: s if isinstance(s, set) else set()),
                             "api": svc_api})
    diff_svc = diff_svc[diff_svc["base"] != diff_svc["api"]]
    diff_svc.assign(en_plus_api=diff_svc["api"] - diff_svc["base"], en_moins_api=diff_svc["base"] - diff_svc["api"]) \
        .drop(columns=["base", "api"]).to_csv(sortie / "services_differents.csv")
    libelles_inconnus = sorted(set().union(*svc_api) - set(base["service"]["libelle"]))

    # carburants proposés : relevés datés en base vs prix présents dans l'API
    px = base["prix_carburant"]
    px = px[px["date_maj"].notna()]
    carb_base = px.groupby(px["id_pdv"].astype("Int64"))["carburant_id"].agg(lambda s: set(map(int, s)))
    carb_api = communes.set_index("id_pdv").apply(
        lambda r: {i for n, i in CARBURANTS.items() if pd.notna(r.get(f"{n}_prix"))}, axis=1)
    carb = pd.DataFrame({"base": carb_base.reindex(carb_api.index), "api": carb_api})
    carb["base"] = carb["base"].map(lambda s: s if isinstance(s, set) else set())
    carb_diff = carb[carb["base"] != carb["api"]]
    carb_diff.assign(ajoutes=carb_diff["api"] - carb_diff["base"], retires=carb_diff["base"] - carb_diff["api"]) \
        .drop(columns=["base", "api"]).to_csv(sortie / "carburants_differents.csv")

    loin = communes[communes["distance_m"] > 500]
    loin[["id_pdv", "adresse_base", "adresse_api", "latitude_base", "longitude_base", "distance_m"]] \
        .sort_values("distance_m", ascending=False).to_csv(sortie / "stations_deplacees_500m.csv", index=False)
    communes.loc[communes["adresse_differente"], ["id_pdv", "adresse_base", "adresse_api"]] \
        .to_csv(sortie / "adresses_differentes.csv", index=False)

    rapport += [
        "### Stations\n",
        "| | Nombre |", "|---|---|",
        f"| Stations dans notre base | {len(ids_base):,} |",
        f"| Stations dans l'API | {len(ids_api):,} |",
        f"| Stations présentes des deux côtés | {len(communes):,} |",
        f"| **Nouvelles** (dans l'API, pas en base) | **{len(nouvelles):,}** |",
        f"| **Absentes de l'API** (fermées ou sorties du flux) | **{len(absentes):,}** |",
        f"| … dont fermeture définitive connue en base | {(absentes['fermeture_connue'] == 'D').sum():,} |",
        f"| … dont fermeture temporaire connue en base | {(absentes['fermeture_connue'] == 'T').sum():,} |",
        f"| … sans aucune fermeture enregistrée | {(absentes['fermeture_connue'] == 'aucune').sum():,} |",
        f"| … qui avaient un prix daté dans notre base (vraies disparitions récentes) | "
        f"{absentes['dernier_prix_en_base'].notna().sum():,} |",
        "", f"Notre base contient {(~st['id_pdv'].isin(dernier_prix.dropna().index)).sum():,} stations **sans aucun prix daté** : "
        "ce sont des stations inactives héritées du fichier source. Elles expliquent presque toutes les "
        "« absentes de l'API ». Il faudrait les marquer comme inactives plutôt que de les mélanger aux stations en service.",
        "", "Sur les stations présentes des deux côtés :\n",
        "| Écart | Stations |", "|---|---|",
        f"| Coordonnées absentes en base | {communes['latitude_base'].isna().sum():,} |",
        f"| Position décalée de plus de 500 m | {len(loin):,} |",
        f"| Position décalée de plus de 5 km | {(communes['distance_m'] > 5000).sum():,} |",
        f"| Adresse différente (après normalisation) | {communes['adresse_differente'].sum():,} |",
        f"| Type de zone `pop` (R/A) différent | {communes['pop_differente'].sum():,} |",
        f"| Indicateur automate 24/24 différent | {communes['automate_different'].sum():,} |",
        f"| Services différents | {len(diff_svc):,} |",
        f"| Carburants proposés différents | {len(carb_diff):,} |",
        f"| Distance médiane base ↔ API | {communes['distance_m'].median():.0f} m |", "",
    ]
    if libelles_inconnus:
        rapport.append(f"Libellés de services de l'API absents de notre table `service` : {', '.join(libelles_inconnus)}.\n")

    # prix moyens (indication de l'évolution depuis le dernier chargement)
    base_moy = px.assign(prix=px["prix"].astype(float), carburant_id=px["carburant_id"].astype(int)) \
        .groupby("carburant_id")["prix"].mean()
    rapport += ["### Prix moyens\n", "| Carburant | Notre base | API (maintenant) | Stations base / API |", "|---|---|---|---|"]
    for n, i in CARBURANTS.items():
        rapport.append(f"| {n.upper()} | {base_moy.get(i, float('nan')):.3f} € | {api[f'{n}_prix'].mean():.3f} € | "
                       f"{(px['carburant_id'].astype(int) == i).sum():,} / {api[f'{n}_prix'].notna().sum():,} |")
    rapport.append(f"\nDernier relevé en base : {px['date_maj'].max()}. Les écarts de prix reflètent surtout "
                   "l'ancienneté de notre photographie.\n")
    return communes


def info_maj(api) -> str:
    return info_carbu.get("maj_jeu_de_donnees", "?")


# ---------------------------------------------------------------------------
# 2. API Géo
# ---------------------------------------------------------------------------
def comparer_geo(base: dict, rapport: list, sortie: Path):
    rapport.append("## 2. API Géo (communes, départements, régions)\n")
    com_api = pd.DataFrame(get(f"{URL_GEO}/communes", fields="nom,code,codesPostaux,population,codeDepartement,codeRegion",
                               format="json").json())
    dep_api = pd.DataFrame(get(f"{URL_GEO}/departements").json())
    reg_api = pd.DataFrame(get(f"{URL_GEO}/regions").json())

    com = base["commune"].copy()
    com["cle"] = com["id_departement"] + "|" + com["ville"].map(norm)
    com_api["cle"] = com_api["codeDepartement"] + "|" + com_api["nom"].map(norm)
    m = com.merge(com_api.drop_duplicates("cle"), on="cle", how="outer", indicator=True)
    seulement_base = m[m["_merge"] == "left_only"]
    seulement_api = m[m["_merge"] == "right_only"]
    deux = m[m["_merge"] == "both"].copy()
    deux["pop_base"] = pd.to_numeric(deux["population_x"])
    deux["pop_api"] = pd.to_numeric(deux["population_y"])
    deux["ecart_pop_pct"] = ((deux["pop_api"] - deux["pop_base"]) / deux["pop_base"] * 100).round(1)
    cp_vide = deux["cp"].isna()
    cp_faux = deux["cp"].notna() & ~deux.apply(lambda r: r["cp"] in (r["codesPostaux"] or []) if r["cp"] is not pd.NA else True, axis=1)

    seulement_base[["id_commune", "ville", "id_departement", "population_x"]] \
        .to_csv(sortie / "communes_absentes_api_geo.csv", index=False)
    seulement_api[["code", "nom", "codeDepartement", "population_y", "codesPostaux"]] \
        .to_csv(sortie / "communes_absentes_base.csv", index=False)
    deux[["id_commune", "ville", "code", "cp", "codesPostaux", "pop_base", "pop_api", "ecart_pop_pct"]] \
        .to_csv(sortie / "communes_correspondance_insee.csv", index=False)

    # stations rattachées à une commune qui n'existe plus dans l'API Géo
    st = base["station"]
    st_orph = st[st["id_commune"].isin(seulement_base["id_commune"])]

    # codes région : « 1 » chez nous, « 01 » dans l'API -> on compare sur 2 caractères et on signale le format
    code_region_diff = (base["region"]["id_region"].str.len() < 2).sum()
    base_reg = base["region"].assign(id_region=base["region"]["id_region"].str.zfill(2))
    base_dep = base["departement"].assign(id_region=base["departement"]["id_region"].str.zfill(2))
    dep = base_dep.merge(dep_api, left_on="id_departement", right_on="code", how="outer", indicator=True)
    dep_diff = dep[(dep["_merge"] != "both") | (dep["nom_departement"] != dep["nom"]) | (dep["id_region"] != dep["codeRegion"])]
    reg = base_reg.merge(reg_api, left_on="id_region", right_on="code", how="outer", indicator=True)
    reg_diff = reg[(reg["_merge"] != "both") | (reg["nom_region"] != reg["nom"])]

    rapport += [
        "| | Notre base | API Géo |", "|---|---|---|",
        f"| Communes | {len(com):,} | {len(com_api):,} |",
        f"| Départements | {len(base['departement'])} | {len(dep_api)} |",
        f"| Régions | {len(base['region'])} | {len(reg_api)} |", "",
        "| Écart sur les communes | Nombre |", "|---|---|",
        f"| Rapprochées (même département + même nom) | {len(deux):,} |",
        f"| **En base mais plus dans l'API** (communes fusionnées / déléguées) | **{len(seulement_base):,}** |",
        f"| … auxquelles des stations sont rattachées | {len(st_orph):,} stations |",
        f"| Dans l'API mais pas en base (nouvelles communes, noms changés) | {len(seulement_api):,} |",
        f"| Code postal vide en base, disponible dans l'API | {cp_vide.sum():,} |",
        f"| Code postal en base absent des CP de la commune dans l'API | {cp_faux.sum():,} |",
        f"| Population différente de plus de 5 % | {(deux['ecart_pop_pct'].abs() > 5).sum():,} |",
        f"| Écart total de population | base {deux['pop_base'].sum():,.0f} / API {deux['pop_api'].sum():,.0f} |",
        f"| Départements différents (nom ou région) | {len(dep_diff)} |",
        f"| Régions différentes | {len(reg_diff)} |", "",
        f"Format : nos codes région d'outre-mer sont sur 1 chiffre (`1` pour la Guadeloupe), l'API les donne sur "
        f"2 caractères (`01`). {code_region_diff} régions concernées. Il faut aligner nos codes sur le format "
        "officiel pour pouvoir joindre avec l'API.\n",
        "**Champ manquant chez nous : le code INSEE** (`code`). C'est l'identifiant officiel, stable, utilisé par "
        "toutes les autres API (Géo, Adresse, INSEE). Notre `id_commune` est un numéro interne. "
        "Le fichier `communes_correspondance_insee.csv` donne la correspondance pour les communes rapprochées.\n",
    ]
    if len(dep_diff):
        rapport.append("Départements en écart : " + ", ".join(
            f"{r.id_departement if pd.notna(r.id_departement) else r.code} "
            f"({r.nom_departement} ≠ {r.nom})" for r in dep_diff.itertuples()) + "\n")
    if len(reg_diff):
        rapport.append("Régions en écart : " + ", ".join(f"{r.nom_region} ≠ {r.nom}" for r in reg_diff.itertuples()) + "\n")
    return com_api


# ---------------------------------------------------------------------------
# 3. API Adresse (géocodage)
# ---------------------------------------------------------------------------
def comparer_adresse(base: dict, api_carbu: pd.DataFrame, rapport: list, sortie: Path, taille_lot=5000):
    rapport.append("## 3. API Adresse (géocodage des stations)\n")
    st = base["station"].merge(base["commune"][["id_commune", "ville", "cp"]], on="id_commune", how="left")
    # notre base n'a souvent pas de CP : on prend celui du flux carburants quand la station y figure
    cp_api = api_carbu.assign(id=api_carbu["id"].astype(str)).set_index("id")["cp"]
    st["cp"] = st["cp"].fillna(st["id_pdv"].map(cp_api))
    morceaux = []
    for i in range(0, len(st), taille_lot):
        lot = st.iloc[i:i + taille_lot][["id_pdv", "adresse", "ville", "cp"]]
        r = session.post(URL_GEOCODAGE_CSV, files={"data": ("stations.csv", lot.to_csv(index=False))},
                         data=[("columns", "adresse"), ("columns", "ville"), ("postcode", "cp")], timeout=600)
        r.raise_for_status()
        morceaux.append(pd.read_csv(io.StringIO(r.text), dtype="string"))
    g = pd.concat(morceaux).merge(st[["id_pdv", "latitude", "longitude"]], on="id_pdv",
                                  suffixes=("_geocode", "_base"))
    g["score"] = pd.to_numeric(g["result_score"])
    g["distance_m"] = distance_m(g["latitude_base"], g["longitude_base"], g["latitude_geocode"], g["longitude_geocode"]).round()
    fiable = (g["score"] >= 0.7) & g["result_type"].isin(["housenumber", "street"])
    a_completer = g["latitude_base"].isna() & fiable
    ecart = fiable & (g["distance_m"] > 1000)
    lat_b, lon_b = pd.to_numeric(g["latitude_base"]), pd.to_numeric(g["longitude_base"])
    inversees = ~g["id_pdv"].str.startswith("97") & lat_b.between(-6, 10) & lon_b.between(41, 52)
    g.loc[inversees, ["id_pdv", "adresse", "ville", "latitude_base", "longitude_base"]] \
        .to_csv(sortie / "coordonnees_inversees.csv", index=False)
    g.to_csv(sortie / "geocodage_stations.csv", index=False)
    g[ecart].sort_values("distance_m", ascending=False).to_csv(sortie / "geocodage_ecart_1km.csv", index=False)
    rapport += [
        "| | Stations |", "|---|---|",
        f"| Géocodées | {len(g):,} |",
        f"| Au numéro de rue (`housenumber`) | {(g['result_type'] == 'housenumber').sum():,} |",
        f"| À la rue (`street`) | {(g['result_type'] == 'street').sum():,} |",
        f"| Seulement au lieu-dit ou à la commune | {g['result_type'].isin(['locality', 'municipality']).sum():,} |",
        f"| Non trouvées | {g['result_type'].isna().sum():,} |",
        f"| Résultat fiable (score ≥ 0,7, rue ou numéro) | {fiable.sum():,} |",
        f"| **Coordonnées manquantes en base, récupérables** | **{a_completer.sum():,}** |",
        f"| Résultat fiable mais à plus de 1 km de nos coordonnées | {ecart.sum():,} |",
        f"| … dont **latitude et longitude inversées en base** | {(ecart & inversees).sum():,} "
        f"(sur {inversees.sum():,} stations inversées au total) |",
        f"| Distance médiane (résultats fiables) | {g.loc[fiable, 'distance_m'].median():.0f} m |", "",
        "Le géocodeur renvoie aussi le **code INSEE** de la commune (`result_citycode`) : c'est le moyen le plus "
        "simple de rattacher chaque station à une commune officielle, sans rapprochement par nom.\n",
    ]


info_carbu: dict = {}


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--base", type=Path, default=ICI.parent, help="dossier des CSV de la base (défaut : dossier parent)")
    p.add_argument("--dsn", help="lire la base dans PostgreSQL plutôt que dans les CSV")
    p.add_argument("--sans-geocodage", action="store_true", help="ne pas interroger l'API Adresse")
    args = p.parse_args()

    sortie = ICI / "exploration" / f"{datetime.now():%Y-%m-%d}"
    sortie.mkdir(parents=True, exist_ok=True)
    base = lire_base(args)
    rapport = [f"# Comparaison API publiques ↔ base DataCarbu\n",
               f"Généré le {datetime.now():%d/%m/%Y à %H:%M} par `etl/explorer_api.py`. "
               f"Base comparée : {'PostgreSQL' if args.dsn else 'export CSV de la base'}. "
               "Le détail de chaque écart est dans les CSV du même dossier.\n"]

    t = time.time()
    api, info = api_carburants()
    info_carbu.update(info)
    print(f"API carburants : {len(api)} stations ({time.time() - t:.0f}s)")
    comparer_carburants(api, base, rapport, sortie)
    t = time.time()
    comparer_geo(base, rapport, sortie)
    print(f"API Géo ({time.time() - t:.0f}s)")
    if not args.sans_geocodage:
        t = time.time()
        comparer_adresse(base, api, rapport, sortie)
        print(f"API Adresse ({time.time() - t:.0f}s)")

    (sortie / "champs_api_carburants.csv").write_text(
        pd.DataFrame(info["champs"], columns=["champ", "type", "libelle"]).to_csv(index=False))
    (sortie / "rapport.md").write_text("\n".join(rapport), encoding="utf-8")
    print(f"Rapport : {sortie / 'rapport.md'}")


if __name__ == "__main__":
    main()
