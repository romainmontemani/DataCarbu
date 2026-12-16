"""Cahier de recette et rapport de recette et de sécurité (docs/recette/*.md) → HTML → PDF A4.
   ../../.venv/bin/python construire_pdf_recette.py
   puis, pour chaque fichier : Chrome --headless=new --no-pdf-header-footer --print-to-pdf=../recette/<nom>.pdf <nom>_source.html"""
import pathlib
import re
import mistune

ICI = pathlib.Path(__file__).parent
DOCS = {"CAHIER_DE_RECETTE": ("cahier_de_recette", "Plein Carbu — cahier de recette", "landscape"),
        "RAPPORT_RECETTE_SECURITE": ("rapport_recette_securite", "Plein Carbu — rapport de recette et de sécurité", "portrait")}
for source, (nom, titre, sens) in DOCS.items():
    md = (ICI.parent / "recette" / f"{source}.md").read_text(encoding="utf-8")
    corps = mistune.create_markdown(plugins=["table"])(md)
    # Statuts et gravités repérés d'un trait de la couleur d'accent (jamais rouge/vert : charte)
    corps = re.sub(r"<td>(Non conforme|Critique|<strong>Critique</strong>)</td>", r'<td class="fort">\1</td>', corps)
    html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>{titre}</title>
<link href="https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;700&family=Fira+Mono&display=swap" rel="stylesheet">
<style>
@page{{size:A4 {sens};margin:12mm 13mm 12mm 13mm}}
*{{box-sizing:border-box}} html{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;font:9pt/1.42 "Fira Sans",Arial,sans-serif;color:#141414}}
h1{{font-size:17pt;margin:0 0 6pt;padding-bottom:4pt;border-bottom:2pt solid #141414}}
h1::after{{content:"";display:inline-block;width:7pt;height:7pt;background:#B8410A;margin-left:5pt;border-radius:1pt}}
h2{{font-size:12pt;margin:11pt 0 4pt;padding-bottom:2pt;border-bottom:.8pt solid #141414;break-after:avoid}}
h3{{font-size:10pt;margin:8pt 0 3pt;break-after:avoid}}
p{{margin:0 0 5pt}} ul{{margin:0 0 5pt;padding-left:14pt}} li{{margin-bottom:2pt}}
a{{color:#B8410A;text-decoration:none}}
code{{font-family:"Fira Mono",monospace;font-size:7.8pt;background:#FAF7F2;padding:0 2pt;border-radius:2pt}}
table{{border-collapse:collapse;width:100%;margin:3pt 0 7pt;font-size:8pt;line-height:1.32}}
tr{{break-inside:avoid}}
th,td{{border:.6pt solid #8C857C;padding:2.5pt 4pt;vertical-align:top;text-align:left}}
th{{background:#EFE9DF}}
td:first-child{{white-space:nowrap}}
td.fort{{font-weight:700;border-left:3pt solid #B8410A}}
</style></head><body>{corps}</body></html>"""
    (ICI / f"{nom}_source.html").write_text(html, encoding="utf-8")
    print("html", nom)
