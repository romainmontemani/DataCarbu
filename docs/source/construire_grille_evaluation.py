"""Grille d'évaluation des agents (20 questions) : résultats de agents/eval/ → docs/evaluation/grille_evaluation_agents.xlsx.
   python3 docs/source/construire_grille_evaluation.py        (openpyxl ; à relancer après chaque « npm run evaluer »)
Onglets : Synthèse (formules), Grille (une ligne par question, les deux systèmes côte à côte), Réponses, Méthode."""
import json
import re
from datetime import date
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

RACINE = Path(__file__).resolve().parents[2]
EVAL = RACINE / "agents" / "eval"
SORTIE = RACINE / "docs" / "evaluation" / "grille_evaluation_agents.xlsx"
SYSTEMES = {"superviseur": "Plusieurs agents (superviseur)", "agent_unique": "Agent unique"}

# Charte : encre #141414, fond #FAF7F2, accent #B8410A, gris #5A534B ; pas de rouge/vert (règle 4 du CLAUDE.md)
POLICE = "Arial"
ENCRE, FOND, ACCENT, GRIS = "141414", "FAF7F2", "B8410A", "5A534B"
fin = Side(style="thin", color="D8D2C8")
BORD = Border(left=fin, right=fin, top=fin, bottom=fin)


def questions() -> list[dict]:
    src = (EVAL / "questions.ts").read_text(encoding="utf-8")
    motif = re.compile(r'\{ id: (\d+), theme: "([^"]+)", texte: (["`])(.*?)\3,\s*outils: \[([^\]]*)\]', re.S)
    q = [{"id": int(m[1]), "theme": m[2], "texte": " ".join(m[4].split()), "outils": re.findall(r'"([a-z_]+)"', m[5])}
         for m in motif.finditer(src)]
    assert len(q) == 20, f"{len(q)} questions lues dans questions.ts au lieu de 20"
    # Question au texte construit au lancement (station tirée au hasard) : reprendre le modèle de questions.ts.
    modele = re.search(r'q\.texte = `(.*?)`;', src)
    for x in q:
        if not x["texte"] and modele:
            x["texte"] = modele[1].replace("${s.id}", "[station tirée au hasard au lancement]")
    assert all(x["texte"] for x in q), "question sans texte"
    return q


def resultats() -> dict[str, dict[int, dict]]:
    # Dernière évaluation complète (eval/resultats/AAAA-MM-JJ.json), sinon résultats partiels d'une passe en cours.
    finales = sorted((EVAL / "resultats").glob("20??-??-??.json"))
    finale = json.loads(finales[-1].read_text(encoding="utf-8")) if finales else {}
    res = {}
    for s in SYSTEMES:
        f = EVAL / "resultats" / f"partiel-{s}.json"
        lignes = finale.get(s) or (json.loads(f.read_text(encoding="utf-8")) if f.exists() else [])
        res[s] = {x["id"]: x for x in lignes}
    return res


def statut(x: dict | None) -> str:
    if not x or x.get("erreur"):
        return "Non évaluée"
    return "Oui" if x["juste"] else "Non"


def entete(ws, ligne: int, valeurs: list[str]):
    for c, v in enumerate(valeurs, 1):
        cell = ws.cell(ligne, c, v)
        cell.font = Font(name=POLICE, bold=True, color=FOND)
        cell.fill = PatternFill("solid", fgColor=ENCRE)
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        cell.border = BORD


def titre(ws, texte: str, sous_titre: str):
    ws["A1"] = texte
    ws["A1"].font = Font(name=POLICE, bold=True, size=14, color=ENCRE)
    ws["A2"] = sous_titre
    ws["A2"].font = Font(name=POLICE, size=10, color=GRIS)


def construire():
    qs, res = questions(), resultats()
    wb = Workbook()

    # ---------- Grille : une ligne par question, les deux systèmes côte à côte ----------
    g = wb.active
    g.title = "Grille"
    titre(g, "Grille d'évaluation des agents — 20 questions",
          f"Plein Carbu · modèle Groq openai/gpt-oss-120b · bonne réponse calculée par l'API au moment de la question · édition du {date.today():%d/%m/%Y}")
    cols = ["N°", "Thème", "Question", "Outils attendus"]
    for nom in SYSTEMES.values():
        cols += [f"{nom} : réponse juste", f"{nom} : bons outils", f"{nom} : outils appelés",
                 f"{nom} : durée (s)", f"{nom} : jetons", f"{nom} : coût ($)"]
    entete(g, 4, cols)
    for i, q in enumerate(qs):
        r = 5 + i
        ligne = [q["id"], q["theme"], q["texte"], ", ".join(q["outils"]) or "aucun (hors sujet)"]
        for s in SYSTEMES:
            x = res[s].get(q["id"])
            ok = x is not None and not x.get("erreur")
            ligne += [statut(x), ("Oui" if x["bons_outils"] else "Non") if ok else "Non évaluée",
                      ", ".join(x["outils"]) if ok else "",
                      round(x["duree_ms"] / 1000, 1) if ok and x.get("duree_ms") is not None else None,
                      x.get("tokens") if ok else None, x.get("cout_usd") if ok else None]
        for c, v in enumerate(ligne, 1):
            cell = g.cell(r, c, v)
            cell.font = Font(name=POLICE, size=10, color=ENCRE, bold=(v == "Oui" and c > 4))
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            cell.border = BORD
            if v == "Non évaluée":
                cell.font = Font(name=POLICE, size=10, color=GRIS, italic=True)
            if v == "Oui" and c > 4:
                cell.fill = PatternFill("solid", fgColor="F3E2D6")   # accent clair : réussite sans vert
    for c, l in zip(range(1, len(cols) + 1), [5, 13, 52, 22] + [12, 11, 26, 9, 9, 9] * 2):
        g.column_dimensions[get_column_letter(c)].width = l
    for c in (8, 14):
        for r in range(5, 25):
            g.cell(r, c).number_format = "0.0"
    for c in (9, 15):
        for r in range(5, 25):
            g.cell(r, c).number_format = "#,##0"
    for c in (10, 16):
        for r in range(5, 25):
            g.cell(r, c).number_format = "0.000000"
    choix = DataValidation(type="list", formula1='"Oui,Non,Non évaluée"', allow_blank=True)
    g.add_data_validation(choix)
    for c in ("E", "F", "K", "L"):
        choix.add(f"{c}5:{c}24")
    g.freeze_panes = "E5"
    g.row_dimensions[4].height = 45

    # ---------- Synthèse : formules sur la grille ----------
    s = wb.create_sheet("Synthèse", 0)
    titre(s, "Synthèse — agent unique contre plusieurs agents",
          "Calculée par formules à partir de l'onglet Grille : corriger une cellule de la grille met la synthèse à jour.")
    entete(s, 4, ["Indicateur", *SYSTEMES.values()])
    blocs = {"superviseur": ("E", "F", "H", "I", "J"), "agent_unique": ("K", "L", "N", "O", "P")}
    indicateurs = [
        ("Questions évaluées (sur 20)", lambda b: f'=20-COUNTIF(Grille!{b[0]}5:{b[0]}24,"Non évaluée")', "0"),
        ("Réponses justes", lambda b: f'=COUNTIF(Grille!{b[0]}5:{b[0]}24,"Oui")', "0"),
        ("Taux de réponses justes (sur les évaluées)", lambda b: f'=IFERROR(COUNTIF(Grille!{b[0]}5:{b[0]}24,"Oui")/(20-COUNTIF(Grille!{b[0]}5:{b[0]}24,"Non évaluée")),0)', "0.0%"),
        ("Bons outils appelés", lambda b: f'=COUNTIF(Grille!{b[1]}5:{b[1]}24,"Oui")', "0"),
        ("Temps médian par question (s)", lambda b: f"=IFERROR(MEDIAN(Grille!{b[2]}5:{b[2]}24),0)", "0.0"),
        ("Temps total (s)", lambda b: f"=SUM(Grille!{b[2]}5:{b[2]}24)", "0"),
        ("Jetons (total)", lambda b: f"=SUM(Grille!{b[3]}5:{b[3]}24)", "#,##0"),
        ("Coût total au tarif Groq ($)", lambda b: f"=SUM(Grille!{b[4]}5:{b[4]}24)", "0.0000"),
        ("Coût moyen par question ($)", lambda b: f"=IFERROR(SUM(Grille!{b[4]}5:{b[4]}24)/COUNT(Grille!{b[4]}5:{b[4]}24),0)", "0.000000"),
    ]
    for i, (nom, f, fmt) in enumerate(indicateurs):
        r = 5 + i
        s.cell(r, 1, nom).font = Font(name=POLICE, size=10, color=ENCRE, bold=True)
        for c, sys_ in enumerate(SYSTEMES, 2):
            cell = s.cell(r, c, f(blocs[sys_]))
            cell.number_format = fmt
            cell.font = Font(name=POLICE, size=10, color=ENCRE)
        for c in range(1, 4):
            s.cell(r, c).border = BORD
    s["A16"] = "Par thème : réponses justes"
    s["A16"].font = Font(name=POLICE, bold=True, size=11, color=ACCENT)
    entete(s, 17, ["Thème", *SYSTEMES.values()])
    themes = list(dict.fromkeys(q["theme"] for q in qs))
    for i, t in enumerate(themes):
        r = 18 + i
        s.cell(r, 1, t).font = Font(name=POLICE, size=10, color=ENCRE)
        for c, sys_ in enumerate(SYSTEMES, 2):
            b = blocs[sys_][0]
            cell = s.cell(r, c, f'=COUNTIFS(Grille!$B$5:$B$24,$A{r},Grille!{b}$5:{b}$24,"Oui")&" / "&COUNTIF(Grille!$B$5:$B$24,$A{r})')
            cell.font = Font(name=POLICE, size=10, color=ENCRE)
        for c in range(1, 4):
            s.cell(r, c).border = BORD
    s.column_dimensions["A"].width = 44
    s.column_dimensions["B"].width = 30
    s.column_dimensions["C"].width = 22

    # ---------- Réponses : texte intégral ----------
    rp = wb.create_sheet("Réponses")
    titre(rp, "Réponses intégrales des deux systèmes", "Texte renvoyé par l'assistant ; « vérification des nombres » : chaque nombre vient-il d'une sortie d'outil ?")
    entete(rp, 4, ["N°", "Système", "Réponse juste", "Vérification des nombres", "Réponse de l'assistant", "Erreur"])
    r = 5
    for q in qs:
        for sys_, nom in SYSTEMES.items():
            x = res[sys_].get(q["id"]) or {}
            v = x.get("verification_nombres")
            for c, val in enumerate([q["id"], nom, statut(x or None), "" if v is None else ("Oui" if v else "Non"),
                                     x.get("texte") or "", x.get("erreur") or ""], 1):
                cell = rp.cell(r, c, val)
                cell.font = Font(name=POLICE, size=10, color=ENCRE)
                cell.alignment = Alignment(wrap_text=True, vertical="top")
                cell.border = BORD
            r += 1
    for c, l in zip("ABCDEF", [5, 26, 12, 13, 90, 30]):
        rp.column_dimensions[c].width = l
    rp.freeze_panes = "C5"

    # ---------- Méthode ----------
    m = wb.create_sheet("Méthode")
    titre(m, "Méthode et légende", "Reproductible : cd agents && npm run evaluer, puis python3 docs/source/construire_grille_evaluation.py")
    lignes = [
        ("Systèmes comparés", "Agent unique (tous les outils) contre superviseur qui délègue à 3 spécialistes (prospecteur, analyste, vigie). Même modèle : openai/gpt-oss-120b sur Groq."),
        ("Bonne réponse", "Calculée par le code, par l'API de la plateforme, au moment de la question (les prix changent toutes les 10 minutes). Nombre attendu à ±0,0015 €, mot-clé, mise en attente de validation, ou refus pour les questions hors sujet."),
        ("Bons outils", "Tous les outils attendus ont été appelés (aucun pour une question hors sujet)."),
        ("Non évaluée", "Question non notée : erreur du modèle (quota Groq dépassé) ou vérité terrain indisponible. Exclue du taux de réponses justes."),
        ("Jetons et coût", "Jetons d'entrée + sortie, sous-agents compris ; coût au tarif payant de Groq (offre gratuite utilisée en pratique)."),
        ("Garde-fous", "Les alertes proposées pendant l'évaluation sont refusées à la fin : rien n'est créé. Nombre d'étapes limité par agent."),
        ("Fichiers sources", "agents/eval/questions.ts (questions), agents/eval/evaluer.ts (notation), agents/eval/resultats/ (résultats bruts JSON), agents/eval/RESULTATS.md (rapport)."),
    ]
    for i, (k, v) in enumerate(lignes):
        m.cell(4 + i, 1, k).font = Font(name=POLICE, bold=True, size=10, color=ENCRE)
        c = m.cell(4 + i, 2, v)
        c.font = Font(name=POLICE, size=10, color=ENCRE)
        c.alignment = Alignment(wrap_text=True, vertical="top")
        m.row_dimensions[4 + i].height = 42
    m.column_dimensions["A"].width = 20
    m.column_dimensions["B"].width = 110

    wb.calculation.fullCalcOnLoad = True   # Excel recalcule les formules à l'ouverture
    SORTIE.parent.mkdir(parents=True, exist_ok=True)
    wb.save(SORTIE)
    for sys_, nom in SYSTEMES.items():
        ev = [x for x in res[sys_].values() if not x.get("erreur")]
        print(f"{nom} : {len(ev)}/20 évaluées, {sum(x['juste'] for x in ev)} justes, {sum(x['bons_outils'] for x in ev)} bons outils")
    print(f"Écrit : {SORTIE.relative_to(RACINE)}")


if __name__ == "__main__":
    construire()
