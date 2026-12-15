#!/usr/bin/env python3
"""
Chargement automatisé des prix des carburants (flux XML du ministère) dans PostgreSQL.

Étapes, pour chaque fichier :
    1. lecture du XML (fichier .xml ou archive .zip, lecture en flux : OK pour les fichiers annuels de 300 Mo)
    2. nettoyage (coordonnées, codes postaux, prix en millièmes, dates, libellés de services...)
    3. contrôles de qualité (rejets ligne à ligne + seuils bloquants)
    4. insertion dans PostgreSQL en une seule transaction, via des tables de staging + upserts

Idempotence : le script peut être relancé sur le même fichier (ou sur des fichiers qui se recouvrent)
sans créer de doublons :
    - chaque table a une clé primaire naturelle et toutes les insertions passent par ON CONFLICT ;
    - un prix est identifié par (station, carburant, date_maj) : l'historique s'empile, les relances
      ne dupliquent rien ;
    - une station n'est mise à jour que par un fichier au moins aussi récent que celui qui l'a écrite
      (colonne station.date_source) : on peut charger les années dans n'importe quel ordre ;
    - un fichier déjà chargé avec succès (même empreinte SHA-256) est ignoré, sauf --force.

Exemples :
    python charger_carburants.py --init-schema --init-ref ..           # 1re fois : schéma + référentiels CSV
    python charger_carburants.py --telecharger instantane               # flux du jour
    python charger_carburants.py --telecharger 2007-2025                # historique complet
    python charger_carburants.py data/raw/PrixCarburants_annuel_2024.zip --dry-run
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import logging
import os
import re
import sys
import time
import unicodedata
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

import pandas as pd
import psycopg

ICI = Path(__file__).resolve().parent
DOSSIER_RAW = ICI / "data" / "raw"
DOSSIER_LOGS = ICI / "logs"
URL_INSTANTANE = "https://donnees.roulez-eco.fr/opendata/instantane"
URL_ANNEE = "https://donnees.roulez-eco.fr/opendata/annee/{}"

log = logging.getLogger("carbu")

# ---------------------------------------------------------------------------
# Paramètres de nettoyage / qualité
# ---------------------------------------------------------------------------
PRIX_MIN, PRIX_MAX = 0.20, 5.00          # €/L : en dehors, la ligne est rejetée
DATE_MIN = datetime(2006, 1, 1)          # le flux commence en 2007

# Libellés de services des anciens fichiers -> libellé actuel (référentiel service.csv).
# Seules les correspondances certaines sont listées ; les autres libellés inconnus
# sont créés dans la table service et signalés dans le rapport.
LIBELLES_SERVICES_ANCIENS = {
    "Automate CB": "Automate CB 24/24",
    "Vente de gaz domestique": "Vente de gaz domestique (Butane, Propane)",
    "Carburant qualité supérieure": "Carburant additivé",
    "Espace bébé / change": "Espace bébé",
}

# Emprises (lat_min, lat_max, lon_min, lon_max) de la métropole et des DROM.
EMPRISES_FRANCE = [
    (41.0, 51.6, -5.8, 10.0),      # métropole + Corse
    (15.8, 16.6, -61.9, -60.9),    # Guadeloupe
    (14.3, 14.95, -61.3, -60.7),   # Martinique
    (2.0, 6.0, -54.7, -51.5),      # Guyane
    (-21.5, -20.8, 55.1, 55.9),    # La Réunion
    (-13.1, -12.6, 44.9, 45.4),    # Mayotte
]

COLONNES = {
    "station": ["id_pdv", "latitude", "longitude", "cp", "pop", "adresse", "ville", "automate_24_24", "horaires"],
    "service": ["id_pdv", "libelle"],
    "prix": ["id_pdv", "carburant_id", "carburant", "date_maj", "prix"],
    "rupture": ["id_pdv", "carburant_id", "carburant", "rupture_debut", "rupture_fin", "rupture_type"],
    "fermeture": ["id_pdv", "fermeture_debut", "fermeture_fin", "fermeture_type"],
}


@dataclass
class Rapport:
    """Compteurs du contrôle qualité d'un fichier (sérialisé en JSON dans chargement_log)."""
    fichier: str
    lu: dict = field(default_factory=dict)
    rejets: dict = field(default_factory=dict)
    corrections: dict = field(default_factory=dict)
    alertes: dict = field(default_factory=dict)
    charge: dict = field(default_factory=dict)
    date_source: str | None = None
    exemples: dict = field(default_factory=dict)

    def compter(self, rubrique: str, cle: str, n: int, exemples=None):
        if n:
            d = getattr(self, rubrique)
            d[cle] = d.get(cle, 0) + int(n)
            if exemples is not None and len(exemples):
                self.exemples[cle] = [str(x) for x in list(exemples)[:5]]


# ---------------------------------------------------------------------------
# 1. Lecture du XML
# ---------------------------------------------------------------------------
def _ouvrir_xml(chemin: Path):
    if zipfile.is_zipfile(chemin):
        z = zipfile.ZipFile(chemin)
        membres = [m for m in z.namelist() if m.lower().endswith(".xml")]
        if len(membres) != 1:
            raise ValueError(f"{chemin.name} : l'archive doit contenir exactement un XML, trouvé {membres}")
        return z.open(membres[0])
    return open(chemin, "rb")


def _hhmm(v: str | None) -> str:
    return (v or "")[:5].replace(":", ".")


def _horaires(pdv: ET.Element) -> tuple[str | None, int | None]:
    """Texte des horaires au format déjà utilisé en base + indicateur automate 24/24."""
    h = pdv.find("horaires")
    if h is not None:                                   # format actuel (2017 →)
        jours = []
        for j in h.findall("jour"):
            nom = (j.get("nom") or "").strip()
            if j.get("ferme") == "1":
                jours.append(f"{nom} fermé")
                continue
            plages = [f"{x.get('ouverture')}-{x.get('fermeture')}" for x in j.findall("horaire") if x.get("ouverture")]
            jours.append(f"{nom} {'/'.join(plages)}".strip())
        auto = h.get("automate-24-24")
        return (" ; ".join(jours) or None), (1 if auto == "1" else 0 if auto is not None else None)
    o = pdv.find("ouverture")
    if o is not None and (o.get("debut") or o.get("fin")):   # ancien format (2007 → 2016)
        txt = f"{_hhmm(o.get('debut'))}-{_hhmm(o.get('fin'))}"
        if o.get("saufjour"):
            txt += " sauf " + o.get("saufjour").replace(";", ", ")
        return txt, None
    return None, None


def lire_xml(chemin: Path) -> dict[str, pd.DataFrame]:
    """Parse le fichier en flux et renvoie un DataFrame brut (tout en texte) par entité."""
    lignes = {k: [] for k in COLONNES}
    with _ouvrir_xml(chemin) as fh:
        contexte = ET.iterparse(fh, events=("start", "end"))
        _, racine = next(contexte)
        for evt, el in contexte:
            if evt != "end" or el.tag != "pdv":
                continue
            id_pdv = el.get("id")
            horaires, automate = _horaires(el)
            lignes["station"].append((
                id_pdv, el.get("latitude"), el.get("longitude"), el.get("cp"), el.get("pop"),
                el.findtext("adresse"), el.findtext("ville"), automate, horaires,
            ))
            for s in el.iterfind("services/service"):
                lignes["service"].append((id_pdv, s.text))
            for p in el.iterfind("prix"):
                if p.attrib:                                   # il existe des <prix/> vides
                    lignes["prix"].append((id_pdv, p.get("id"), p.get("nom"), p.get("maj"), p.get("valeur")))
            for r in el.iterfind("rupture"):
                if r.attrib:
                    lignes["rupture"].append((id_pdv, r.get("id"), r.get("nom"), r.get("debut"), r.get("fin"), r.get("type")))
            for f in el.iterfind("fermeture"):
                if f.attrib:
                    lignes["fermeture"].append((id_pdv, f.get("debut"), f.get("fin"), f.get("type")))
            racine.clear()                                     # libère la mémoire au fil de l'eau
    return {k: pd.DataFrame(v, columns=COLONNES[k], dtype="object") for k, v in lignes.items()}


# ---------------------------------------------------------------------------
# 2. Nettoyage + contrôles ligne à ligne
# ---------------------------------------------------------------------------
def _texte(s: pd.Series) -> pd.Series:
    s = s.astype("string").str.replace(r"\s+", " ", regex=True).str.strip()
    return s.mask(s == "")


def _date(s: pd.Series) -> pd.Series:
    s = _texte(s).str.replace("T", " ", regex=False)
    return pd.to_datetime(s, format="%Y-%m-%d %H:%M:%S", errors="coerce")


def _entier(s: pd.Series) -> pd.Series:
    return pd.to_numeric(_texte(s), errors="coerce").astype("Int64")


def _dans_france(lat: pd.Series, lon: pd.Series) -> pd.Series:
    ok = pd.Series(False, index=lat.index)
    for la0, la1, lo0, lo1 in EMPRISES_FRANCE:
        ok |= lat.between(la0, la1) & lon.between(lo0, lo1)
    return ok


def normaliser_ville(v) -> str:
    if v is None or pd.isna(v):
        return ""
    v = unicodedata.normalize("NFKD", str(v)).encode("ascii", "ignore").decode().upper()
    v = re.sub(r"[^A-Z0-9 ]", " ", v)
    v = re.sub(r"\bCEDEX\b.*$", "", v)
    v = re.sub(r"\s+\d+\s*(E|EME|ER|ERE)?(\s+ARRONDISSEMENT)?\s*$", "", v)   # PARIS 15E, LYON 3EME
    v = re.sub(r"\bSTE\b", "SAINTE", v)
    v = re.sub(r"\bST\b", "SAINT", v)
    return re.sub(r"\s+", " ", v).strip()


def departement_du_cp(cp: str | None) -> str | None:
    if not cp or len(cp) != 5:
        return None
    if cp.startswith("97"):
        return cp[:3]
    if cp.startswith("20"):
        return "2A" if cp < "20200" else "2B"
    return cp[:2]


class RapprochementCommunes:
    """Associe (cp, ville) du flux à commune.id_commune : la table commune n'a souvent pas de CP,
    on rapproche donc sur le nom normalisé dans le département déduit du CP."""

    def __init__(self, communes: pd.DataFrame):
        self.par_dep_nom: dict[tuple, list] = {}
        self.par_dep: dict[str, list] = {}
        self.par_cp: dict[str, set] = {}
        self._cache: dict[tuple, int | None] = {}
        for c in communes.itertuples(index=False):
            n = normaliser_ville(c.ville)
            for cle in ((c.id_departement, n), (c.id_departement, n.replace(" ", ""))):
                self.par_dep_nom.setdefault(cle, []).append(c)
            self.par_dep.setdefault(c.id_departement, []).append((n, c))
            if c.cp:
                self.par_cp.setdefault(c.cp, set()).add(c.id_commune)

    @staticmethod
    def _meilleur(cands, cp):
        meme_cp = [c for c in cands if c.cp == cp]
        return (meme_cp or sorted(cands, key=lambda c: -(c.population or 0)))[0].id_commune

    def trouver(self, cp, ville):
        cp = None if cp is None or pd.isna(cp) else cp
        ville = None if ville is None or pd.isna(ville) else str(ville)
        if (cp, ville) not in self._cache:
            self._cache[(cp, ville)] = self._trouver(cp, ville)
        return self._cache[(cp, ville)]

    def _trouver(self, cp, ville):
        dep = departement_du_cp(cp)
        # « ARBENT - OYONNAX », « Pruniers-en-Sologne / Romorantin » : on essaie le libellé entier puis chaque morceau
        variantes = [normaliser_ville(ville)] + [normaliser_ville(m) for m in re.split(r"\s+-\s+|/", ville or "")]
        variantes = [v for v in dict.fromkeys(variantes) if v]
        # 1) nom exact dans le département
        for n in variantes:
            cands = self.par_dep_nom.get((dep, n)) or self.par_dep_nom.get((dep, n.replace(" ", "")))
            if cands:
                return self._meilleur(cands, cp)
        # 2) CP présent et non ambigu dans le référentiel
        ids = self.par_cp.get(cp, set())
        if len(ids) == 1:
            return next(iter(ids))
        # 3) préfixe : FAVERGES -> Faverges-Seythenex, BORDEAUX CAUDERAN -> Bordeaux
        for n in variantes:
            cands = [c for nom, c in self.par_dep.get(dep, [])
                     if len(n) >= 4 and (nom.startswith(n + " ") or n.startswith(nom + " "))]
            if cands:
                return self._meilleur(cands, cp)
        return None


def nettoyer(brut: dict[str, pd.DataFrame], communes: RapprochementCommunes, rapport: Rapport) -> dict[str, pd.DataFrame]:
    for k, df in brut.items():
        rapport.lu[k] = len(df)
    maintenant = datetime.now() + timedelta(days=1)

    # ---- stations ----
    st = brut["station"].copy()
    st["id_pdv"] = _entier(st["id_pdv"])
    rapport.compter("rejets", "station_id_invalide", st["id_pdv"].isna().sum())
    st = st[st["id_pdv"].notna()]
    rapport.compter("corrections", "station_doublon", st.duplicated("id_pdv").sum(), st.loc[st.duplicated("id_pdv"), "id_pdv"])
    st = st.drop_duplicates("id_pdv", keep="last")

    for c in ("latitude", "longitude"):
        v = pd.to_numeric(_texte(st[c]), errors="coerce").astype("float64")
        st[c] = v.where(v.abs() <= 180, v / 100_000).round(6)     # le flux est en degrés × 100 000
    inversees = (st["latitude"].notna() & ~_dans_france(st["latitude"], st["longitude"])
                 & _dans_france(st["longitude"], st["latitude"]))                  # lat/lon permutées à la source
    rapport.compter("corrections", "coordonnees_inversees_remises_en_ordre", inversees.sum(), st.loc[inversees, "id_pdv"])
    st.loc[inversees, ["latitude", "longitude"]] = st.loc[inversees, ["longitude", "latitude"]].to_numpy()
    hors = st["latitude"].notna() & ~_dans_france(st["latitude"], st["longitude"])
    manq = st["latitude"].isna() | st["longitude"].isna()
    rapport.compter("corrections", "coordonnees_hors_france_mises_a_null", hors.sum(), st.loc[hors, "id_pdv"])
    rapport.compter("alertes", "coordonnees_absentes", manq.sum())
    st.loc[hors | manq, ["latitude", "longitude"]] = None

    cp = _texte(st["cp"]).str.replace(" ", "", regex=False)
    cp = cp.where(~cp.str.fullmatch(r"\d{4}", na=False), "0" + cp)                # 1000 -> 01000
    invalide = cp.notna() & ~cp.str.fullmatch(r"\d{5}", na=False)
    rapport.compter("corrections", "cp_invalide_mis_a_null", invalide.sum(), cp[invalide])
    st["cp"] = cp.mask(invalide)

    pop = _texte(st["pop"]).str.upper()
    invalide = pop.notna() & ~pop.isin(["R", "A", "N"])
    rapport.compter("corrections", "pop_invalide_mis_a_null", invalide.sum(), pop[invalide])
    st["pop"] = pop.mask(invalide)
    for c in ("adresse", "ville", "horaires"):
        st[c] = _texte(st[c])
    st["automate_24_24"] = pd.to_numeric(st["automate_24_24"]).astype("Int64")

    st["id_commune"] = [communes.trouver(c, v) for c, v in zip(st["cp"], st["ville"])]
    st["id_commune"] = st["id_commune"].astype("Int64")
    sans = st["id_commune"].isna()
    rapport.compter("alertes", "station_sans_commune", sans.sum(),
                    (st.loc[sans, "cp"].fillna("?") + " " + st.loc[sans, "ville"].fillna("?")))
    pdv_ok = set(st["id_pdv"])

    # ---- services ----
    sv = brut["service"].copy()
    sv["id_pdv"] = _entier(sv["id_pdv"])
    sv["libelle"] = _texte(sv["libelle"])
    remap = sv["libelle"].isin(LIBELLES_SERVICES_ANCIENS.keys())
    rapport.compter("corrections", "service_libelle_ancien_converti", remap.sum())
    sv["libelle"] = sv["libelle"].replace(LIBELLES_SERVICES_ANCIENS)
    sv = sv[sv["id_pdv"].isin(pdv_ok) & sv["libelle"].notna()]
    rapport.compter("corrections", "service_doublon", sv.duplicated().sum())
    sv = sv.drop_duplicates()

    # ---- prix ----
    px = brut["prix"].copy()
    px["id_pdv"] = _entier(px["id_pdv"])
    px["carburant_id"] = _entier(px["carburant_id"])
    px["carburant"] = _texte(px["carburant"])
    px["date_maj"] = _date(px["date_maj"])
    v = pd.to_numeric(_texte(px["prix"]), errors="coerce").astype("float64")
    milliemes = v >= 10                                            # anciens fichiers : 1141 = 1,141 €
    rapport.compter("corrections", "prix_milliemes_convertis", milliemes.sum())
    px["prix"] = v.where(~milliemes, v / 1000).round(3)

    regles = {
        "prix_station_inconnue": ~px["id_pdv"].isin(pdv_ok),
        "prix_carburant_absent": px["carburant_id"].isna(),
        "prix_date_invalide": px["date_maj"].isna() | (px["date_maj"] < DATE_MIN) | (px["date_maj"] > maintenant),
        "prix_valeur_absente": px["prix"].isna(),
        "prix_hors_bornes": px["prix"].notna() & ~px["prix"].between(PRIX_MIN, PRIX_MAX),
    }
    rejet = pd.Series(False, index=px.index)
    for nom, masque in regles.items():
        masque = masque & ~rejet                                   # une ligne n'est comptée qu'une fois
        rapport.compter("rejets", nom, masque.sum(), px.loc[masque, "prix"] if nom == "prix_hors_bornes" else None)
        rejet |= masque
    px = px[~rejet]
    cle = ["id_pdv", "carburant_id", "date_maj"]
    dup = px.duplicated(cle, keep=False)
    rapport.compter("corrections", "prix_doublon", px.duplicated(cle).sum())
    rapport.compter("alertes", "prix_doublon_valeurs_differentes",
                    (px[dup].groupby(cle)["prix"].nunique() > 1).sum())
    px = px.drop_duplicates(cle, keep="last")

    # ---- ruptures ----
    ru = brut["rupture"].copy()
    ru["id_pdv"] = _entier(ru["id_pdv"])
    ru["carburant_id"] = _entier(ru["carburant_id"])
    ru["carburant"] = _texte(ru["carburant"])
    ru["rupture_debut"] = _date(ru["rupture_debut"])
    ru["rupture_fin"] = _date(ru["rupture_fin"])
    t = _texte(ru["rupture_type"]).str.lower().str.replace("é", "e", regex=False)
    rapport.compter("corrections", "rupture_type_inconnu_mis_a_null", (t.notna() & ~t.isin(["temporaire", "definitive"])).sum())
    ru["rupture_type"] = t.where(t.isin(["temporaire", "definitive"]))
    ko = ~ru["id_pdv"].isin(pdv_ok) | ru["carburant_id"].isna() | ru["rupture_debut"].isna()
    rapport.compter("rejets", "rupture_incomplete", ko.sum())
    ru = ru[~ko]
    incoherent = ru["rupture_fin"] < ru["rupture_debut"]
    rapport.compter("corrections", "rupture_fin_avant_debut_mise_a_null", incoherent.sum())
    ru.loc[incoherent, "rupture_fin"] = pd.NaT
    ru = ru.drop_duplicates(["id_pdv", "carburant_id", "rupture_debut"], keep="last")

    # ---- fermetures ----
    fe = brut["fermeture"].copy()
    fe["id_pdv"] = _entier(fe["id_pdv"])
    fe["fermeture_debut"] = _date(fe["fermeture_debut"])
    fe["fermeture_fin"] = _date(fe["fermeture_fin"])
    t = _texte(fe["fermeture_type"]).str.upper()
    fe["fermeture_type"] = t.where(t.isin(["T", "D"]))
    ko = ~fe["id_pdv"].isin(pdv_ok) | fe["fermeture_debut"].isna()
    rapport.compter("rejets", "fermeture_incomplete", ko.sum())
    fe = fe[~ko]
    incoherent = fe["fermeture_fin"] < fe["fermeture_debut"]
    rapport.compter("corrections", "fermeture_fin_avant_debut_mise_a_null", incoherent.sum())
    fe.loc[incoherent, "fermeture_fin"] = pd.NaT
    fe = fe.drop_duplicates(["id_pdv", "fermeture_debut"], keep="last")

    return {"station": st, "service": sv, "prix": px, "rupture": ru, "fermeture": fe}


def controler_seuils(rapport: Rapport, propre: dict, seuils: argparse.Namespace) -> list[str]:
    """Contrôles bloquants : si l'un échoue, rien n'est écrit en base."""
    erreurs = []
    if rapport.lu.get("station", 0) == 0:
        erreurs.append("aucune station dans le fichier")
    if rapport.lu.get("prix", 0) == 0:
        erreurs.append("aucun prix dans le fichier")
    taux_prix = 1 - len(propre["prix"]) / max(rapport.lu.get("prix", 0), 1)
    if taux_prix > seuils.seuil_rejet_prix:
        erreurs.append(f"{taux_prix:.1%} des prix rejetés (seuil {seuils.seuil_rejet_prix:.0%})")
    taux_commune = rapport.alertes.get("station_sans_commune", 0) / max(len(propre["station"]), 1)
    if taux_commune > seuils.seuil_sans_commune:
        erreurs.append(f"{taux_commune:.1%} des stations sans commune (seuil {seuils.seuil_sans_commune:.0%})")
    return erreurs


# ---------------------------------------------------------------------------
# 3. Écriture en base
# ---------------------------------------------------------------------------
def copier(cur, table: str, df: pd.DataFrame, colonnes: list[str], taille_lot: int = 500_000):
    """COPY en CSV par lots (les valeurs manquantes deviennent NULL)."""
    for i in range(0, len(df), taille_lot):
        buf = io.StringIO()
        df.iloc[i:i + taille_lot][colonnes].to_csv(buf, index=False, header=False, date_format="%Y-%m-%d %H:%M:%S")
        with cur.copy(f"COPY {table} ({', '.join(colonnes)}) FROM STDIN WITH (FORMAT csv)") as cp:
            cp.write(buf.getvalue())


def _compter_upsert(cur, sql: str) -> dict:
    cur.execute(sql + " RETURNING (xmax = 0)")
    res = [r[0] for r in cur.fetchall()]
    return {"inseres": sum(res), "mis_a_jour": len(res) - sum(res)}


# Clés uniques dont dépendent les ON CONFLICT (sans elles, l'idempotence n'est pas garantie).
CLES_ATTENDUES = {
    "carburant": {"carburant_id"},
    "service": {"libelle"},
    "station": {"id_pdv"},
    "proposer_service": {"id_pdv", "id_service"},
    "prix_carburant": {"id_pdv", "carburant_id", "date_maj"},
    "rupture": {"id_pdv", "carburant_id", "rupture_debut"},
    "fermeture": {"id_pdv", "fermeture_debut"},
    "chargement_log": {"id_chargement"},
}


def verifier_schema(conn):
    """Vérifie, avant toute écriture, que chaque table possède la clé unique attendue."""
    rows = conn.execute("""
        SELECT c.relname, array_agg(a.attname::text)
        FROM pg_index i
        JOIN pg_class c ON c.oid = i.indrelid
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
        WHERE i.indisunique AND c.relnamespace = 'public'::regnamespace
        GROUP BY c.relname, i.indexrelid""").fetchall()
    cles = {}
    for table, cols in rows:
        cles.setdefault(table, []).append(set(cols))
    problemes = [f"{t} ({', '.join(sorted(c))})" for t, c in CLES_ATTENDUES.items() if c not in cles.get(t, [])]
    if problemes:
        raise SystemExit("Schéma incompatible, clé unique manquante sur : " + " ; ".join(problemes) +
                         ".\nSur une base neuve : --init-schema. Sur la base existante : appliquer "
                         "etl/migration_schema_existant.sql (après sauvegarde).")


def charger_referentiels(conn, dossier: Path):
    """Charge les CSV de référence (region, departement, commune, carburant, service) sans écraser l'existant."""
    lire = lambda n: pd.read_csv(dossier / f"{n}.csv", dtype=str, keep_default_na=False).replace("", None)
    with conn.cursor() as cur:
        for table, cols in [
            ("region", ["id_region", "nom_region"]),
            ("departement", ["id_departement", "nom_departement", "id_region"]),
            ("commune", ["id_commune", "ville", "cp", "population", "id_departement"]),
            ("carburant", ["carburant_id", "carburant"]),
            ("service", ["id_service", "libelle"]),
        ]:
            df = lire(table)[cols]
            cur.execute(f"CREATE TEMP TABLE stg_{table} (LIKE {table} INCLUDING DEFAULTS) ON COMMIT DROP")
            copier(cur, f"stg_{table}", df, cols)
            cur.execute(f"INSERT INTO {table} ({', '.join(cols)}) SELECT {', '.join(cols)} FROM stg_{table} "
                        "ON CONFLICT DO NOTHING")
            log.info("référentiel %-12s %6d lignes lues, %6d insérées", table, len(df), cur.rowcount)
        cur.execute("SELECT setval(pg_get_serial_sequence('service', 'id_service'), "
                    "(SELECT COALESCE(max(id_service), 1) FROM service))")
    conn.commit()


def ecrire(conn, propre: dict, rapport: Rapport, date_source: datetime):
    st, sv, px, ru, fe = (propre[k] for k in ("station", "service", "prix", "rupture", "fermeture"))
    with conn.cursor() as cur:
        # -- référentiels alimentés par le flux : carburants et services inconnus --
        nouveaux_carb = pd.concat([px[["carburant_id", "carburant"]], ru[["carburant_id", "carburant"]]]) \
            .dropna().drop_duplicates("carburant_id")
        connus = {r[0] for r in cur.execute("SELECT carburant_id FROM carburant")}
        nouveaux_carb = nouveaux_carb[~nouveaux_carb["carburant_id"].isin(connus)]
        for r in nouveaux_carb.itertuples(index=False):
            cur.execute("INSERT INTO carburant VALUES (%s, %s) ON CONFLICT DO NOTHING", (int(r.carburant_id), r.carburant))
        rapport.compter("alertes", "carburant_nouveau", len(nouveaux_carb), nouveaux_carb["carburant"])
        inconnus = set(px["carburant_id"]).union(ru["carburant_id"]) - {r[0] for r in cur.execute("SELECT carburant_id FROM carburant")}
        if inconnus:                      # id sans libellé : impossible de créer le carburant
            rapport.compter("rejets", "carburant_inconnu", px["carburant_id"].isin(inconnus).sum() + ru["carburant_id"].isin(inconnus).sum())
            px, ru = px[~px["carburant_id"].isin(inconnus)], ru[~ru["carburant_id"].isin(inconnus)]

        libelles = sorted(set(sv["libelle"]))
        avant = {r[0] for r in cur.execute("SELECT libelle FROM service")}
        for l in libelles:              # id explicite : marche aussi si id_service n'a pas de séquence
            if l not in avant:
                cur.execute("INSERT INTO service (id_service, libelle) "
                            "SELECT COALESCE(max(id_service), 0) + 1, %s FROM service ON CONFLICT DO NOTHING", (l,))
        nouveaux = [l for l in libelles if l not in avant]
        rapport.compter("alertes", "service_nouveau", len(nouveaux), nouveaux)
        ids_service = dict(cur.execute("SELECT libelle, id_service FROM service").fetchall())
        sv = sv.assign(id_service=sv["libelle"].map(ids_service).astype("Int64"))

        # -- staging --
        cur.execute("""
            CREATE TEMP TABLE stg_station (id_pdv bigint, latitude numeric, longitude numeric, adresse text,
                pop char(1), automate_24_24 smallint, horaires text, id_commune integer, cp varchar(5),
                ville text) ON COMMIT DROP;
            CREATE TEMP TABLE stg_service (id_pdv bigint, id_service integer) ON COMMIT DROP;
            CREATE TEMP TABLE stg_prix (LIKE prix_carburant) ON COMMIT DROP;
            CREATE TEMP TABLE stg_rupture (LIKE rupture) ON COMMIT DROP;
            CREATE TEMP TABLE stg_fermeture (LIKE fermeture) ON COMMIT DROP;""")
        copier(cur, "stg_station", st, ["id_pdv", "latitude", "longitude", "adresse", "pop", "automate_24_24",
                                         "horaires", "id_commune", "cp", "ville"])
        copier(cur, "stg_service", sv, ["id_pdv", "id_service"])
        copier(cur, "stg_prix", px, ["id_pdv", "carburant_id", "date_maj", "prix"])
        copier(cur, "stg_rupture", ru, ["id_pdv", "carburant_id", "rupture_debut", "rupture_fin", "rupture_type"])
        copier(cur, "stg_fermeture", fe, ["id_pdv", "fermeture_debut", "fermeture_fin", "fermeture_type"])

        # -- stations : seul un fichier au moins aussi récent peut écraser une station --
        rapport.charge["station"] = _compter_upsert(cur, f"""
            INSERT INTO station AS t (id_pdv, latitude, longitude, adresse, pop, automate_24_24, horaires,
                                      id_commune, cp_source, ville_source, date_source)
            SELECT id_pdv, latitude, longitude, adresse, pop, automate_24_24, horaires, id_commune, cp, ville,
                   '{date_source:%Y-%m-%d %H:%M:%S}'::timestamp
            FROM stg_station
            ON CONFLICT (id_pdv) DO UPDATE SET
                latitude       = COALESCE(EXCLUDED.latitude,  t.latitude),
                longitude      = COALESCE(EXCLUDED.longitude, t.longitude),
                adresse        = COALESCE(EXCLUDED.adresse,   t.adresse),
                pop            = COALESCE(EXCLUDED.pop,       t.pop),
                automate_24_24 = COALESCE(EXCLUDED.automate_24_24, t.automate_24_24),
                horaires       = COALESCE(EXCLUDED.horaires,  t.horaires),
                id_commune     = COALESCE(EXCLUDED.id_commune, t.id_commune),
                cp_source      = COALESCE(EXCLUDED.cp_source, t.cp_source),
                ville_source   = COALESCE(EXCLUDED.ville_source, t.ville_source),
                date_source    = EXCLUDED.date_source
            WHERE t.date_source IS NULL OR EXCLUDED.date_source >= t.date_source""")

        # -- services : photo de la station => on remplace, seulement si le fichier est le plus récent --
        cur.execute("""
            CREATE TEMP TABLE stg_pdv_a_jour ON COMMIT DROP AS
            SELECT s.id_pdv FROM stg_station s JOIN station t USING (id_pdv)
            WHERE t.date_source = %s""", (date_source,))
        cur.execute("DELETE FROM proposer_service p USING stg_pdv_a_jour a WHERE p.id_pdv = a.id_pdv")
        supprimes = cur.rowcount
        cur.execute("""INSERT INTO proposer_service (id_pdv, id_service)
                       SELECT s.id_pdv, s.id_service FROM stg_service s JOIN stg_pdv_a_jour USING (id_pdv)
                       ON CONFLICT DO NOTHING""")
        rapport.charge["proposer_service"] = {"remplaces": supprimes, "inseres": cur.rowcount}

        # -- faits --
        rapport.charge["prix_carburant"] = _compter_upsert(cur, """
            INSERT INTO prix_carburant AS t (id_pdv, carburant_id, date_maj, prix)
            SELECT id_pdv, carburant_id, date_maj, prix FROM stg_prix
            ON CONFLICT (id_pdv, carburant_id, date_maj) DO UPDATE SET prix = EXCLUDED.prix
            WHERE t.prix IS DISTINCT FROM EXCLUDED.prix""")
        rapport.charge["rupture"] = _compter_upsert(cur, """
            INSERT INTO rupture AS t SELECT * FROM stg_rupture
            ON CONFLICT (id_pdv, carburant_id, rupture_debut) DO UPDATE SET
                rupture_fin  = COALESCE(EXCLUDED.rupture_fin,  t.rupture_fin),
                rupture_type = COALESCE(EXCLUDED.rupture_type, t.rupture_type)
            WHERE (t.rupture_fin, t.rupture_type) IS DISTINCT FROM
                  (COALESCE(EXCLUDED.rupture_fin, t.rupture_fin), COALESCE(EXCLUDED.rupture_type, t.rupture_type))""")
        rapport.charge["fermeture"] = _compter_upsert(cur, """
            INSERT INTO fermeture AS t SELECT * FROM stg_fermeture
            ON CONFLICT (id_pdv, fermeture_debut) DO UPDATE SET
                fermeture_fin  = COALESCE(EXCLUDED.fermeture_fin,  t.fermeture_fin),
                fermeture_type = COALESCE(EXCLUDED.fermeture_type, t.fermeture_type)
            WHERE (t.fermeture_fin, t.fermeture_type) IS DISTINCT FROM
                  (COALESCE(EXCLUDED.fermeture_fin, t.fermeture_fin), COALESCE(EXCLUDED.fermeture_type, t.fermeture_type))""")


# ---------------------------------------------------------------------------
# Orchestration
# ---------------------------------------------------------------------------
def sha256(chemin: Path) -> str:
    h = hashlib.sha256()
    with open(chemin, "rb") as f:
        for bloc in iter(lambda: f.read(1 << 20), b""):
            h.update(bloc)
    return h.hexdigest()


def journaliser(conn, chemin: Path, empreinte: str, statut: str, rapport: Rapport, debut: datetime):
    conn.execute("INSERT INTO chargement_log (fichier, sha256, debut, fin, statut, rapport) "
                 "VALUES (%s, %s, %s, now(), %s, %s)",
                 (chemin.name, empreinte, debut, statut, json.dumps(rapport.__dict__, default=str)))
    conn.commit()


def traiter_fichier(conn, chemin: Path, communes: RapprochementCommunes, args) -> str:
    debut = datetime.now()
    empreinte = sha256(chemin)
    if not args.force and not args.dry_run and conn.execute(
            "SELECT 1 FROM chargement_log WHERE sha256 = %s AND statut = 'OK'", (empreinte,)).fetchone():
        log.info("%s : déjà chargé (même empreinte), ignoré. --force pour recharger.", chemin.name)
        return "IGNORE"

    rapport = Rapport(fichier=chemin.name)
    t0 = time.time()
    try:
        brut = lire_xml(chemin)
    except (ET.ParseError, zipfile.BadZipFile, ValueError, OSError) as e:   # XML tronqué, zip corrompu...
        rapport.alertes["fichier_illisible"] = repr(e)
        log.error("%s : fichier illisible — %s", chemin.name, e)
        journaliser(conn, chemin, empreinte, "ERREUR", rapport, debut)
        return "ERREUR"
    log.info("%s : lu en %.0fs — %s", chemin.name, time.time() - t0, {k: len(v) for k, v in brut.items()})
    propre = nettoyer(brut, communes, rapport)
    del brut
    date_source = propre["prix"]["date_maj"].max()
    date_source = (datetime.fromtimestamp(chemin.stat().st_mtime) if pd.isna(date_source)
                   else date_source.to_pydatetime())
    rapport.date_source = date_source.isoformat(sep=" ")

    erreurs = controler_seuils(rapport, propre, args)
    statut = "REJETE" if erreurs else "OK"
    if erreurs:
        rapport.alertes["controles_bloquants"] = erreurs
        log.error("%s : REJETÉ — %s", chemin.name, " ; ".join(erreurs))
    elif args.dry_run:
        statut = "DRY-RUN"
    else:
        try:
            ecrire(conn, propre, rapport, date_source)
            journaliser(conn, chemin, empreinte, "OK", rapport, debut)   # commit unique : données + journal
        except Exception as e:
            conn.rollback()
            rapport.alertes["exception"] = repr(e)
            journaliser(conn, chemin, empreinte, "ERREUR", rapport, debut)
            raise
    if statut == "REJETE":
        journaliser(conn, chemin, empreinte, "REJETE", rapport, debut)

    DOSSIER_LOGS.mkdir(parents=True, exist_ok=True)
    sortie = DOSSIER_LOGS / f"rapport_{chemin.stem}_{debut:%Y%m%d_%H%M%S}.json"
    sortie.write_text(json.dumps({"statut": statut, **rapport.__dict__}, indent=2, ensure_ascii=False, default=str))
    log.info("%s : %s en %.0fs | rejets %s | corrections %s | alertes %s | chargé %s | rapport %s",
             chemin.name, statut, time.time() - t0, rapport.rejets, rapport.corrections,
             {k: v for k, v in rapport.alertes.items() if k != "controles_bloquants"}, rapport.charge, sortie.name)
    return statut


def telecharger(cibles: list[str]) -> list[Path]:
    """'instantane', '2024' ou '2007-2025' -> fichiers zip dans data/raw (années passées : téléchargées une fois)."""
    DOSSIER_RAW.mkdir(parents=True, exist_ok=True)
    fichiers = []
    for cible in cibles:
        if cible == "instantane":
            urls = [(URL_INSTANTANE, DOSSIER_RAW / f"instantane_{datetime.now():%Y%m%d_%H%M%S}.zip", True)]
        else:
            a, _, b = cible.partition("-")
            annees = range(int(a), int(b or a) + 1)
            urls = [(URL_ANNEE.format(y), DOSSIER_RAW / f"annee_{y}.zip", y >= datetime.now().year) for y in annees]
        for url, dest, toujours in urls:
            if toujours or not dest.exists():
                log.info("téléchargement %s", url)
                tmp = dest.with_suffix(".part")
                urllib.request.urlretrieve(url, tmp)
                tmp.replace(dest)
            fichiers.append(dest)
    return fichiers


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("fichiers", nargs="*", type=Path, help="fichiers .xml/.zip ou dossiers à charger")
    p.add_argument("--telecharger", nargs="+", metavar="CIBLE", default=[],
                   help="'instantane', une année (2024) ou une plage (2007-2025)")
    p.add_argument("--dsn", default=os.getenv("DATABASE_URL"), help="chaîne de connexion (défaut : $DATABASE_URL)")
    p.add_argument("--init-schema", action="store_true", help="crée/complète les tables (schema.sql)")
    p.add_argument("--init-ref", type=Path, metavar="DOSSIER", help="charge les CSV de référence de ce dossier")
    p.add_argument("--force", action="store_true", help="recharge même un fichier déjà chargé")
    p.add_argument("--dry-run", action="store_true", help="lit, nettoie et contrôle sans rien écrire")
    p.add_argument("--seuil-rejet-prix", type=float, default=0.05, help="part max de prix rejetés (défaut 5%%)")
    p.add_argument("--seuil-sans-commune", type=float, default=0.10, help="part max de stations sans commune (défaut 10%%)")
    args = p.parse_args()

    DOSSIER_LOGS.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)-7s %(message)s", handlers=[
        logging.StreamHandler(), logging.FileHandler(DOSSIER_LOGS / "chargement.log", encoding="utf-8")])

    if not args.dsn:
        try:
            from dotenv import load_dotenv
            load_dotenv(ICI / ".env")
            args.dsn = os.getenv("DATABASE_URL")
        except ImportError:
            pass
    if not args.dsn:
        p.error("aucune base : renseigner DATABASE_URL (fichier etl/.env) ou --dsn")

    fichiers = []
    for f in args.fichiers:
        fichiers += sorted(x for x in f.iterdir() if x.suffix.lower() in (".xml", ".zip")) if f.is_dir() else [f]
    fichiers += telecharger(args.telecharger)

    with psycopg.connect(args.dsn) as conn:
        if args.init_schema:
            conn.execute((ICI / "schema.sql").read_text())
            conn.commit()
            log.info("schéma OK")
        if args.init_ref:
            charger_referentiels(conn, args.init_ref)
        if not fichiers:
            return
        verifier_schema(conn)
        communes = RapprochementCommunes(pd.DataFrame(
            conn.execute("SELECT id_commune, ville, cp, population, id_departement FROM commune").fetchall(),
            columns=["id_commune", "ville", "cp", "population", "id_departement"]))
        statuts = {}
        for f in fichiers:                       # un fichier en échec n'empêche pas de charger les suivants
            try:
                statuts[f.name] = traiter_fichier(conn, f, communes, args)
            except Exception:
                log.exception("%s : échec du chargement (transaction annulée)", f.name)
                statuts[f.name] = "ERREUR"

    log.info("bilan : %s", statuts)
    sys.exit(1 if any(s in ("REJETE", "ERREUR") for s in statuts.values()) else 0)


if __name__ == "__main__":
    main()
