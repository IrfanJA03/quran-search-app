"""Verify the bundled dataset files after a build."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

js = (ROOT / "js" / "quran-data.js").read_text(encoding="utf-8")
marker = "var QURAN_DATA = "
start = js.index(marker) + len(marker)
# raw_decode parses the JSON value starting at `start` and stops exactly
# where the JSON ends (translations contain semicolons, so index(";") is unsafe).
data, _end = json.JSONDecoder().raw_decode(js, start)

dj = json.loads((ROOT / "data" / "quran.json").read_text(encoding="utf-8"))

print("embedded surahs:", len(data["surahs"]))
print("embedded verses:", data["meta"]["verseCount"])
print("embedded == quran.json:", data == dj)

v = data["surahs"][0]["verses"][0]
print("1:1 arabic length:", len(v["arabic"]))
print("1:1 english:", v["english"][:60].encode("ascii", "replace").decode("ascii"))

last_s = data["surahs"][-1]
last_v = last_s["verses"][-1]
print("last surah:", last_s["number"], "last ayah:", last_v["number"],
      "nonempty:", len(last_v["arabic"]) > 0 and len(last_v["english"]) > 0)