/*!
 * QuranSearch — Arabic/English normalization, query parsing, verse matching,
 * and match highlighting for the Quran search app.
 *
 * Normalization rules were verified against the bundled Uthmani dataset
 * (see scripts/inspect_data.py and scripts/inspect_chars.py):
 *  - Arabic diacritics, tatweel, superscript alef (U+0670) and Quranic
 *    annotation marks are stripped.
 *  - Alef/hamza/yeh/teh-marbuta variants are unified (so typed text always
 *    matches the way verses are stored — the same rules apply to queries).
 *
 * Exposed as window.QuranSearch in the browser and module.exports in Node,
 * so the logic can be exercised from tests too.
 */
(function (root) {
  "use strict";

  /* Arabic codepoint ranges stripped during normalization. */
  var STRIP_RANGES = [
    [0x0610, 0x061A], // rare Arabic annotation marks
    [0x0640, 0x0640], // tatweel (kashida)
    [0x064B, 0x065F], // fatha, damma, kasra, shadda, sukun, tanween, small signs
    [0x0670, 0x0670], // superscript alef (decorative in the Uthmani script)
    [0x06D6, 0x06DC], // sajda / prostration signs
    [0x06DD, 0x06DD], // sujud marker
    [0x06DE, 0x06E8], // small high signs and combining combos
    [0x06E9, 0x06E9],
    [0x06EA, 0x06ED]  // empty-word / recitation marks
  ];

  /* Arabic letters unified to a base letter so different spellings match. */
  var LETTER_MAP = {
    0x0621: "\u0627", // hamza              -> alef
    0x0622: "\u0627", // alef + madda       -> alef
    0x0623: "\u0627", // alef + hamza above -> alef
    0x0624: "\u0648", // waw + hamza        -> waw
    0x0625: "\u0627", // alef + hamza below -> alef
    0x0626: "\u064A", // yeh + hamza        -> yeh
    0x0629: "\u0647", // teh marbuta        -> heh
    0x0649: "\u064A", // alef maksura       -> yeh
    0x0671: "\u0627"  // alef wasla         -> alef
  };

  function isStripRange(cp) {
    for (var i = 0; i < STRIP_RANGES.length; i++) {
      if (cp >= STRIP_RANGES[i][0] && cp <= STRIP_RANGES[i][1]) return true;
    }
    return false;
  }

  /**
   * Normalize a string while keeping a map from normalized position to
   * original index, so highlight ranges can be translated back to the
   * original text. Runs of whitespace are collapsed to a single space so
   * phrase matching stays robust after punctuation is removed.
   * Returns { text, map }.
   */
  function normalizeWithMap(input, script) {
    var chars = [];
    var map = [];
    for (var i = 0; i < input.length; i++) {
      var ch = input[i];
      var cp = input.codePointAt(i);
      if (cp === 0xFEFF) continue; // stray BOM
      var out = null;
      if (script === "ar") {
        if (isStripRange(cp)) continue;
        out = LETTER_MAP[cp] !== undefined ? LETTER_MAP[cp] : ch;
      } else {
        var lower = ch.toLowerCase();
        if ((lower >= "a" && lower <= "z") || (lower >= "0" && lower <= "9") || lower === " ") {
          out = lower;
        }
        // punctuation, apostrophes, brackets etc. are dropped
      }
      if (out === null) continue;
      if (out === " " && chars.length && chars[chars.length - 1] === " ") continue;
      chars.push(out);
      map.push(i);
    }
    return { text: chars.join(""), map: map };
  }

  function normalizeArabic(text) {
    return normalizeWithMap(text, "ar").text;
  }

  function normalizeEnglish(text) {
    return normalizeWithMap(text, "en").text;
  }

  function isArabicToken(token) {
    return /[\u0600-\u06FF]/.test(token);
  }

  /** Split the raw query into normalized search terms (Arabic or English). */
  function tokenizeQuery(rawQuery) {
    var parts = String(rawQuery || "").trim().split(/\s+/);
    var tokens = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      var norm = isArabicToken(part) ? normalizeArabic(part) : normalizeEnglish(part);
      if (norm.length) tokens.push(norm);
    }
    return tokens;
  }

  /** Build the flat, search-ready verse list from the bundled dataset. */
  function buildIndex(data) {
    var verses = [];
    var surahs = data.surahs;
    for (var s = 0; s < surahs.length; s++) {
      var surah = surahs[s];
      for (var v = 0; v < surah.verses.length; v++) {
        var verse = surah.verses[v];
        var ar = normalizeWithMap(verse.arabic, "ar");
        var en = normalizeWithMap(verse.english, "en");
        verses.push({
          surah: surah.number,
          surahName: surah.name,
          surahEnglishName: surah.englishName,
          surahEnglishTranslation: surah.englishNameTranslation,
          revelationType: surah.revelationType,
          ayah: verse.number,
          arabic: verse.arabic,
          english: verse.english,
          arabicNorm: ar.text,
          arabicMap: ar.map,
          englishNorm: en.text,
          englishMap: en.map
        });
      }
    }
    return verses;
  }

  /**
   * Search semantics:
   *  - Single-word queries match anywhere (substring) in the normalized
   *    Arabic text or the normalized English translation.
   *  - Multi-word queries must occur TOGETHER, IN ORDER, as a contiguous
   *    phrase — the same words scattered in different places of a verse
   *    do NOT match (e.g. typing "قل هو الله أحد" must not return a verse
   *    that merely happens to contain those words separately).
   */
  function searchVerses(verses, rawQuery) {
    var tokens = tokenizeQuery(rawQuery);
    if (!tokens.length) return [];
    var phrase = tokens.join(" ");
    var results = [];
    for (var i = 0; i < verses.length; i++) {
      var v = verses[i];
      if (v.arabicNorm.indexOf(phrase) !== -1 ||
          v.englishNorm.indexOf(phrase) !== -1) {
        results.push(v);
      }
    }
    return results;
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findRanges(normText, token) {
    var ranges = [];
    if (!token) return ranges;
    var idx = normText.indexOf(token);
    while (idx !== -1) {
      ranges.push([idx, idx + token.length]);
      idx = normText.indexOf(token, idx + 1);
    }
    return ranges;
  }

  /**
   * Return HTML for `original` with every occurrence of the query tokens
   * wrapped in <mark>. `norm`/`map` come from normalizeWithMap(original).
   */
  function highlight(original, norm, map, tokens) {
    var ranges = [];
    for (var i = 0; i < tokens.length; i++) {
      var found = findRanges(norm, tokens[i]);
      for (var j = 0; j < found.length; j++) ranges.push(found[j]);
    }
    if (!ranges.length) return escapeHtml(original);

    // Translate normalized-space ranges back to original indices.
    var origRanges = [];
    for (var k = 0; k < ranges.length; k++) {
      var s = map[ranges[k][0]];
      var e = map[ranges[k][1] - 1] + 1;
      origRanges.push([s, e]);
    }
    origRanges.sort(function (a, b) { return a[0] - b[0]; });

    // Merge overlapping/adjacent ranges.
    var merged = [];
    for (var m = 0; m < origRanges.length; m++) {
      var last = merged[merged.length - 1];
      if (last && origRanges[m][0] <= last[1]) {
        if (origRanges[m][1] > last[1]) last[1] = origRanges[m][1];
      } else {
        merged.push(origRanges[m]);
      }
    }

    var html = "";
    var cursor = 0;
    for (var n = 0; n < merged.length; n++) {
      html += escapeHtml(original.slice(cursor, merged[n][0]));
      html += "<mark>" + escapeHtml(original.slice(merged[n][0], merged[n][1])) + "</mark>";
      cursor = merged[n][1];
    }
    html += escapeHtml(original.slice(cursor));
    return html;
  }

  var api = {
    normalizeArabic: normalizeArabic,
    normalizeEnglish: normalizeEnglish,
    normalizeWithMap: normalizeWithMap,
    tokenizeQuery: tokenizeQuery,
    buildIndex: buildIndex,
    searchVerses: searchVerses,
    highlight: highlight,
    escapeHtml: escapeHtml
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.QuranSearch = api;
  }
})(typeof window !== "undefined" ? window : this);