import re, pathlib, markdown
D = pathlib.Path("/Users/romainmontemani/Desktop/DataCarbu/docs/runbook")
fichiers = ["RUNBOOK_MISE_EN_PLACE.md"]
LISTE = re.compile(r"^\s*([-*]|\d+\.)\s")
def prepare(md):
    sortie, prec = [], ""
    for l in md.split("\n"):
        if re.match(r"^ {3}\S", l): l = " " + l
        if l.startswith("> ") and LISTE.match(l[2:]) and prec.startswith("> ") and not LISTE.match(prec[2:]):
            sortie.append(">")
        elif LISTE.match(l) and prec.strip() and not LISTE.match(prec) and not prec.lstrip().startswith(("```", ">")):
            sortie.append("")
        sortie.append(l); prec = l
    return "\n".join(sortie)
def conv(md):
    md = prepare(md)
    h = markdown.markdown(md, extensions=["tables", "pymdownx.superfences", "sane_lists"])
    # liens internes vers les fiches -> ancres ; autres liens relatifs -> texte seul
    h = re.sub(r'href="(ADR-\d{3})[^"]*\.md"', lambda m: f'href="#{m.group(1).lower()}"', h)
    h = re.sub(r'<a href="(?!https?://|#)[^"]*">(.*?)</a>', r'\1', h)
    return h
parties = []
for f in fichiers:
    md = (D / f).read_text(encoding="utf-8")
    if f == "README.md":
        md = md.replace("# Fiches de décision (ADR) — DataCarbu\n", "")
        parties.append(f'<section class="synthese"><h2>Synthèse des décisions</h2>{conv(md)}</section>')
    else:
        parties.append(f'<section>{conv(md)}</section>')
html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8">
<title>Plein Carbu — Runbook de mise en place</title>
<link href="https://fonts.googleapis.com/css2?family=Fira+Sans:ital,wght@0,400;0,700;1,400&display=swap" rel="stylesheet">
<style>
@page{{size:A4;margin:16mm 17mm 15mm 17mm;
  @bottom-right{{content:counter(page) " / " counter(pages);font:8pt "Fira Sans",Arial,sans-serif;color:#5A534B}}
  @bottom-left{{content:"Plein Carbu · Runbook de mise en place · 15/12/2026";font:8pt "Fira Sans",Arial,sans-serif;color:#5A534B}}}}
*{{box-sizing:border-box}}
html{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;font:9.6pt/1.42 "Fira Sans",Arial,sans-serif;color:#141414}}
.couv{{border-top:3pt solid #141414;padding-top:8pt;margin-bottom:10pt}}
.couv .haut{{display:flex;justify-content:space-between;font-size:8.5pt;color:#5A534B}}
.couv h1{{font-size:22pt;line-height:1.15;margin:10pt 0 4pt}}
.couv p{{color:#5A534B;margin:0 0 3pt}}
h1{{font-size:19pt;line-height:1.2;margin:0 0 6pt;padding-bottom:4pt;border-bottom:2pt solid #141414}}
h2{{font-size:11.5pt;margin:11pt 0 4pt;padding-bottom:2pt;border-bottom:.8pt solid #141414}}
.synthese>h2{{font-size:13pt;border-bottom:2pt solid #141414;margin-top:4pt}}
p{{margin:0 0 5pt}} ul,ol{{margin:0 0 5pt;padding-left:15pt}} li{{margin-bottom:2pt}}
strong{{font-weight:700}}
.fiche{{break-before:page}}
.fiche h1+p{{border-left:4pt solid #B8410A;background:#FAF7F2;padding:4pt 8pt;font-size:9pt}}
table{{border-collapse:collapse;width:100%;margin:4pt 0 7pt;font-size:8.4pt;line-height:1.32;break-inside:auto}}
tr{{break-inside:avoid}}
th,td{{border:.6pt solid #8C857C;padding:3pt 4.5pt;vertical-align:top;text-align:left}}
th{{background:#EFE9DF}} .synthese td:first-child{{white-space:nowrap}}
code{{font-family:Menlo,Consolas,monospace;font-size:8.2pt;background:#F3EFE8;padding:0 2pt}}
pre{{background:#F3EFE8;border:.6pt solid #D9D2C7;padding:5pt 7pt;font-size:8pt;line-height:1.35;break-inside:avoid}}
pre code{{background:none;padding:0}}
a{{color:#141414;text-decoration:underline;text-decoration-color:#B8410A}}
h2,h1,h3{{break-after:avoid}} h3{{font-size:10.2pt;margin:8pt 0 3pt}} hr{{border:0;border-top:.8pt solid #8C857C;margin:8pt 0}}
blockquote{{margin:4pt 0 7pt;border-left:4pt solid #B8410A;background:#FAF7F2;padding:4pt 8pt}}
</style></head><body>
<div class="couv"><div class="haut"><span>Plein Carbu · Runbook</span><span>15 décembre 2026</span></div></div>
{''.join(parties)}
</body></html>"""
pathlib.Path("/Users/romainmontemani/Desktop/DataCarbu/docs/source/runbook_source.html").write_text(html, encoding="utf-8")
print("html ok", len(html))
