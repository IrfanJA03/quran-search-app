"""Inspect the raw Quran edition files downloaded from api.alquran.cloud.

Writes an ASCII-safe report to scripts/_inspect_out.txt so it can be read
regardless of console encoding.
"""
import json
import collections
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
lines = []


def load(path):
    with open(path, encoding="utf-8") as f:
        obj = json.load(f)
    return obj


ar = load(ROOT / "data" / "raw" / "arabic-uthmani.json")
en = load(ROOT / "data" / "raw" / "english-sahih.json")

lines.append("AR api: code=%s status=%s" % (ar.get("code"), ar.get("status")))
lines.append("EN api: code=%s status=%s" % (en.get("code"), en.get("status")))

ar_surahs = ar["data"]["surahs"]
en_surahs = en["data"]["surahs"]
lines.append("surah count: ar=%d en=%d" % (len(ar_surahs), len(en_surahs)))
total_ar = sum(len(s["ayahs"]) for s in ar_surahs)
total_en = sum(len(s["ayahs"]) for s in en_surahs)
lines.append("verse count: ar=%d en=%d" % (total_ar, total_en))
lines.append("surah keys: %s" % sorted(ar_surahs[0].keys()))
lines.append("ayah keys: %s" % sorted(ar_surahs[0]["ayahs"][0].keys()))
lines.append("surah1 name (escaped): %s" % json.dumps(ar_surahs[0]["name"]))
lines.append("surah1 englishName: %s" % ar_surahs[0].get("englishName"))
lines.append("surah1 englishNameTranslation: %s" % ar_surahs[0].get("englishNameTranslation"))
lines.append("surah1 revelationType: %s" % ar_surahs[0].get("revelationType"))

# Check alignment between editions
mismatch = 0
for a, e in zip(ar_surahs, en_surahs):
    if a["number"] != e["number"] or len(a["ayahs"]) != len(e["ayahs"]):
        mismatch += 1
lines.append("surah/ayah alignment mismatches: %d" % mismatch)

# BOM check: does any text start with U+FEFF?
bom_count = sum(1 for s in ar_surahs for a in s["ayahs"] if a["text"].startswith("\ufeff"))
lines.append("ayah texts starting with U+FEFF: %d" % bom_count)

# Codepoints present in the Arabic text (U+0600-U+06FF) with counts
cps = collections.Counter()
for s in ar_surahs:
    for a in s["ayahs"]:
        for ch in a["text"]:
            c = ord(ch)
            if 0x0600 <= c <= 0x06FF:
                cps[c] += 1
lines.append("Arabic codepoints in data (hex x count):")
lines.append("  " + "  ".join("%04X x%d" % (c, cps[c]) for c in sorted(cps)))

# Names of the codepoints we care about for normalization
lines.append("Unicode names of candidate normalization codepoints:")
for c in [0x0621, 0x0622, 0x0623, 0x0624, 0x0625, 0x0626, 0x0627, 0x0629,
          0x0640, 0x0649, 0x064B, 0x064E, 0x064F, 0x0650, 0x0651, 0x0652,
          0x0653, 0x0654, 0x0655, 0x0670, 0x0671]:
    try:
        lines.append("  U+%04X %s" % (c, unicodedata.name(chr(c))))
    except ValueError:
        lines.append("  U+%04X UNASSIGNED" % c)

# Non-alphanumeric characters used in the English translations
punct = collections.Counter()
for s in en_surahs:
    for a in s["ayahs"]:
        for ch in a["text"]:
            if not ch.isalpha() and not ch.isdigit() and ch != " ":
                punct[ch] += 1
lines.append("English non-alnum chars (char x count):")
lines.append("  " + "  ".join("%s x%d" % (json.dumps(ch), punct[ch]) for ch in sorted(punct)))

out = ROOT / "scripts" / "_inspect_out.txt"
with open(out, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print("wrote %s" % out)