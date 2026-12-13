"""Show escaped sample words containing specific Arabic codepoints,
so normalization rules can be finalized. Output is ASCII-safe."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
with open(ROOT / "data" / "raw" / "arabic-uthmani.json", encoding="utf-8") as f:
    ar = json.load(f)

targets = [0x0621, 0x0624, 0x0626, 0x0649, 0x0670, 0x0671, 0x0653, 0x0654]
samples = {t: [] for t in targets}

for s in ar["data"]["surahs"]:
    for a in s["ayahs"]:
        for w in a["text"].replace("\ufeff", "").split():
            for t in targets:
                if chr(t) in w and len(samples[t]) < 4:
                    samples[t].append("S%d:A%d %s" % (s["number"], a["numberInSurah"], json.dumps(w)))

lines = []
for t in targets:
    lines.append("U+%04X:" % t)
    for s in samples[t]:
        lines.append("  " + s)
    if not samples[t]:
        lines.append("  (none)")

out = ROOT / "scripts" / "_chars_out.txt"
with open(out, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")
print("wrote %s" % out)