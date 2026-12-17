#!/usr/bin/env python3
"""
Feuille de route Plein Carbu : une seule source (docs/feuille-de-route/feuille_de_route.json) pour le document et le tableau.

    python3 deploiement/github/feuille_de_route.py verifier
    python3 deploiement/github/feuille_de_route.py markdown
    python3 deploiement/github/feuille_de_route.py github --org plein-carbu --depot plein-carbu            # affiche seulement
    python3 deploiement/github/feuille_de_route.py github --org plein-carbu --depot plein-carbu --appliquer
    python3 deploiement/github/feuille_de_route.py hebdo  --org plein-carbu --projet 1                     # instantané de la semaine

« github » est idempotent : relancé, il complète sans dupliquer (issues repérées par « [US-xx] » dans le titre).
Prérequis : gh connecté avec les droits projet (`gh auth refresh -s project,read:org`).
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
SOURCE = RACINE / "docs/feuille-de-route/feuille_de_route.json"
DOC = RACINE / "docs/feuille-de-route/FEUILLE_DE_ROUTE.md"
HEBDO = RACINE / "docs/feuille-de-route/hebdo"
TITRE_PROJET = "Plein Carbu — feuille de route"


def charger() -> dict:
    return json.loads(SOURCE.read_text(encoding="utf-8"))


def fr(d: str) -> str:
    return date.fromisoformat(d).strftime("%d/%m/%Y") if d else "—"


# ------------------------------------------------------------------ vérification
def verifier(f: dict) -> list[str]:
    erreurs, ids = [], {s["id"] for s in f["stories"]}
    ordre = {s["id"]: i for i, s in enumerate(f["sprints"])}
    par_id = {s["id"]: s for s in f["stories"]}
    for s in f["stories"]:
        if s["statut"] not in f["colonnes"]:
            erreurs.append(f"{s['id']} : statut inconnu {s['statut']}")
        if not s["criteres"]:
            erreurs.append(f"{s['id']} : aucun critère d'acceptation")
        for d in s["depend"]:
            if d not in ids:
                erreurs.append(f"{s['id']} dépend de {d}, inconnue")
            elif s["sprint"] and par_id[d]["sprint"] and ordre[par_id[d]["sprint"]] > ordre[s["sprint"]]:
                erreurs.append(f"{s['id']} ({s['sprint']}) dépend de {d}, prévue plus tard ({par_id[d]['sprint']})")
    # cycles
    visite, pile = set(), set()

    def dfs(n):
        if n in pile:
            erreurs.append(f"cycle de dépendances passant par {n}")
            return
        if n in visite:
            return
        pile.add(n)
        for d in par_id[n]["depend"]:
            if d in par_id:
                dfs(d)
        pile.discard(n)
        visite.add(n)
    for n in par_id:
        dfs(n)
    return erreurs


def charge(f: dict) -> dict[str, int]:
    c = Counter()
    for s in f["stories"]:
        if s["sprint"]:
            c[s["sprint"]] += s["points"]
    return c


# ------------------------------------------------------------------ document
def markdown(f: dict) -> str:
    epics = {e["id"]: e for e in f["epics"]}
    jalons = {j["id"]: j for j in f["jalons"]}
    par_sprint, par_epic = defaultdict(list), defaultdict(list)
    for s in f["stories"]:
        par_sprint[s["sprint"]].append(s)
        par_epic[s["epic"]].append(s)
    pts = charge(f)
    L = [f"# {f['titre']}", "",
         f"Mise à jour : {fr(f['mise_a_jour'])}. **Document généré** depuis `feuille_de_route.json` : modifier le JSON, puis",
         "`python3 deploiement/github/feuille_de_route.py markdown`. L'avancement réel est sur le **tableau GitHub Projects** ;",
         "son instantané de chaque semaine est dans [hebdo/](hebdo/).", ""]
    if f.get("etat_reel"):
        L += [f"> {ligne}" for ligne in f["etat_reel"]] + [""]
    L += ["## Hypothèses", ""]
    L += [f"- {h}" for h in f["hypotheses"]]
    L += ["", "## Jalons", "", "| Jalon | Échéance | Atteint quand… |", "|---|---|---|"]
    L += [f"| **{j['titre']}** | {fr(j['echeance'])} | {j['critere']} |" for j in f["jalons"]]
    L += ["", "## Sprints", "", "| Sprint | Dates | Objectif | Stories | Points |", "|---|---|---|---|---|"]
    for sp in f["sprints"]:
        st = ", ".join(s["id"] for s in par_sprint[sp["id"]])
        L.append(f"| {sp['id']} | {fr(sp['debut'])} → {fr(sp['fin'])} | {sp['objectif']} | {st} | {pts[sp['id']]} |")
    L += ["", "## Dépendances (chemin vers la démo)", "", "```mermaid", "flowchart LR"]
    for s in f["stories"]:
        for d in s["depend"]:
            L.append(f"  {d.replace('-', '')}[{d}] --> {s['id'].replace('-', '')}[{s['id']}]")
    L += ["```", "", "## Epics et user stories", ""]
    for e in f["epics"]:
        st = par_epic[e["id"]]
        L += [f"### {e['id']} — {e['titre']}", "", f"{e['description']} *Source : {e['source']}.*", ""]
        for s in st:
            j = jalons.get(s["jalon"], {}).get("id", "hors MVP")
            dep = ", ".join(s["depend"]) or "aucune"
            L += [f"#### {s['id']} — {s['titre']}", "",
                  f"*{s['histoire']}*", "",
                  f"Sprint **{s['sprint'] or '—'}** · jalon **{j}** · {s['points']} pts · statut **{s['statut']}** · dépend de : {dep}", "",
                  "Critères d'acceptation :", ""]
            L += [f"- [{'x' if s['statut'] == 'Terminé' else ' '}] {c}" for c in s["criteres"]]
            L.append("")
    L += ["## Risques", "", "| Id | Type | Risque | Probabilité | Impact | Réponse prévue |", "|---|---|---|---|---|---|"]
    L += [f"| {r['id']} | {r['type']} | {r['risque']} | {r['probabilite']} | {r['impact']} | {r['reponse']} |" for r in f["risques"]]
    L += ["", "## Rituel hebdomadaire (le tableau vit)", "",
          "| Quand | Quoi | Trace |", "|---|---|---|",
          "| Lundi matin, 30 min | Revue du sprint écoulé, démo de ce qui est **Terminé**, choix des stories du sprint | Champ « Sprint » des cartes |",
          "| Chaque jour | Déplacer sa carte ; au plus 2 cartes « En cours » et 2 « En revue » par personne | Tableau |",
          "| Vendredi | Instantané `feuille_de_route.py hebdo`, vélocité, risques relus | `hebdo/AAAA-Sxx.md` (PR) |",
          "| Fin de sprint | Relire CLAUDE.md et les risques ; ajuster le plan dans le JSON | PR sur `feuille_de_route.json` |", "",
          "Règles des colonnes : **En cours** = une branche existe ; **En revue** = une PR est ouverte ; **Terminé** = la définition",
          "de « terminé » de CLAUDE.md est remplie (PR fusionnée et vérifiée en staging).", ""]
    return "\n".join(L)


# ------------------------------------------------------------------ GitHub
class GH:
    def __init__(self, appliquer: bool):
        self.appliquer = appliquer

    def run(self, args: list[str], entree: str | None = None, lecture=False) -> str:
        if not self.appliquer and not lecture:
            print("  $ gh " + " ".join(a if " " not in a else repr(a) for a in args)[:200])
            return ""
        r = subprocess.run(["gh", *args], input=entree, capture_output=True, text=True)
        if r.returncode != 0:
            raise RuntimeError(f"gh {' '.join(args[:3])} : {r.stderr.strip()[:300]}")
        return r.stdout

    def json(self, args: list[str]):
        return json.loads(self.run(args, lecture=True) or "null")


def corps_story(s: dict, numeros: dict[str, int], epics: dict) -> str:
    dep = ", ".join(f"#{numeros[d]} ({d})" if d in numeros else d for d in s["depend"]) or "aucune"
    lignes = [f"**{s['histoire']}**", "", f"Epic : {s['epic']} — {epics[s['epic']]['titre']} · Points : {s['points']} · Sprint : {s['sprint'] or '—'}",
              f"Dépend de : {dep}", "", "### Critères d'acceptation", ""]
    lignes += [f"- [{'x' if s['statut'] == 'Terminé' else ' '}] {c}" for c in s["criteres"]]
    lignes += ["", "### Définition de « terminé »", "Voir CLAUDE.md : tests, PR relue par un autre membre, vérifié en staging, charte respectée."]
    return "\n".join(lignes)


def github(f: dict, org: str, depot: str, appliquer: bool):
    gh, repo = GH(appliquer), f"{org}/{depot}"
    epics = {e["id"]: e for e in f["epics"]}
    print(f"== {'APPLICATION' if appliquer else 'SIMULATION (rien n’est envoyé ; ajouter --appliquer)'} sur {repo}")

    print("== Étiquettes")
    for e in f["epics"]:
        gh.run(["label", "create", e["id"], "-R", repo, "--color", "B8410A", "--description", e["titre"][:100], "--force"])
    for nom, couleur in (("epic", "141414"), ("story", "5A534B"), ("hors-mvp", "D9D2C7")):
        gh.run(["label", "create", nom, "-R", repo, "--color", couleur, "--force"])

    print("== Jalons")
    existants = {m["title"] for m in (gh.json(["api", f"repos/{repo}/milestones?state=all&per_page=100"]) or [])} if appliquer else set()
    for j in f["jalons"]:
        if j["titre"] not in existants:
            gh.run(["api", f"repos/{repo}/milestones", "-f", f"title={j['titre']}", "-f", f"due_on={j['echeance']}T17:00:00Z",
                    "-f", f"description={j['critere']}"])

    print("== Issues (stories puis epics)")
    issues = gh.json(["issue", "list", "-R", repo, "--state", "all", "--limit", "500", "--json", "number,title,url"]) if appliquer else []
    num = {i["title"].split("]")[0].lstrip("["): i["number"] for i in (issues or []) if i["title"].startswith("[")}
    url = {i["title"].split("]")[0].lstrip("["): i["url"] for i in (issues or []) if i["title"].startswith("[")}
    jalon_titre = {j["id"]: j["titre"] for j in f["jalons"]}
    for s in f["stories"]:
        if s["id"] in num:
            continue
        args = ["issue", "create", "-R", repo, "--title", f"[{s['id']}] {s['titre']}", "--body-file", "-",
                "--label", ",".join(["story", s["epic"]] + (["hors-mvp"] if not s["jalon"] else []))]
        if s["jalon"]:
            args += ["--milestone", jalon_titre[s["jalon"]]]
        sortie = gh.run(args, entree=corps_story(s, num, epics)).strip()
        if sortie:
            url[s["id"]], num[s["id"]] = sortie, int(sortie.rstrip("/").split("/")[-1])
    if appliquer:   # 2e passage : dépendances avec les vrais numéros
        for s in f["stories"]:
            if s["depend"]:
                gh.run(["issue", "edit", str(num[s["id"]]), "-R", repo, "--body-file", "-"], entree=corps_story(s, num, epics))
    for e in f["epics"]:
        if e["id"] in num:
            continue
        enfants = [s for s in f["stories"] if s["epic"] == e["id"]]
        corps = "\n".join([e["description"], f"Source : {e['source']}", "", "### Stories", ""] +
                          [f"- [{'x' if s['statut'] == 'Terminé' else ' '}] #{num.get(s['id'], s['id'])} {s['titre']}" for s in enfants])
        sortie = gh.run(["issue", "create", "-R", repo, "--title", f"[{e['id']}] {e['titre']}", "--body-file", "-",
                         "--label", f"epic,{e['id']}"], entree=corps).strip()
        if sortie:
            url[e["id"]], num[e["id"]] = sortie, int(sortie.rstrip("/").split("/")[-1])

    print("== Projet")
    try:
        projets = (gh.json(["project", "list", "--owner", org, "--format", "json"]) or {}).get("projects", []) if appliquer else []
    except RuntimeError as e:
        print(f"  ! Tableau non créé : le jeton gh n'a pas le droit « project » ({e}).\n"
              "    Lancer `gh auth refresh -s project` (connexion dans le navigateur), puis relancer cette commande.")
        return
    p = next((x for x in projets if x["title"] == TITRE_PROJET), None)
    if not p:
        p = json.loads(gh.run(["project", "create", "--owner", org, "--title", TITRE_PROJET, "--format", "json"]) or '{"number":0,"id":"?"}')
    gh.run(["project", "link", str(p["number"]), "--owner", org, "--repo", repo])
    if not appliquer:
        print("  (puis : champs Statut/Sprint/Points/Epic, ajout des issues, partage avec l'équipe « professeurs »)")
        return

    champs = {c["name"]: c for c in gh.json(["project", "field-list", str(p["number"]), "--owner", org, "--format", "json"])["fields"]}
    statut = champs["Status"]
    if {o["name"] for o in statut.get("options", [])} != set(f["colonnes"]):
        # Renommage des colonnes (API GraphQL ; repli : renommer à la main dans Settings → Status)
        options = ",".join(f'{{name:"{c}",color:{col},description:""}}' for c, col in zip(f["colonnes"], ["GRAY", "ORANGE", "YELLOW", "GREEN"]))
        try:
            gh.run(["api", "graphql", "-f", f'query=mutation{{updateProjectV2Field(input:{{fieldId:"{statut["id"]}",singleSelectOptions:[{options}]}}){{clientMutationId}}}}'])
        except RuntimeError as e:
            print(f"  ! Colonnes non renommées automatiquement ({e}). Renommer Status en : {', '.join(f['colonnes'])}, puis relancer.")
            return
    a_creer = {"Sprint": [s["id"] for s in f["sprints"]], "Epic": [e["id"] for e in f["epics"]]}
    for nom, opts in a_creer.items():
        if nom not in champs:
            gh.run(["project", "field-create", str(p["number"]), "--owner", org, "--name", nom, "--data-type", "SINGLE_SELECT",
                    "--single-select-options", ",".join(opts)])
    if "Points" not in champs:
        gh.run(["project", "field-create", str(p["number"]), "--owner", org, "--name", "Points", "--data-type", "NUMBER"])
    champs = {c["name"]: c for c in gh.json(["project", "field-list", str(p["number"]), "--owner", org, "--format", "json"])["fields"]}
    opt = lambda champ, nom: next(o["id"] for o in champs[champ]["options"] if o["name"] == nom)

    print("== Cartes")
    for s in f["stories"]:
        item = json.loads(gh.run(["project", "item-add", str(p["number"]), "--owner", org, "--url", url[s["id"]], "--format", "json"]))["id"]
        base = ["project", "item-edit", "--id", item, "--project-id", p["id"]]
        gh.run(base + ["--field-id", champs["Status"]["id"], "--single-select-option-id", opt("Status", s["statut"])])
        gh.run(base + ["--field-id", champs["Epic"]["id"], "--single-select-option-id", opt("Epic", s["epic"])])
        gh.run(base + ["--field-id", champs["Points"]["id"], "--number", str(s["points"])])
        if s["sprint"]:
            gh.run(base + ["--field-id", champs["Sprint"]["id"], "--single-select-option-id", opt("Sprint", s["sprint"])])
        if s["statut"] == "Terminé":
            gh.run(["issue", "close", str(num[s["id"]]), "-R", repo, "--comment", "Réalisé avant la création du tableau (voir feuille de route)."])
        print(f"  {s['id']} → {s['statut']}")

    print("== Partage avec l'équipe « professeurs » (lecture)")
    try:
        equipe = gh.json(["api", f"orgs/{org}/teams/professeurs"])["node_id"]
        gh.run(["api", "graphql", "-f", f'query=mutation{{updateProjectV2Collaborators(input:{{projectId:"{p["id"]}",collaborators:[{{teamId:"{equipe}",role:READER}}]}}){{clientMutationId}}}}'])
        print("  partagé")
    except (RuntimeError, KeyError, TypeError) as e:
        print(f"  ! À faire à la main : Projet → Settings → Manage access → équipe professeurs → Read ({e})")
    print(f"TERMINÉ : {p.get('url', '')}\nÀ faire une fois dans l'interface : vue « Board » groupée par Status ; Workflows : "
          "« Item closed » et « Pull request merged » → Terminé, « Auto-add » pour le dépôt.")


# ------------------------------------------------------------------ instantané hebdomadaire
def hebdo(org: str, projet: int):
    gh = GH(True)
    items = gh.json(["project", "item-list", str(projet), "--owner", org, "--format", "json", "--limit", "500"])["items"]
    auj = date.today()
    an, sem, _ = auj.isocalendar()
    par_statut = Counter(i.get("status", "—") for i in items)
    points = Counter()
    for i in items:
        points[i.get("status", "—")] += i.get("points") or 0
    L = [f"# Instantané {an}-S{sem:02d} ({auj:%d/%m/%Y})", "", "| Colonne | Cartes | Points |", "|---|---|---|"]
    L += [f"| {c} | {par_statut.get(c, 0)} | {points.get(c, 0):g} |" for c in charger()["colonnes"]]
    L += ["", "| Carte | Colonne | Sprint |", "|---|---|---|"]
    L += [f"| {i.get('title', '')} | {i.get('status', '—')} | {i.get('sprint', '—')} |" for i in sorted(items, key=lambda x: x.get("title", ""))]
    HEBDO.mkdir(parents=True, exist_ok=True)
    sortie = HEBDO / f"{an}-S{sem:02d}.md"
    sortie.write_text("\n".join(L) + "\n", encoding="utf-8")
    print(f"écrit : {sortie.relative_to(RACINE)}")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sp = p.add_subparsers(dest="cmd", required=True)
    sp.add_parser("verifier")
    sp.add_parser("markdown")
    g = sp.add_parser("github")
    g.add_argument("--org", required=True)
    g.add_argument("--depot", required=True)
    g.add_argument("--appliquer", action="store_true")
    h = sp.add_parser("hebdo")
    h.add_argument("--org", required=True)
    h.add_argument("--projet", type=int, required=True)
    a = p.parse_args()
    f = charger()
    if a.cmd in ("verifier", "markdown", "github"):
        err = verifier(f)
        for e in err:
            print("ERREUR :", e)
        if err:
            sys.exit(1)
    if a.cmd == "verifier":
        print("ok —", len(f["stories"]), "stories ; points par sprint :", dict(sorted(charge(f).items())))
    elif a.cmd == "markdown":
        DOC.write_text(markdown(f), encoding="utf-8")
        print("écrit :", DOC.relative_to(RACINE))
    elif a.cmd == "github":
        github(f, a.org, a.depot, a.appliquer)
    else:
        hebdo(a.org, a.projet)


if __name__ == "__main__":
    main()
