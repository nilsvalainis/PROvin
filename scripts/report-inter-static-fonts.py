"""
Statiskie Inter fonti servera PDF (02.12.2026).

Mainīgais Inter (wght 100-900) Chromium/Skia PDF iegulst kā Type3 fontus (katrs svars x apakškopa = atsevišķs
Type3 fonts ar glifiem kā zīmējuma procedūrām). Printeri Type3 fontus apstrādā lēni (bez fontu kešatmiņas), tāpēc
drukāšana «domā» pēc katras lapas. Statiski fonti tiek iegulti kā parasti TrueType (CIDFontType2).

Šis skripts no tiem pašiem mainīgajiem failiem izveido statiskus eksemplārus TIEŠI tajos svaros, ko lieto atskaites
CSS - izskats nemainās. Palaišana (vajag fontTools + brotli):
  python3 scripts/report-inter-static-fonts.py
"""
import os
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "fonts", "report-inter")
SUBSETS = ["inter-latin", "inter-latin-ext", "inter-cyrillic", "inter-cyrillic-ext"]
# Jāsakrīt ar REPORT_INTER_STATIC_WEIGHTS (lib/report-pdf-fonts.ts).
WEIGHTS = [400, 500, 550, 600, 650, 700, 750, 800, 900]

os.makedirs(os.path.join(ROOT, "static"), exist_ok=True)
for sub in SUBSETS:
    for w in WEIGHTS:
        font = TTFont(os.path.join(ROOT, f"{sub}.woff2"))
        inst = instantiateVariableFont(font, {"wght": w}, updateFontNames=False)
        inst["OS/2"].usWeightClass = w
        inst.flavor = "woff2"
        out = os.path.join(ROOT, "static", f"{sub}-{w}.woff2")
        inst.save(out)
        print(out, os.path.getsize(out))
