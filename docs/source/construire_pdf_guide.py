"""Guide du client pilote (docs/guide/GUIDE_UTILISATEUR.md) → guide_utilisateur_source.html → PDF A4 d'une page.
   ../../.venv/bin/python construire_pdf_guide.py
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer \
     --print-to-pdf=../guide/guide_utilisateur.pdf guide_utilisateur_source.html"""
import pathlib
import mistune

ICI = pathlib.Path(__file__).parent
md = (ICI.parent / "guide" / "GUIDE_UTILISATEUR.md").read_text(encoding="utf-8")
corps = mistune.create_markdown(plugins=["table"])(md)
html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Plein Carbu — guide du client pilote</title>
<link href="https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;700&display=swap" rel="stylesheet">
<style>
@page{{size:A4;margin:11mm 13mm 10mm 13mm}}
*{{box-sizing:border-box}} html{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;font:8.6pt/1.36 "Fira Sans",Arial,sans-serif;color:#141414}}
h1{{font-size:17pt;margin:0 0 3pt;padding-bottom:3pt;border-bottom:2pt solid #141414}}
h1::after{{content:"";display:inline-block;width:6pt;height:6pt;background:#B8410A;margin-left:4pt;border-radius:1pt}}
h2{{font-size:10.5pt;margin:7pt 0 3pt;padding-bottom:1.5pt;border-bottom:.8pt solid #141414}}
p{{margin:0 0 4pt}} ul{{margin:0 0 4pt;padding-left:13pt}} li{{margin-bottom:1.5pt}}
h1+p{{border-left:3pt solid #B8410A;background:#FAF7F2;padding:3pt 7pt}}
table{{border-collapse:collapse;width:100%;margin:2pt 0 5pt;font-size:8.2pt;line-height:1.3}}
th,td{{border:.6pt solid #8C857C;padding:2.5pt 4pt;vertical-align:top;text-align:left}}
th{{background:#EFE9DF}} td:first-child{{white-space:nowrap;font-weight:500}}
</style></head><body>{corps}</body></html>"""
(ICI / "guide_utilisateur_source.html").write_text(html, encoding="utf-8")
print("html ok")
