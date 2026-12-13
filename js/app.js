/*!
 * Quran search app — UI wiring.
 * Reads the bundled dataset (window.QURAN_DATA) and the search logic
 * (window.QuranSearch), renders results as cards, and paginates long
 * result lists.
 */
(function () {
  "use strict";

  var PAGE_SIZE = 150;

  var inputEl = document.getElementById("search-input");
  var clearEl = document.getElementById("clear-btn");
  var statusEl = document.getElementById("status");
  var hintEl = document.getElementById("hint");
  var statsEl = document.getElementById("stats");
  var resultsEl = document.getElementById("results");
  var moreEl = document.getElementById("load-more");
  var micBtn = document.getElementById("mic-btn");

  if (!window.QURAN_DATA || !window.QuranSearch) {
    statusEl.textContent = "Could not load js/quran-data.js or js/search.js.";
    return;
  }

  var verses = window.QuranSearch.buildIndex(window.QURAN_DATA);
  var state = { results: [], shown: 0, tokens: [] };

  // ---------- Arabic text normalization ----------
  // Strips Tashkeel/Harakat (vowel marks) and flattens Alef variants so
  // recitation-style output matches the stored text fluidly, regardless of
  // accents or elongated vowels. Applied to voice output and search queries.
  var TASHKEEL_RANGES = [
    [0x064B, 0x065F], // fatha, damma, kasra, shadda, sukun, tanween, small marks
    [0x0670, 0x0670]  // superscript alef
  ];
  var ALIF_VARIANTS = [0x0622, 0x0623, 0x0625, 0x0671]; // madda, hamza-above, hamza-below, wasla

  function normalizeArabicText(text) {
    var out = "";
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      var cp = text.codePointAt(i);
      if (cp === 0xFEFF) continue; // stray BOM
      var stripped = false;
      for (var r = 0; r < TASHKEEL_RANGES.length; r++) {
        if (cp >= TASHKEEL_RANGES[r][0] && cp <= TASHKEEL_RANGES[r][1]) {
          stripped = true;
          break;
        }
      }
      if (stripped) continue;
      if (ALIF_VARIANTS.indexOf(cp) !== -1) {
        out += "\u0627"; // plain alef
      } else {
        out += ch;
      }
    }
    return out;
  }

  statsEl.textContent =
    window.QURAN_DATA.meta.surahCount + " surahs  ·  " +
    window.QURAN_DATA.meta.verseCount + " verses  ·  searchable in Arabic & English";

  function renderCard(v, tokens) {
    var article = document.createElement("article");
    article.className = "verse-card";

    var head = document.createElement("div");
    head.className = "verse-head";

    var badge = document.createElement("span");
    badge.className = "ayah-badge";
    badge.textContent = v.surah + ":" + v.ayah;

    var names = document.createElement("span");
    names.className = "surah-names";

    var arSpan = document.createElement("span");
    arSpan.className = "surah-ar";
    arSpan.lang = "ar";
    arSpan.dir = "rtl";
    arSpan.textContent = v.surahName;

    var enSpan = document.createElement("span");
    enSpan.className = "surah-en";
    enSpan.textContent = v.surahEnglishName + " — " + v.surahEnglishTranslation;

    names.appendChild(arSpan);
    names.appendChild(document.createTextNode("  ·  "));
    names.appendChild(enSpan);

    head.appendChild(badge);
    head.appendChild(names);

    var ar = document.createElement("p");
    ar.className = "arabic";
    ar.lang = "ar";
    ar.dir = "rtl";
    ar.innerHTML = window.QuranSearch.highlight(v.arabic, v.arabicNorm, v.arabicMap, tokens);

    var en = document.createElement("p");
    en.className = "english";
    en.lang = "en";
    en.innerHTML = window.QuranSearch.highlight(v.english, v.englishNorm, v.englishMap, tokens);

    article.appendChild(head);
    article.appendChild(ar);
    article.appendChild(en);
    return article;
  }

  function renderResults() {
    var frag = document.createDocumentFragment();
    var end = Math.min(state.shown, state.results.length);
    for (var i = 0; i < end; i++) {
      frag.appendChild(renderCard(state.results[i], state.tokens));
    }
    resultsEl.innerHTML = "";
    resultsEl.appendChild(frag);

    var remaining = state.results.length - end;
    if (remaining > 0) {
      moreEl.hidden = false;
      moreEl.textContent = "Show more verses (" + remaining + " remaining)";
    } else {
      moreEl.hidden = true;
    }
  }

  function runSearch() {
    var query = inputEl.value.trim();
    clearEl.hidden = !query;

    if (!query) {
      state.results = [];
      state.tokens = [];
      state.shown = 0;
      resultsEl.innerHTML = "";
      moreEl.hidden = true;
      statusEl.innerHTML = "";
      hintEl.hidden = false;
      return;
    }

    hintEl.hidden = true;
    // Normalize Arabic (Tashkeel + Alef variants) so typed and voice queries
    // match the stored text fluidly.
    var normalizedQuery = normalizeArabicText(query);
    state.tokens = window.QuranSearch.tokenizeQuery(normalizedQuery);
    state.results = window.QuranSearch.searchVerses(verses, normalizedQuery);
    state.shown = Math.min(PAGE_SIZE, state.results.length);

    // Wrap the query in <bdi dir="auto"> so an Arabic phrase keeps its own
    // text direction inside this left-to-right status sentence.
    var quoted = "<bdi dir=\"auto\">" + window.QuranSearch.escapeHtml(query) + "</bdi>";
    if (state.results.length === 0) {
      statusEl.innerHTML = "No verses found for " + quoted + ". Try fewer or different words."; 
    } else {
      var plural = state.results.length === 1 ? "verse" : "verses";
      statusEl.innerHTML =
        state.results.length + " " + plural + " found for " + quoted;
    }
    renderResults();
  }

  var debounceTimer = null;
  inputEl.addEventListener("input", function () {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runSearch, 120);
  });

  inputEl.addEventListener("keydown", function (e) {
    if (e.key === "Escape") {
      inputEl.value = "";
      runSearch();
    }
  });

  clearEl.addEventListener("click", function () {
    inputEl.value = "";
    runSearch();
    inputEl.focus();
  });

  moreEl.addEventListener("click", function () {
    state.shown = Math.min(state.shown + PAGE_SIZE, state.results.length);
    renderResults();
  });

  var chips = document.querySelectorAll(".chip");
  for (var i = 0; i < chips.length; i++) {
    chips[i].addEventListener("click", function () {
      inputEl.value = this.getAttribute("data-query");
      runSearch();
      inputEl.focus();
    });
  }

  // Press "/" anywhere to jump to the search box.
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement !== inputEl) {
      e.preventDefault();
      inputEl.focus();
    }
  });

  // ---------- Voice search (Web Speech API, Arabic ar-SA) ----------
  var SpeechRecognitionCtor = window.SpeechRecognition || window.webkitSpeechRecognition;
  var listening = false;

  function setListening(on) {
    listening = on;
    micBtn.classList.toggle("listening", on);
    micBtn.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) statusEl.textContent = "Listening... speak in Arabic";
  }

  if (SpeechRecognitionCtor) {
    micBtn.hidden = false;

    var recognition = new SpeechRecognitionCtor();
    recognition.lang = "ar-SA";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = function (event) {
      var transcript = "";
      for (var i = 0; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      // Normalize before it reaches the search box / search pipeline.
      inputEl.value = normalizeArabicText(transcript).trim();
      runSearch();
    };

    recognition.onerror = function (event) {
      var msg;
      if (event.error === "not-allowed") {
        msg = "Microphone access denied - allow mic permission and try again.";
      } else if (event.error === "no-speech") {
        msg = "No speech detected. Try again.";
      } else if (event.error === "audio-capture") {
        msg = "No microphone was found.";
      } else if (event.error === "network") {
        msg = "Speech service unavailable - check your connection.";
      } else {
        msg = "Voice error: " + event.error;
      }
      statusEl.textContent = msg;
    };

    recognition.onend = function () {
      setListening(false);
    };

    micBtn.addEventListener("click", function () {
      if (listening) {
        recognition.stop();
        return;
      }
      try {
        recognition.start();
        setListening(true);
      } catch (err) {
        statusEl.textContent = "Voice recognition is already running.";
      }
    });
  } else {
    micBtn.hidden = false;
    micBtn.disabled = true;
    micBtn.title = "Voice search is not supported in this browser";
  }

  runSearch();
})();