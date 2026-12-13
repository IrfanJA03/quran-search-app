# نور — Quran Search

A single-page, fully offline web app for searching the Holy Quran in Arabic or English.

## Run it

Just open `index.html` in any modern browser (double-click it, or drag it into the browser window).
No server and no internet connection are needed — the entire Quran dataset is bundled locally
as `js/quran-data.js` (a JSON global embedded in a script tag, so it also works over `file://`,
where browsers block `fetch()`).

## Features

- Instant search across all **114 surahs / 6,236 verses**
- **Voice search**: the microphone button uses the browser's native Web Speech
  API (`ar-SA`) with a pulsing "listening" animation; spoken Arabic is
  normalized (Tashkeel/Harakat stripped, Alef variants flattened) before it
  reaches the search pipeline
- **Arabic queries**: diacritic-insensitive; alef/hamza/teh-marbuta variants unified
  (e.g. `ٱللَّٰه` matches a query for `الله`; `آخرة` matches the Uthmani `ٱلْءَاخِرَةِ`)
- **English queries**: case- and punctuation-insensitive (`don't` matches `dont`)
- **Phrase search**: multi-word queries must occur together, in order — the same
  words scattered in different places of a verse do not match. Single words match
  anywhere in the Arabic text or the English translation
- Matched terms are **highlighted** in both the Arabic and English result cards
- Dark "night" palette with cream text and gold accents, card layout, example chips,
  progressive rendering with a *Show more* button, keyboard shortcuts (`/` to focus, `Esc` to clear)

## Project layout

| File | Purpose |
|---|---|
| `index.html` | the app page |
| `css/style.css` | theme (dark + cream/gold) |
| `js/quran-data.js` | bundled dataset (embedded JSON global) |
| `js/search.js` | normalization + search + highlighting logic (pure, testable) |
| `js/app.js` | UI wiring |
| `data/quran.json` | the bundled open-source JSON dataset |
| `data/raw/*.json` | the two source editions downloaded from api.alquran.cloud |
| `scripts/build_data.py` | merges the raw editions into `data/quran.json` + `js/quran-data.js` |
| `scripts/inspect_data.py`, `scripts/inspect_chars.py` | data inspection helpers |
| `test/selftest.html` | in-browser self-test of the search logic |

## Data sources & licensing

- **Arabic text**: Uthmani script (King Fahd Complex / Tanzil), edition `quran-uthmani`
- **English translation**: Sahih International, edition `en.sahih`
- Retrieved from the open API `https://api.alquran.cloud` and bundled for offline use.
- The Quran text is in the public domain; keep the attribution in the page footer if you redistribute.

## Rebuilding the dataset

With the raw editions present in `data/raw/`:

```
python scripts/build_data.py
```

## Self-test

Two test pages exercise the real browser code:

- `test/selftest.html` — 31 assertions on dataset integrity, Arabic/English
  normalization, search behaviour, tokenization and highlighting.
- `test/app_smoke.html` — drives the actual UI (`app.js`) with a typed query
  and reports the rendered cards/highlights.

Open them in a browser, or run headless:

```
msedge --headless --disable-gpu --dump-dom file:///D:/Quran/test/selftest.html
msedge --headless --disable-gpu --dump-dom file:///D:/Quran/test/app_smoke.html
```