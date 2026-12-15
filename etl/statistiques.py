#!/usr/bin/env python3
"""
Statistiques sur les prix des carburants (base DataCarbu).

    1. Descriptives : moyenne, médiane, dispersion, distribution par carburant, région, type d'implantation
    2. Tests : autoroute vs route ; différences entre régions (avec justification du choix des tests)
    3. Corrélations : densité de stations, population de la commune, services ; régression multiple

Unité statistique : une station × un carburant (dernier prix connu, tous relevés de janvier 2026).
Les lignes de prix sans date (valeurs de remplissage) sont exclues.

    python statistiques.py                 # lit les CSV du dossier parent
    python statistiques.py --dsn ...       # lit PostgreSQL
Sorties : statistiques/rapport_statistiques.md + figures PNG + tables CSV.
"""
from __future__ import annotations

import argparse
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from scipy import stats
from scipy.spatial import cKDTree
from statsmodels.stats.multitest import multipletests

ICI = Path(__file__).resolve().parent
SORTIE = ICI / "statistiques"
RNG = np.random.default_rng(42)
CARBURANTS = {1: "Gazole", 2: "SP95", 3: "E85", 4: "GPLc", 5: "E10", 6: "SP98"}
RAYON_KM = 5
SEUIL_ALPHA = 0.05
SERVICES_TESTES = ["Boutique alimentaire", "Automate CB 24/24", "Lavage automatique", "Piste poids lourds",
                   "Restauration sur place", "Toilettes publiques", "DAB (Distributeur automatique de billets)",
                   "Bornes électriques"]

# Palette (référence dataviz, mode clair, image statique)
BLEU, ORANGE, GRIS, ENCRE, ENCRE2 = "#257de0", "#f47230", "#9c9c9c", "#191919", "#666666"
plt.rcParams.update({
    "font.size": 10, "axes.edgecolor": "#d0d0d0", "axes.labelcolor": ENCRE2, "xtick.color": ENCRE2,
    "ytick.color": ENCRE2, "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.color": "#ececec", "grid.linewidth": 0.8, "axes.axisbelow": True, "figure.dpi": 130,
    "axes.titlecolor": ENCRE, "axes.titlesize": 11, "axes.titleweight": "bold",
})


# ---------------------------------------------------------------------------
# Données
# ---------------------------------------------------------------------------
def charger(args) -> tuple[pd.DataFrame, dict]:
    noms = ["prix_carburant", "station", "commune", "departement", "region", "proposer_service", "service"]
    if args.dsn:
        import psycopg
        with psycopg.connect(args.dsn) as conn:
            t = {n: pd.read_sql(f"SELECT * FROM {n}", conn) for n in noms}
    else:
        t = {n: pd.read_csv(args.base / f"{n}.csv", dtype={"id_pdv": str, "id_commune": str, "id_departement": str,
                                                         "id_region": str}) for n in noms}
    info = {}
    px = t["prix_carburant"]
    info["lignes_prix_total"] = len(px)
    px = px[px["date_maj"].notna()].copy()
    info["lignes_prix_datees"] = len(px)
    px["date_maj"] = pd.to_datetime(px["date_maj"])
    info["periode"] = (px["date_maj"].min(), px["date_maj"].max())

    st = t["station"].copy()
    # 48 stations ont latitude/longitude inversées dans la base (voir exploration des API)
    inv = st["latitude"].between(-6, 10) & st["longitude"].between(41, 52)
    st.loc[inv, ["latitude", "longitude"]] = st.loc[inv, ["longitude", "latitude"]].to_numpy()
    info["coord_inversees_corrigees"] = int(inv.sum())

    geo = (t["commune"][["id_commune", "population", "id_departement"]]
           .merge(t["departement"][["id_departement", "id_region"]], on="id_departement")
           .merge(t["region"], on="id_region"))
    st = st.merge(geo, on="id_commune", how="left")

    # densité : nombre d'AUTRES stations actives (au moins un prix daté) dans un rayon de 5 km
    actives = st[st["id_pdv"].isin(px["id_pdv"]) & st["latitude"].notna()].copy()
    lat, lon = np.radians(actives["latitude"].astype(float)), np.radians(actives["longitude"].astype(float))
    xyz = np.c_[np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)]
    corde = 2 * np.sin(RAYON_KM / 6371 / 2)
    arbre = cKDTree(xyz)
    actives["densite_5km"] = [len(v) - 1 for v in arbre.query_ball_point(xyz, corde)]
    st = st.merge(actives[["id_pdv", "densite_5km"]], on="id_pdv", how="left")

    svc = t["proposer_service"].merge(t["service"], on="id_service")
    svc["id_pdv"] = svc["id_pdv"].astype(str)
    st["nb_services"] = st["id_pdv"].map(svc.groupby("id_pdv").size()).fillna(0).astype(int)
    for s in SERVICES_TESTES:
        st[s] = st["id_pdv"].isin(svc.loc[svc["libelle"] == s, "id_pdv"])

    d = px.merge(st, on="id_pdv", how="inner")
    d["carburant"] = d["carburant_id"].map(CARBURANTS)
    d["implantation"] = d["pop"].map({"A": "Autoroute", "R": "Route"})
    info["exclus_pop_N"] = int((d["pop"] == "N").sum())
    d = d[d["implantation"].notna()]
    d["log_pop"] = np.log10(d["population"].astype(float).clip(lower=1))
    d["automate"] = (d["automate_24_24"].fillna(0).astype(float) == 1).astype(int)
    d["prix"] = d["prix"].astype(float)
    info["observations"] = len(d)
    info["stations"] = d["id_pdv"].nunique()
    return d, info


# ---------------------------------------------------------------------------
# Outils statistiques
# ---------------------------------------------------------------------------
def descriptives(g: pd.Series) -> dict:
    q1, med, q3 = g.quantile([.25, .5, .75])
    return {"n": len(g), "moyenne": g.mean(), "ecart_type": g.std(), "mediane": med, "q1": q1, "q3": q3,
            "iqr": q3 - q1, "min": g.min(), "max": g.max(), "cv_pct": 100 * g.std() / g.mean(),
            "asymetrie": stats.skew(g), "kurtosis": stats.kurtosis(g)}


def hodges_lehmann(a, b, max_paires=4_000_000):
    """Estimateur de Hodges-Lehmann du décalage a - b (médiane des différences par paires)."""
    a, b = np.asarray(a), np.asarray(b)
    if len(a) * len(b) > max_paires:
        b = RNG.choice(b, max_paires // len(a), replace=False)
    return np.median(np.subtract.outer(a, b))


def ic_bootstrap_diff_medianes(a, b, n=2000):
    a, b = np.asarray(a), np.asarray(b)
    diffs = [np.median(RNG.choice(a, len(a))) - np.median(RNG.choice(b, len(b))) for _ in range(n)]
    return np.percentile(diffs, [2.5, 97.5])


def dunn_holm(groupes: dict[str, np.ndarray]) -> pd.DataFrame:
    """Test post-hoc de Dunn (rangs communs, correction des ex-aequo) avec ajustement de Holm."""
    noms = list(groupes)
    toutes = np.concatenate([groupes[k] for k in noms])
    rangs = stats.rankdata(toutes)
    N = len(toutes)
    _, nb_ex = np.unique(toutes, return_counts=True)
    corr_ex = (nb_ex ** 3 - nb_ex).sum() / (12 * (N - 1))
    rang_moyen, tailles, i = {}, {}, 0
    for k in noms:
        n = len(groupes[k]); rang_moyen[k] = rangs[i:i + n].mean(); tailles[k] = n; i += n
    lignes = []
    for x in range(len(noms)):
        for y in range(x + 1, len(noms)):
            a, b = noms[x], noms[y]
            se = np.sqrt((N * (N + 1) / 12 - corr_ex) * (1 / tailles[a] + 1 / tailles[b]))
            z = (rang_moyen[a] - rang_moyen[b]) / se
            lignes.append((a, b, z, 2 * stats.norm.sf(abs(z))))
    res = pd.DataFrame(lignes, columns=["groupe_a", "groupe_b", "z", "p"])
    res["p_holm"] = multipletests(res["p"], method="holm")[1]
    return res


def spearman_ic(x, y):
    m = pd.notna(x) & pd.notna(y)
    x, y = np.asarray(x[m], float), np.asarray(y[m], float)
    rho, p = stats.spearmanr(x, y)
    n = len(x)
    se = np.sqrt((1 + rho ** 2 / 2) / (n - 3))            # Bonett & Wright (2000)
    lo, hi = np.tanh(np.arctanh(rho) + np.array([-1.96, 1.96]) * se)
    return rho, lo, hi, p, n


def n_(x):
    return f"{int(x):,}".replace(",", "\u202f")


def t_abs_max(rows):
    return max(abs(float(r[3].split(" ")[0].replace(",", "."))) for r in rows)


def fmt_p(p):
    return "< 0,001" if p < 0.001 else f"{p:.3f}".replace(".", ",")


def c(v, d=1):
    """Euros -> centimes, format français."""
    return f"{v * 100:+.{d}f}".replace(".", ",")


def e(v, d=3):
    return f"{v:.{d}f}".replace(".", ",")


def tableau(df: pd.DataFrame) -> str:
    lignes = ["| " + " | ".join(map(str, df.columns)) + " |", "|" + "---|" * len(df.columns)]
    lignes += ["| " + " | ".join(map(str, r)) + " |" for r in df.itertuples(index=False)]
    return "\n".join(lignes) + "\n"


# ---------------------------------------------------------------------------
# Analyses
# ---------------------------------------------------------------------------
def partie_descriptive(d, R):
    R.append("## 1. Statistiques descriptives\n")
    desc = d.groupby("carburant")["prix"].apply(lambda g: pd.Series(descriptives(g))).unstack()
    desc = desc.loc[[v for v in CARBURANTS.values() if v in desc.index]]
    desc.to_csv(SORTIE / "descriptives_carburant.csv")
    t = pd.DataFrame({
        "Carburant": desc.index, "n": desc["n"].astype(int).map(n_),
        "Moyenne": desc["moyenne"].map(e), "Médiane": desc["mediane"].map(e),
        "Écart-type": desc["ecart_type"].map(e), "IQR (Q1–Q3)": [f"{e(a)}–{e(b)}" for a, b in zip(desc["q1"], desc["q3"])],
        "Min–Max": [f"{e(a)}–{e(b)}" for a, b in zip(desc["min"], desc["max"])],
        "CV": desc["cv_pct"].map(lambda v: f"{v:.1f} %".replace(".", ",")),
        "Asymétrie": desc["asymetrie"].map(lambda v: e(v, 2)), "Kurtosis": desc["kurtosis"].map(lambda v: e(v, 2)),
    })
    R += ["### Par carburant (€/L)\n", tableau(t),
          "Lecture : toutes les distributions sont **asymétriques à droite** (asymétrie > 0) et à **queues épaisses** "
          "(kurtosis > 0) : une majorité de stations groupées autour de la médiane et une minorité nettement plus chère. "
          "La moyenne est donc tirée vers le haut ; **la médiane et l'IQR décrivent mieux le prix « typique »**. "
          "La dispersion relative (CV) est faible pour les carburants routiers (3-4 %) et plus forte pour l'E85 et le GPLc.\n",
          "![Distribution des prix](fig1_distributions.png)\n"]

    imp = d.groupby(["carburant", "implantation"])["prix"].apply(lambda g: pd.Series(descriptives(g))).unstack()
    imp.to_csv(SORTIE / "descriptives_implantation.csv")
    rows = []
    for carb in CARBURANTS.values():
        for i in ("Route", "Autoroute"):
            if (carb, i) in imp.index:
                r = imp.loc[(carb, i)]
                rows.append((carb, i, f"{n_(int(r['n']))}", e(r["moyenne"]), e(r["mediane"]), e(r["ecart_type"]), f"{e(r['q1'])}–{e(r['q3'])}"))
    R += ["### Par type d'implantation (€/L)\n",
          tableau(pd.DataFrame(rows, columns=["Carburant", "Implantation", "n", "Moyenne", "Médiane", "Écart-type", "IQR"]))]

    reg = d.groupby(["carburant", "nom_region"])["prix"].apply(lambda g: pd.Series(descriptives(g))).unstack()
    reg.to_csv(SORTIE / "descriptives_region.csv")
    piv = reg["mediane"].unstack(0)[[v for v in CARBURANTS.values()]]
    n_piv = reg["n"].unstack(0)[[v for v in CARBURANTS.values()]]
    piv = piv.sort_values("Gazole")
    t = piv.map(e).where(n_piv.loc[piv.index] >= 20, "—")
    t.insert(0, "Région", t.index)
    t.insert(2, "n Gazole", n_piv.loc[piv.index, "Gazole"].fillna(0).astype(int).map(n_))
    R += ["### Médiane par région (€/L, triée par prix du gazole)\n", tableau(t.reset_index(drop=True)),
          "« — » : moins de 20 stations, médiane non publiée. Le détail complet (moyenne, écart-type, quartiles) "
          "est dans `descriptives_region.csv`.\n",
          "![Prix du gazole par région](fig3_regions_gazole.png)\n"]


def partie_autoroute(d, R):
    R += ["## 2. Tests statistiques\n",
          "### 2.1 L'écart autoroute / route est-il significatif ?\n",
          "**Choix du test.** On compare deux groupes indépendants (stations d'autoroute / de route). "
          "Avant de choisir, on vérifie les conditions du test de Student :\n"]
    rows, pvals, conds = [], [], []
    for carb in CARBURANTS.values():
        x = d.loc[(d["carburant"] == carb) & (d["implantation"] == "Autoroute"), "prix"].to_numpy()
        y = d.loc[(d["carburant"] == carb) & (d["implantation"] == "Route"), "prix"].to_numpy()
        if len(x) < 5:
            continue
        p_norm_a = stats.normaltest(x).pvalue if len(x) >= 20 else stats.shapiro(x).pvalue
        p_norm_r = stats.normaltest(y).pvalue
        p_lev = stats.levene(x, y, center="median").pvalue
        conds.append((carb, len(x), len(y), fmt_p(p_norm_a), fmt_p(p_norm_r),
                      f"{e(np.std(x, ddof=1) / np.std(y, ddof=1), 1)}", fmt_p(p_lev)))
        mw = stats.mannwhitneyu(x, y, alternative="two-sided")
        r_rb = 2 * mw.statistic / (len(x) * len(y)) - 1          # corrélation rang-bisériale
        hl = hodges_lehmann(x, y)
        lo, hi = ic_bootstrap_diff_medianes(x, y)
        w = stats.ttest_ind(x, y, equal_var=False)
        ci_w = w.confidence_interval()
        rows.append(dict(carb=carb, nA=len(x), nR=len(y), medA=np.median(x), medR=np.median(y), hl=hl, lo=lo, hi=hi,
                         rrb=r_rb, p_mw=mw.pvalue, diff_moy=x.mean() - y.mean(), w_lo=ci_w.low, w_hi=ci_w.high, p_w=w.pvalue))
        pvals.append(mw.pvalue)
    R += [tableau(pd.DataFrame(conds, columns=["Carburant", "n autoroute", "n route", "Normalité autoroute (p)",
                                                "Normalité route (p)", "Rapport des écarts-types A/R",
                                                "Égalité des variances, Levene/Brown-Forsythe (p)"])),
          "- **Normalité rejetée** dans presque tous les groupes (test de D'Agostino-Pearson, ou de Shapiro-Wilk pour "
          "les petits effectifs) : les prix sont asymétriques, avec des valeurs extrêmes.\n"
          "- **Variances inégales** : les prix d'autoroute sont plus dispersés (Levene p < 0,05 pour la plupart des carburants).\n"
          "- **Effectifs très déséquilibrés** (environ 400 stations d'autoroute contre plusieurs milliers sur route).\n\n"
          "→ Le test de Student classique (normalité et variances égales) est exclu. **Test principal : Mann-Whitney U** "
          "(non paramétrique, fondé sur les rangs, robuste à l'asymétrie et aux valeurs extrêmes). Il teste si un prix "
          "d'autoroute tiré au hasard tend à dépasser un prix de route. L'ampleur de l'écart est donnée par "
          "l'**estimateur de Hodges-Lehmann** (décalage médian), un **IC à 95 % bootstrap** de la différence des médianes et "
          "la **corrélation rang-bisériale** (taille d'effet, de -1 à 1). En contrôle, on fait un **test t de Welch** "
          "(sans hypothèse d'égalité des variances, valable pour les grands effectifs grâce au théorème central limite) "
          "sur la différence des moyennes. Les p-valeurs sont **corrigées par Holm** car on fait 6 tests (un par carburant).\n"]
    res = pd.DataFrame(rows)
    res["p_holm"] = multipletests(res["p_mw"], method="holm")[1]
    res.to_csv(SORTIE / "test_autoroute_route.csv", index=False)
    t = pd.DataFrame({
        "Carburant": res["carb"], "n A / R": [f"{a} / {n_(b)}" for a, b in zip(res["nA"], res["nR"])],
        "Médiane A / R (€)": [f"{e(a)} / {e(b)}" for a, b in zip(res["medA"], res["medR"])],
        "Écart Hodges-Lehmann (c€)": res["hl"].map(c),
        "IC 95 % diff. médianes (c€)": [f"[{c(a)} ; {c(b)}]" for a, b in zip(res["lo"], res["hi"])],
        "Rang-bisériale": res["rrb"].map(lambda v: e(v, 2)),
        "Mann-Whitney p (Holm)": res["p_holm"].map(fmt_p),
        "Welch : écart des moyennes (c€) [IC 95 %]": [f"{c(m)} [{c(a)} ; {c(b)}]" for m, a, b in zip(res["diff_moy"], res["w_lo"], res["w_hi"])],
    })
    sp95 = res.loc[res["carb"] == "SP95"]
    R += ["**Résultats**\n", tableau(t),
          "*Note :* l'écart de Hodges-Lehmann (médiane des écarts entre toutes les paires de stations) et la différence "
          "des médianes ne mesurent pas exactement la même chose ; pour l'E85, dont la distribution sur autoroute est "
          "très concentrée vers 0,99 €, les deux diffèrent de quelques centimes.\n",
          f"**Conclusion.** Pour tous les carburants avec un effectif d'autoroute suffisant, l'écart est **significatif** "
          f"(p ajusté < 0,001) et **important** : sur autoroute, le gazole coûte environ "
          f"{res.loc[res['carb'] == 'Gazole', 'hl'].iloc[0] * 100:.0f} centimes de plus par litre (Hodges-Lehmann). "
          f"La rang-bisériale proche de 1 signifie que presque toutes les stations d'autoroute sont plus chères que presque "
          f"toutes les stations de route : les deux distributions se chevauchent à peine. Les deux tests (rangs et moyennes) "
          f"concordent."
          + (f" **Exception : le SP95**, avec seulement {int(sp95['nA'].iloc[0])} stations d'autoroute, ne montre pas "
             f"d'écart significatif (p = {fmt_p(sp95['p_holm'].iloc[0])}, IC qui contient 0). Ce n'est pas une preuve "
             "d'absence d'écart : l'échantillon est trop petit pour conclure (puissance insuffisante)."
             if len(sp95) and sp95["p_holm"].iloc[0] >= SEUIL_ALPHA else "")
          + "\n", "![Autoroute vs route](fig2_autoroute_route.png)\n"]


def partie_regions(d, R):
    R += ["### 2.2 Les prix diffèrent-ils réellement d'une région à l'autre ?\n",
          "**Choix du test.** On compare k = 13 groupes indépendants. L'ANOVA à un facteur suppose la normalité des "
          "résidus et l'égalité des variances, deux conditions violées ici (asymétrie et Levene significatif, voir le "
          "tableau). → **Test principal : Kruskal-Wallis** (équivalent non paramétrique de l'ANOVA, sur les rangs), avec "
          "comme taille d'effet **ε²** (part de la variabilité des rangs expliquée par la région : 0,01 faible, 0,06 moyen, "
          "0,14 fort). **Contrôle : ANOVA de Welch** (test d'Alexander-Govern, robuste à l'inégalité des variances). Si le "
          "test global est significatif, le **test post-hoc de Dunn** (corrigé par Holm sur 78 paires) indique *quelles* "
          "régions diffèrent. Régions de moins de 20 stations exclues pour le carburant concerné.\n\n"
          "**Facteur confondant :** la part de stations d'autoroute varie selon les régions. Le test est donc refait "
          "**sur les seules stations de route** pour vérifier que l'effet régional ne vient pas de là.\n"]
    rows = []
    for carb in CARBURANTS.values():
        for perimetre, sub in (("toutes", d), ("route seule", d[d["implantation"] == "Route"])):
            s = sub[sub["carburant"] == carb]
            g = {k: v["prix"].to_numpy() for k, v in s.groupby("nom_region") if len(v) >= 20}
            if len(g) < 3:
                continue
            n, k = sum(map(len, g.values())), len(g)
            kw = stats.kruskal(*g.values())
            eps2 = (kw.statistic - k + 1) / (n - k)
            ag = stats.alexandergovern(*g.values())
            lev = stats.levene(*g.values(), center="median").pvalue
            dunn = dunn_holm(g)
            if carb == "Gazole" and perimetre == "toutes":
                dunn.to_csv(SORTIE / "posthoc_dunn_gazole.csv", index=False)
                nb_sig_gazole = (dunn["p_holm"] < SEUIL_ALPHA).sum()
            meds = {r: np.median(v) for r, v in g.items()}
            rows.append((carb, perimetre, k, f"{n_(n)}", fmt_p(lev), n_(round(kw.statistic)), fmt_p(kw.pvalue),
                         e(eps2, 3), fmt_p(ag.pvalue), f"{(dunn['p_holm'] < SEUIL_ALPHA).sum()} / {len(dunn)}",
                         c(max(meds.values()) - min(meds.values()), 1)))
    eps_route = {r[0]: float(r[7].replace(",", ".")) for r in rows if r[1] == "route seule"}
    ecart_route = {r[0]: r[10] for r in rows if r[1] == "route seule"}
    t = pd.DataFrame(rows, columns=["Carburant", "Stations", "Régions", "n", "Levene p", "H de Kruskal-Wallis",
                                    "p", "ε²", "Welch-ANOVA p", "Paires ≠ (Dunn-Holm)", "Écart médianes max-min (c€)"])
    t.to_csv(SORTIE / "test_regions.csv", index=False)
    R += ["**Résultats**\n", tableau(t),
          "**Conclusion.** Pour **tous les carburants**, les prix diffèrent significativement d'une région à l'autre "
          "(Kruskal-Wallis p < 0,001, confirmé par l'ANOVA de Welch), et l'effet est **aussi fort sur les seules stations "
          "de route** : ce n'est donc pas un artefact lié aux autoroutes. **L'effet n'est pas seulement significatif, il "
          f"est important** : ε² = {e(eps_route['Gazole'], 2)} pour le gazole et de {e(eps_route['E10'], 2)} à "
          f"{e(eps_route['SP95'], 2)} pour les essences (au-delà de 0,14, l'effet est fort). Concrètement, les médianes "
          f"de la région la plus chère et de la moins chère sont séparées de {ecart_route['Gazole'].lstrip('+')} c€/L "
          f"sur le gazole (Corse comprise) et de {ecart_route['E10'].lstrip('+')} c€/L sur l'E10. La géographie est "
          "nette : **l'Ouest (Bretagne, Pays de la Loire, Normandie, Hauts-de-France) est le moins cher ; l'Île-de-France, "
          "l'Auvergne-Rhône-Alpes, la Bourgogne-Franche-Comté et la Corse sont les plus chers**. "
          f"Pour le gazole, {nb_sig_gazole} paires de régions sur 78 diffèrent significativement après correction "
          "(détail : `posthoc_dunn_gazole.csv`).\n",
          "*Limite :* la région est une entité administrative ; elle résume des différences plus concrètes (coûts "
          "logistiques, distance aux raffineries et dépôts, concurrence de la grande distribution, fiscalité "
          "spécifique en Corse), que ces tests ne permettent pas de séparer.\n"]


def partie_correlations(d, R):
    R += ["## 3. Corrélations : de quoi le prix dépend-il ?\n",
          "**Méthode.** Les relations sont monotones mais pas linéaires (densité et population très asymétriques, "
          "prix à queue épaisse) → **corrélation de Spearman** (sur les rangs, insensible aux valeurs extrêmes et aux "
          "transformations monotones), avec un IC à 95 %. Les stations d'autoroute, très chères et isolées, créeraient à "
          "elles seules une corrélation trompeuse : **l'analyse porte sur les stations de route**.\n\n"
          f"- **Densité** = nombre d'autres stations actives dans un rayon de {RAYON_KM} km (calculé à partir des coordonnées).\n"
          "- **Population** = population de la commune de la station.\n"
          "- **Services** = nombre de services déclarés par la station.\n"]
    route = d[d["implantation"] == "Route"]
    rows = []
    for carb in CARBURANTS.values():
        s = route[route["carburant"] == carb]
        for var, lib in (("densite_5km", f"Densité ({RAYON_KM} km)"), ("population", "Population commune"),
                         ("nb_services", "Nb de services")):
            rho, lo, hi, p, n = spearman_ic(s[var], s["prix"])
            rows.append((carb, lib, f"{n_(n)}", f"{e(rho, 3)} [{e(lo, 3)} ; {e(hi, 3)}]", fmt_p(p)))
    t = pd.DataFrame(rows, columns=["Carburant", "Variable", "n", "ρ de Spearman [IC 95 %]", "p"])
    t.to_csv(SORTIE / "correlations_spearman.csv", index=False)
    R += [tableau(t),
          "Repères pour |ρ| : < 0,1 négligeable, 0,1–0,3 faible, 0,3–0,5 modérée, > 0,5 forte.\n",
          f"**Lecture.** Toutes les corrélations sont **négligeables à faibles** (|ρ| ≤ {e(t_abs_max(rows), 2)}). "
          "Beaucoup sont « significatives » uniquement parce que l'échantillon est grand. Le prix **ne dépend presque "
          "pas** de la population de la commune ni du nombre de services. Pour la densité, le sens est même "
          "contre-intuitif : pour le gazole, l'E10, le SP98 et l'E85, plus de concurrents va de pair avec un prix "
          "**légèrement plus élevé**. C'est le signe d'un **facteur confondant** plutôt que d'un effet de la "
          "concurrence : les zones denses sont urbaines (Île-de-France, Sud-Est), où les prix sont plus élevés pour "
          "d'autres raisons (foncier, région). Une corrélation brute ne permet donc pas de dire que « la concurrence "
          "fait monter les prix ».\n",
          "La figure ci-dessous le confirme : la médiane du prix est **stable jusqu'à une dizaine de stations voisines** "
          "et ne monte qu'au-delà de 20, c'est-à-dire dans le cœur des grandes agglomérations (surtout Paris), où le "
          "foncier est cher et les stations de grande distribution absentes.\n",
          "![Densité et prix du gazole](fig4_densite_gazole.png)\n"]

    # services un par un (gazole, route)
    s = route[route["carburant"] == "Gazole"]
    rows, pv = [], []
    for svc in SERVICES_TESTES:
        a, b = s.loc[s[svc], "prix"], s.loc[~s[svc], "prix"]
        if len(a) < 20 or len(b) < 20:
            continue
        mw = stats.mannwhitneyu(a, b)
        rows.append([svc, f"{n_(len(a))} / {n_(len(b))}", e(a.median()), e(b.median()), c(hodges_lehmann(a, b)),
                     e(2 * mw.statistic / (len(a) * len(b)) - 1, 2)])
        pv.append(mw.pvalue)
    adj = multipletests(pv, method="holm")[1]
    for r, p in zip(rows, adj):
        r.append(fmt_p(p))
    R += ["### Services, un par un (gazole, stations de route)\n",
          "Pour chaque service : Mann-Whitney entre stations qui le proposent et les autres, correction de Holm sur "
          f"{len(rows)} tests.\n",
          tableau(pd.DataFrame(rows, columns=["Service", "n avec / sans", "Médiane avec", "Médiane sans",
                                              "Écart H-L (c€)", "Rang-bisériale", "p (Holm)"]))]

    # régression multiple : effets « toutes choses égales par ailleurs »
    R += ["### Régression multiple : effet de chaque facteur à autres facteurs constants\n",
          "Une corrélation simple mélange les effets : les communes peuplées ont aussi plus de stations, plus de "
          "services et une autre géographie. La **régression linéaire multiple** (moindres carrés ordinaires, erreurs "
          "standard robustes HC3 car les variances sont inégales) estime l'effet de chaque variable **en neutralisant "
          "les autres** : implantation, région (effets fixes), log de la population, log de (1 + densité), nombre de "
          "services, automate 24/24. Les coefficients sont en **centimes par litre**.\n"]
    rows = []
    for carb in ("Gazole", "E10", "SP98"):
        s = d[(d["carburant"] == carb)].dropna(subset=["log_pop", "densite_5km"]).copy()
        s["prix_c"] = s["prix"] * 100
        s["log_densite"] = np.log1p(s["densite_5km"])
        s["autoroute"] = (s["implantation"] == "Autoroute").astype(int)
        m = smf.ols("prix_c ~ autoroute + C(nom_region) + log_pop + log_densite + nb_services + automate",
                    data=s).fit(cov_type="HC3")
        for var, lib in (("autoroute", "Autoroute (vs route)"), ("log_pop", "Population ×10"),
                         ("log_densite", "Densité (+1 en log)"), ("nb_services", "+1 service"),
                         ("automate", "Automate 24/24")):
            lo, hi = m.conf_int().loc[var]
            rows.append((carb, lib, f"{m.params[var]:+.2f}".replace(".", ","),
                         f"[{lo:+.2f} ; {hi:+.2f}]".replace(".", ","), fmt_p(m.pvalues[var])))
        rows.append((carb, "R² ajusté (n)", f"{m.rsquared_adj:.3f}".replace(".", ","), f"n = {n_(int(m.nobs))}", ""))
        with open(SORTIE / f"regression_{carb.lower()}.txt", "w") as f:
            f.write(m.summary().as_text())
    R += [tableau(pd.DataFrame(rows, columns=["Carburant", "Variable", "Effet (c€/L)", "IC 95 %", "p"])),
          "*Lecture :* « Population ×10 » = effet d'une commune 10 fois plus peuplée ; « Densité (+1 en log) » ≈ effet "
          "d'environ 2,7 fois plus de stations voisines.\n",
          "**Ce que montre la régression.** À autres facteurs constants, **l'autoroute (+15 à +17 c€) et la région** "
          "expliquent l'essentiel du prix. Population, densité, services et automate ont des effets **statistiquement "
          "détectables mais pratiquement minimes** : moins d'un centime par litre, soit moins que l'écart courant entre "
          "deux stations voisines. L'effet négatif de l'automate 24/24 (−0,4 à −0,7 c€) et celui du DAB vont dans le "
          "sens de stations de grande distribution moins chères (voir ci-dessous). Le modèle laisse 55 à 70 % de la "
          "variabilité inexpliquée (R² ajusté de 0,32 à 0,44) : une grande partie du prix dépend de facteurs absents "
          "des données, au premier rang desquels l'enseigne.\n"]

    R += ["### Corrélation n'est pas causalité\n",
          "- **Facteur confondant majeur absent des données : l'enseigne.** Les stations de grande distribution "
          "(hypermarchés) sont structurellement moins chères, installées en périphérie de communes peuplées, "
          "souvent avec automate 24/24 et peu de services. Une partie des effets « population », « densité » ou "
          "« automate » mesure probablement l'enseigne, pas la variable elle-même. Le flux ne fournit pas l'enseigne ; "
          "l'ajouter (par exemple depuis OpenStreetMap) serait le meilleur moyen de lever ce biais.\n"
          "- **Causalité inverse possible** : une station chère n'attire pas les concurrents de la même façon qu'une "
          "station bon marché, donc la densité peut être en partie une conséquence des prix et non leur cause.\n"
          "- **Indépendance des observations** : des stations voisines ne sont pas indépendantes (concurrence "
          "locale, même zone de chalandise). Les p-valeurs sont donc un peu trop optimistes ; les tailles d'effet et "
          "les IC restent les indicateurs à lire en priorité.\n"
          "- **Coupe transversale** : un seul mois (janvier 2026). Pour parler d'effet causal, il faudrait des "
          "données dans le temps (par exemple : que devient le prix quand un concurrent ouvre ou ferme à proximité ?), "
          "ce que permettra l'historique complet.\n"]


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------
def figures(d):
    ordre = [v for v in CARBURANTS.values() if v in set(d["carburant"])]
    # fig1 : distributions (petits multiples, une série par panneau)
    fig, axes = plt.subplots(2, 3, figsize=(11, 6))
    for ax, carb in zip(axes.flat, ordre):
        p = d.loc[d["carburant"] == carb, "prix"]
        lo, hi = p.quantile([.005, .995])
        ax.hist(p.clip(lo, hi), bins=40, color=BLEU, edgecolor="white", linewidth=0.6)
        ax.axvline(p.median(), color=ENCRE, lw=1.2)
        ax.axvline(p.mean(), color=ENCRE, lw=1.2, ls="--")
        ax.set_title(f"{carb}  (n = {n_(len(p))})", loc="left")
        ax.set_xlabel("€/L")
    axes.flat[0].set_ylabel("Stations"); axes.flat[3].set_ylabel("Stations")
    axes.flat[0].legend(["Médiane", "Moyenne"], frameon=False, fontsize=8)
    fig.suptitle("Distribution des prix par carburant (janvier 2026, 0,5 % extrêmes regroupés aux bords)",
                 x=0.01, ha="left", color=ENCRE, fontsize=12, fontweight="bold")
    fig.tight_layout(); fig.savefig(SORTIE / "fig1_distributions.png"); plt.close(fig)

    # fig2 : autoroute vs route (boîtes côte à côte)
    fig, ax = plt.subplots(figsize=(11, 4.5))
    pos = np.arange(len(ordre))
    for dx, imp, col in ((-0.18, "Route", BLEU), (0.18, "Autoroute", ORANGE)):
        data = [d.loc[(d["carburant"] == k) & (d["implantation"] == imp), "prix"].to_numpy() for k in ordre]
        bp = ax.boxplot(data, positions=pos + dx, widths=0.3, patch_artist=True, showfliers=False,
                        medianprops=dict(color="white", lw=2), whiskerprops=dict(color=col), capprops=dict(color=col))
        for b in bp["boxes"]:
            b.set(facecolor=col, edgecolor=col)
    ax.set_xticks(pos, ordre)
    ax.set_ylabel("€/L")
    ax.legend(handles=[plt.Rectangle((0, 0), 1, 1, color=BLEU), plt.Rectangle((0, 0), 1, 1, color=ORANGE)],
              labels=["Route", "Autoroute"], frameon=False, loc="upper center", ncols=2)
    ax.set_title("Prix route vs autoroute (boîte = Q1–Q3, trait blanc = médiane, moustaches = 1,5 × IQR)", loc="left")
    fig.tight_layout(); fig.savefig(SORTIE / "fig2_autoroute_route.png"); plt.close(fig)

    # fig3 : régions, gazole, stations de route
    s = d[(d["carburant"] == "Gazole") & (d["implantation"] == "Route")]
    meds = s.groupby("nom_region")["prix"].median().sort_values()
    fig, ax = plt.subplots(figsize=(9, 6))
    data = [s.loc[s["nom_region"] == r, "prix"] for r in meds.index]
    ax.boxplot(data, orientation="horizontal", widths=0.55, patch_artist=True, showfliers=False,
               boxprops=dict(facecolor=BLEU, edgecolor=BLEU), medianprops=dict(color="white", lw=2),
               whiskerprops=dict(color=BLEU), capprops=dict(color=BLEU))
    ax.set_yticks(range(1, len(meds) + 1), meds.index)
    ax.axvline(s["prix"].median(), color=GRIS, lw=1.2, ls="--")
    ax.text(s["prix"].median(), 0.45, " médiane nationale", color=ENCRE2, fontsize=8, va="top")
    ax.set_ylim(0.1, len(meds) + 0.6)
    ax.set_xlabel("€/L")
    ax.set_title("Gazole par région, stations de route (triées par médiane)", loc="left")
    fig.tight_layout(); fig.savefig(SORTIE / "fig3_regions_gazole.png"); plt.close(fig)

    # fig4 : densité vs prix (gazole, route) : nuage + médiane par classe de densité
    s = s.dropna(subset=["densite_5km"])
    fig, ax = plt.subplots(figsize=(9, 4.8))
    jitter = s["densite_5km"] + RNG.uniform(-0.3, 0.3, len(s))
    ax.scatter(jitter, s["prix"], s=8, color=BLEU, alpha=0.18, linewidths=0)
    classes = pd.cut(s["densite_5km"], [-1, 0, 2, 5, 10, 20, 40, 1000],
                     labels=["0", "1-2", "3-5", "6-10", "11-20", "21-40", ">40"])
    med = s.groupby(classes, observed=True).agg(x=("densite_5km", "median"), y=("prix", "median"))
    ax.plot(med["x"], med["y"], color=ENCRE, lw=2, marker="o", ms=8, markeredgecolor="white", markeredgewidth=2)
    ax.text(med["x"].iloc[-1], med["y"].iloc[-1], "  médiane par classe", color=ENCRE, fontsize=8, va="center")
    ax.set_xscale("symlog", linthresh=1)
    ax.set_xticks([0, 1, 2, 5, 10, 20, 50], ["0", "1", "2", "5", "10", "20", "50"])
    ax.set_xlim(-0.5, s["densite_5km"].max() * 1.3)
    ax.set_ylim(s["prix"].quantile(.002), s["prix"].quantile(.998))
    ax.set_xlabel(f"Autres stations actives dans un rayon de {RAYON_KM} km (échelle log)")
    ax.set_ylabel("€/L")
    ax.set_title("Gazole : prix selon la densité de stations (stations de route)", loc="left")
    fig.tight_layout(); fig.savefig(SORTIE / "fig4_densite_gazole.png"); plt.close(fig)


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--base", type=Path, default=ICI.parent)
    p.add_argument("--dsn")
    args = p.parse_args()
    SORTIE.mkdir(exist_ok=True)

    d, info = charger(args)
    R = ["# Statistiques sur les prix des carburants\n",
         f"Source : base DataCarbu ({'PostgreSQL' if args.dsn else 'export CSV'}), relevés du "
         f"{info['periode'][0]:%d/%m/%Y} au {info['periode'][1]:%d/%m/%Y}. "
         f"**{n_(info['observations'])} prix** (une observation par station et par carburant) "
         f"pour **{n_(info['stations'])} stations**. Exclusions : {n_(info['lignes_prix_total'] - info['lignes_prix_datees'])} "
         f"lignes de prix sans date (valeurs de remplissage identiques, pas des relevés), {info['exclus_pop_N']} prix "
         f"de stations de type « N » (une seule station). {info['coord_inversees_corrigees']} stations avec latitude et "
         "longitude inversées ont été corrigées avant le calcul des densités. Seuil de significativité : 5 %.\n"
         "Script : `etl/statistiques.py` (reproductible, graine aléatoire fixée pour les bootstraps).\n"]
    partie_descriptive(d, R)
    partie_autoroute(d, R)
    partie_regions(d, R)
    partie_correlations(d, R)
    figures(d)
    (SORTIE / "rapport_statistiques.md").write_text("\n".join(R), encoding="utf-8")
    print(f"Rapport : {SORTIE / 'rapport_statistiques.md'}")


if __name__ == "__main__":
    main()
