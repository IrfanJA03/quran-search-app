"""Merge the two open Quran editions from api.alquran.cloud into one bundled dataset.

Inputs (downloaded from the public API):
  data/raw/arabic-uthmani.json  - Quran in Uthmani script (King Fahd Complex)
  data/raw/english-sahih.json   - Sahih International English translation

Outputs:
  data/quran.json    - the bundled open-source JSON dataset
  js/quran-data.js   - the same data embedded as a JS global so the app
                       works when index.html is opened via file://
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW_AR = ROOT / "data" / "raw" / "arabic-uthmani.json"
RAW_EN = ROOT / "data" / "raw" / "english-sahih.json"
OUT_JSON = ROOT / "data" / "quran.json"
OUT_JS = ROOT / "js" / "quran-data.js"


def load_surahs(path):
    with open(path, encoding="utf-8") as f:
        obj = json.load(f)
    if obj.get("code") != 200 or obj.get("status") != "OK":
        raise SystemExit(
            "Unexpected API response in %s: code=%s status=%s"
            % (path, obj.get("code"), obj.get("status"))
        )
    return obj["data"]["surahs"]


def clean(text):
    # Remove stray BOM characters and trim surrounding whitespace.
    return text.replace("\ufeff", "").strip()


ar_surahs = load_surahs(RAW_AR)
en_surahs = load_surahs(RAW_EN)

if len(ar_surahs) != len(en_surahs):
    raise SystemExit("Surah count mismatch between editions")

surahs = []
total_verses = 0

for ar_s, en_s in zip(ar_surahs, en_surahs):
    if ar_s["number"] != en_s["number"]:
        raise SystemExit("Surah numbering mismatch between editions")
    ar_ayahs, en_ayahs = ar_s["ayahs"], en_s["ayahs"]
    if len(ar_ayahs) != len(en_ayahs):
        raise SystemExit("Verse count mismatch in surah %d" % ar_s["number"])

    verses = []
    for a, e in zip(ar_ayahs, en_ayahs):
        if a["numberInSurah"] != e["numberInSurah"]:
            raise SystemExit("Ayah numbering mismatch in surah %d" % ar_s["number"])
        verses.append(
            {
                "number": a["numberInSurah"],
                "arabic": clean(a["text"]),
                "english": clean(e["text"]),
            }
        )
        total_verses += 1

    surahs.append(
        {
            "number": ar_s["number"],
            "name": clean(ar_s["name"]),
            "englishName": ar_s.get("englishName", ""),
            "englishNameTranslation": ar_s.get("englishNameTranslation", ""),
            "revelationType": ar_s.get("revelationType", ""),
            "verseCount": len(verses),
            "verses": verses,
        }
    )

dataset = {
    "meta": {
        "source": "api.alquran.cloud (open Quran API)",
        "arabicEdition": "quran-uthmani (Uthmani script, King Fahd Complex)",
        "englishEdition": "en.sahih (Sahih International translation)",
        "surahCount": len(surahs),
        "verseCount": total_verses,
    },
    "surahs": surahs,
}

OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
OUT_JS.parent.mkdir(parents=True, exist_ok=True)

with open(OUT_JSON, "w", encoding="utf-8") as f:
    json.dump(dataset, f, ensure_ascii=False, separators=(",", ":"))

payload = json.dumps(dataset, ensure_ascii=False, separators=(",", ":"))
js = (
    "/* Bundled Quran dataset: Arabic (Uthmani script) + English (Sahih International).\n"
    " * Source: api.alquran.cloud - open data, also stored as data/quran.json.\n"
    " * Embedded as a JS global so the app works when opened via file:// (no fetch/CORS).\n"
    " * Note: 'var' is used on purpose - top-level 'const' does not become a\n"
    " * window property, which the app relies on (window.QURAN_DATA).\n"
    " */\n"
    "var QURAN_DATA = " + payload + ";\n"
    'if (typeof module !== "undefined" && module.exports) { module.exports = QURAN_DATA; }\n'
)
with open(OUT_JS, "w", encoding="utf-8") as f:
    f.write(js)

print("Built dataset: %d surahs, %d verses" % (len(surahs), total_verses))
print("Wrote %s (%d bytes)" % (OUT_JSON, OUT_JSON.stat().st_size))
print("Wrote %s (%d bytes)" % (OUT_JS, OUT_JS.stat().st_size))