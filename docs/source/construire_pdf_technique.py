"""Documentation technique (docs/technique/DOCUMENTATION_TECHNIQUE.md) → documentation_technique_source.html → PDF A4.
   ../../.venv/bin/python construire_pdf_technique.py
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer \
     --print-to-pdf=../technique/documentation_technique.pdf documentation_technique_source.html"""
import pathlib
import mistune

ICI = pathlib.Path(__file__).parent
md = (ICI.parent / "technique" / "DOCUMENTATION_TECHNIQUE.md").read_text(encoding="utf-8")
corps = mistune.create_markdown(plugins=["table"])(md)
html = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Plein Carbu — documentation technique</title>
<link href="https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;500;700&family=Fira+Mono&display=swap" rel="stylesheet">
<style>
@page{{size:A4;margin:14mm 15mm 13mm 15mm}}
*{{box-sizing:border-box}} html{{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
body{{margin:0;font:9.4pt/1.45 "Fira Sans",Arial,sans-serif;color:#141414}}
h1{{font-size:18pt;margin:0 0 6pt;padding-bottom:4pt;border-bottom:2pt solid #141414}}
h1::after{{content:"";display:inline-block;width:7pt;height:7pt;background:#B8410A;margin-left:5pt;border-radius:1pt}}
h2{{font-size:12pt;margin:12pt 0 4pt;padding-bottom:2pt;border-bottom:.8pt solid #141414;break-after:avoid}}
p{{margin:0 0 5pt}} ul{{margin:0 0 5pt;padding-left:14pt}} li{{margin-bottom:2pt}}
a{{color:#B8410A;text-decoration:none}}
code{{font-family:"Fira Mono",monospace;font-size:8.4pt;background:#FAF7F2;padding:0 2pt;border-radius:2pt}}
pre{{background:#FAF7F2;border-left:3pt solid #B8410A;padding:5pt 7pt;font-size:6.3pt;line-height:1.3;white-space:pre;overflow:hidden;break-inside:avoid}}
pre code{{background:none;padding:0;font-size:inherit}}
table{{border-collapse:collapse;width:100%;margin:3pt 0 7pt;font-size:8.6pt;line-height:1.35}}
tr{{break-inside:avoid}}
th,td{{border:.6pt solid #8C857C;padding:3pt 5pt;vertical-align:top;text-align:left}}
th{{background:#EFE9DF}}
</style></head><body>{corps}</body></html>"""
(ICI / "documentation_technique_source.html").write_text(html, encoding="utf-8")
print("html ok")
