/* Cluequire Interactive Crossword App */
(function () {
  "use strict";

  var STORAGE_KEY = "cluequire:v1";

  // Mobile nav toggle (works on all 12 pages including About/Privacy)
  var navBtn = document.getElementById("nav-toggle");
  var siteNav = document.getElementById("site-nav");
  if (navBtn && siteNav) {
    navBtn.addEventListener("click", function () {
      var open = siteNav.classList.toggle("is-open");
      navBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // Register offline service worker
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () {});
    });
  }

  var appEl = document.getElementById("cluequire-app");
  if (!appEl || !window.CluequireEngine || !window.CluequirePDF) return;

  var Engine = window.CluequireEngine;
  var PDF = window.CluequirePDF;

  function detectDefaultPaper() {
    try {
      var lang = (navigator.language || "en-US").toUpperCase();
      if (lang.indexOf("-GB") !== -1 || lang.indexOf("-AU") !== -1 || lang.indexOf("-NZ") !== -1 || lang.indexOf("-IE") !== -1) {
        return "a4";
      }
    } catch (e) {}
    return "letter";
  }

  function readStorage() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeStorage(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  // Read page preset from data attributes
  var presetSampleId = appEl.getAttribute("data-sample") || "garden";
  var samplePack = Engine.SAMPLES[presetSampleId] || Engine.SAMPLES.garden;
  var presetWordBank = appEl.getAttribute("data-word-bank") === "true";
  var presetNameDate = appEl.getAttribute("data-name-date") === "true";
  var presetSquareSize = appEl.getAttribute("data-square-size") || "standard";
  var presetView = appEl.getAttribute("data-view") || "puzzle";
  var presetAllowRestore = appEl.getAttribute("data-restore") === "true";

  var state = {
    title: samplePack.title,
    words: samplePack.words.map(function (w) { return { answer: w.answer, clue: w.clue }; }),
    paperSize: detectDefaultPaper(),
    wordBank: presetWordBank,
    nameDate: presetNameDate,
    answerKeyPage: true,
    squareSize: presetSquareSize,
    view: presetView,
    seed: 0,
    isSample: true,
    fromShare: false
  };

  var lastRemoved = null;
  var currentLayout = null;
  var previousGridSignature = "";

  // DOM refs
  var bannerEl = document.getElementById("status-banner");
  var bannerTextEl = document.getElementById("status-banner-text");
  var bannerActionEl = document.getElementById("status-banner-action");
  var titleInput = document.getElementById("puzzle-title");
  var downloadPdfBtn = document.getElementById("download-pdf-btn");
  var downloadKeyBtn = document.getElementById("download-key-btn");
  var shuffleBtn = document.getElementById("shuffle-btn");
  var printBtn = document.getElementById("print-btn");
  var saveBtn = document.getElementById("save-puzzle-btn");
  var copyLinkBtn = document.getElementById("copy-link-btn");
  var resetBtn = document.getElementById("reset-sample-btn");
  var wordListEl = document.getElementById("word-list");
  var wordCountEl = document.getElementById("word-count");
  var addRowBtn = document.getElementById("add-row-btn");
  var toggleBulkBtn = document.getElementById("toggle-bulk-btn");
  var bulkBox = document.getElementById("bulk-box");
  var bulkTextarea = document.getElementById("bulk-textarea");
  var applyBulkBtn = document.getElementById("apply-bulk-btn");
  var sheetTitleEl = document.getElementById("sheet-title");
  var sampleTagEl = document.getElementById("sample-tag");
  var sheetNameDateEl = document.getElementById("sheet-namedate");
  var gridWrapEl = document.getElementById("grid-wrap");
  var sheetAcrossEl = document.getElementById("sheet-across");
  var sheetDownEl = document.getElementById("sheet-down");
  var mobileAcrossEl = document.getElementById("mobile-across");
  var mobileDownEl = document.getElementById("mobile-down");
  var sheetWordBankEl = document.getElementById("sheet-wordbank");
  var placementMetaEl = document.getElementById("placement-meta");
  var notPlacedBox = document.getElementById("not-placed-box");
  var notPlacedList = document.getElementById("not-placed-list");
  var savedListEl = document.getElementById("saved-list");
  var savedEmptyEl = document.getElementById("saved-empty");

  function showBanner(msg, kind, actionLabel, actionFn) {
    if (!bannerEl || !bannerTextEl) return;
    bannerTextEl.textContent = msg;
    bannerEl.className = "status-banner" + (kind ? " is-" + kind : "");
    bannerEl.hidden = false;
    if (bannerActionEl) {
      if (actionLabel && typeof actionFn === "function") {
        bannerActionEl.textContent = actionLabel;
        bannerActionEl.hidden = false;
        bannerActionEl.onclick = actionFn;
      } else {
        bannerActionEl.hidden = true;
        bannerActionEl.onclick = null;
      }
    }
  }

  function hideBanner() {
    if (bannerEl) bannerEl.hidden = true;
  }

  function persistLastPuzzle() {
    if (state.isSample || state.fromShare) return;
    var store = readStorage() || { v: 1, saved: [] };
    store.paperSize = state.paperSize;
    store.lastPuzzle = {
      title: state.title,
      words: state.words,
      paperSize: state.paperSize,
      wordBank: state.wordBank,
      nameDate: state.nameDate,
      answerKeyPage: state.answerKeyPage,
      squareSize: state.squareSize,
      seed: state.seed
    };
    writeStorage(store);
  }

  function persistPreferredPaper() {
    var store = readStorage() || { v: 1, saved: [] };
    store.paperSize = state.paperSize;
    writeStorage(store);
  }

  function markEdited() {
    if (state.isSample) {
      state.isSample = false;
      state.fromShare = false;
    }
    updateCtaLabel();
    persistLastPuzzle();
  }

  function updateCtaLabel() {
    if (!downloadPdfBtn) return;
    downloadPdfBtn.textContent = state.isSample ? "Download sample PDF" : "Download PDF";
    if (sampleTagEl) sampleTagEl.hidden = !state.isSample;
  }

  function syncControlStates() {
    if (titleInput && titleInput.value !== state.title) titleInput.value = state.title;

    var paperBtns = document.querySelectorAll("[data-paper]");
    for (var i = 0; i < paperBtns.length; i++) {
      paperBtns[i].setAttribute("aria-pressed", paperBtns[i].getAttribute("data-paper") === state.paperSize ? "true" : "false");
    }

    var sizeBtns = document.querySelectorAll("[data-size]");
    for (var j = 0; j < sizeBtns.length; j++) {
      sizeBtns[j].setAttribute("aria-pressed", sizeBtns[j].getAttribute("data-size") === state.squareSize ? "true" : "false");
    }

    var viewBtns = document.querySelectorAll("[data-view-mode]");
    for (var v = 0; v < viewBtns.length; v++) {
      viewBtns[v].setAttribute("aria-pressed", viewBtns[v].getAttribute("data-view-mode") === state.view ? "true" : "false");
    }

    var wbBtn = document.getElementById("opt-wordbank");
    if (wbBtn) wbBtn.setAttribute("aria-pressed", state.wordBank ? "true" : "false");
    var ndBtn = document.getElementById("opt-namedate");
    if (ndBtn) ndBtn.setAttribute("aria-pressed", state.nameDate ? "true" : "false");
    var akBtn = document.getElementById("opt-answerkey");
    if (akBtn) akBtn.setAttribute("aria-pressed", state.answerKeyPage ? "true" : "false");

    updateCtaLabel();
  }

  function renderWordRows() {
    if (!wordListEl) return;
    wordListEl.innerHTML = "";
    for (var i = 0; i < state.words.length; i++) {
      (function (idx) {
        var row = document.createElement("div");
        row.className = "word-row";

        var ans = document.createElement("input");
        ans.type = "text";
        ans.className = "answer-input";
        ans.value = state.words[idx].answer;
        ans.placeholder = "Answer";
        ans.setAttribute("aria-label", "Answer " + (idx + 1));
        ans.addEventListener("input", function () {
          state.words[idx].answer = ans.value;
          markEdited();
          relayoutAndRender(true);
        });

        var clue = document.createElement("input");
        clue.type = "text";
        clue.className = "clue-input";
        clue.value = state.words[idx].clue;
        clue.placeholder = "Clue (optional)";
        clue.setAttribute("aria-label", "Clue " + (idx + 1));
        clue.addEventListener("input", function () {
          state.words[idx].clue = clue.value;
          markEdited();
          relayoutAndRender(false);
        });

        var del = document.createElement("button");
        del.type = "button";
        del.className = "remove-btn";
        del.setAttribute("aria-label", "Remove row " + (idx + 1));
        del.textContent = "×";
        del.addEventListener("click", function () {
          var removed = state.words.splice(idx, 1)[0];
          lastRemoved = { item: removed, index: idx };
          markEdited();
          renderWordRows();
          relayoutAndRender(true);
          showBanner("Removed “" + (removed.answer || "row") + "”.", "", "Undo", function () {
            if (!lastRemoved) return;
            state.words.splice(lastRemoved.index, 0, lastRemoved.item);
            lastRemoved = null;
            markEdited();
            renderWordRows();
            relayoutAndRender(true);
            hideBanner();
          });
        });

        row.appendChild(ans);
        row.appendChild(clue);
        row.appendChild(del);
        wordListEl.appendChild(row);
      })(i);
    }
    if (wordCountEl) {
      var active = state.words.filter(function (w) { return w.answer.trim().length > 0; }).length;
      wordCountEl.textContent = active + (active === 1 ? " word" : " words");
    }
  }

  function buildGridSvg(layout, showLetters, animate) {
    var rows = Math.max(1, layout.rows);
    var cols = Math.max(1, layout.cols);
    var cell = state.squareSize === "large" ? 44 : (state.squareSize === "kids" ? 42 : 36);
    var pad = 2;
    var w = cols * cell + pad * 2;
    var h = rows * cell + pad * 2;

    var ns = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "cw-svg" + (animate ? " cw-cell-fade" : ""));
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", (state.title || "Crossword") + " grid, " + rows + " by " + cols + " squares, " + (showLetters ? "answer key view" : "puzzle view"));

    // Outer background
    var bg = document.createElementNS(ns, "rect");
    bg.setAttribute("x", pad);
    bg.setAttribute("y", pad);
    bg.setAttribute("width", cols * cell);
    bg.setAttribute("height", rows * cell);
    bg.setAttribute("fill", "#1B2430");
    svg.appendChild(bg);

    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var ch = layout.grid[r] ? layout.grid[r][c] : null;
        if (ch === null) continue;
        var x = pad + c * cell;
        var y = pad + r * cell;

        var rect = document.createElementNS(ns, "rect");
        rect.setAttribute("x", x);
        rect.setAttribute("y", y);
        rect.setAttribute("width", cell);
        rect.setAttribute("height", cell);
        rect.setAttribute("fill", "#FCFCFA");
        rect.setAttribute("stroke", "#7A8794");
        rect.setAttribute("stroke-width", "1.2");
        svg.appendChild(rect);

        var num = layout.numbers[r][c];
        if (num > 0) {
          var tNum = document.createElementNS(ns, "text");
          tNum.setAttribute("class", "cw-num");
          tNum.setAttribute("data-cx", String(x));
          tNum.setAttribute("data-cy", String(y));
          tNum.setAttribute("data-cell", String(cell));
          tNum.setAttribute("x", x + 3);
          tNum.setAttribute("y", y + 12.5);
          tNum.setAttribute("fill", "#1B2430");
          tNum.setAttribute("font-size", "12");
          tNum.setAttribute("font-family", "Nunito Sans, sans-serif");
          tNum.setAttribute("font-weight", "700");
          tNum.textContent = String(num);
          svg.appendChild(tNum);
        }

        if (showLetters) {
          var tCh = document.createElementNS(ns, "text");
          tCh.setAttribute("x", x + cell / 2);
          tCh.setAttribute("y", y + cell * 0.72);
          tCh.setAttribute("text-anchor", "middle");
          tCh.setAttribute("fill", "#1B2430");
          tCh.setAttribute("class", "cw-letter");
          tCh.setAttribute("data-cell", String(cell));
          tCh.setAttribute("font-size", String(Math.round(cell * 0.56)));
          tCh.setAttribute("font-family", "Nunito Sans, sans-serif");
          tCh.setAttribute("font-weight", "700");
          tCh.textContent = ch;
          svg.appendChild(tCh);
        }
      }
    }

    var frame = document.createElementNS(ns, "rect");
    frame.setAttribute("x", pad);
    frame.setAttribute("y", pad);
    frame.setAttribute("width", cols * cell);
    frame.setAttribute("height", rows * cell);
    frame.setAttribute("fill", "none");
    frame.setAttribute("stroke", "#1B2430");
    frame.setAttribute("stroke-width", "2");
    svg.appendChild(frame);

    return svg;
  }

  // Keep on-screen SVG clue numbers >= 12 CSS px after the SVG is scaled by layout.
  // If a cell cannot fit a >= 12 px number cleanly, omit the preview numbers (they stay in the PDF).
  function fitClueNumbers() {
    if (!gridWrapEl) return;
    var svg = gridWrapEl.querySelector("svg.cw-svg");
    if (!svg) return;
    var nums = svg.querySelectorAll("text.cw-num");
    if (!nums.length) return;
    // Actual rendered scale from the SVG screen CTM (accounts for max-height letterboxing and rotation).
    var ctm = svg.getScreenCTM();
    if (!ctm) return;
    var scale = Math.hypot(ctm.a, ctm.b);
    var cell = parseFloat(nums[0].getAttribute("data-cell")) || 36;
    var maxDigits = 1;
    for (var i = 0; i < nums.length; i++) {
      if ((nums[i].textContent || "").length > maxDigits) maxDigits = (nums[i].textContent || "").length;
    }
    // Rendered cell size in CSS px; number must fit inside the cell with padding.
    var renderedCell = cell * scale;
    var needed = 12;
    var widthPerDigit = 0.62;
    var maxByWidth = (renderedCell - 5) / (widthPerDigit * maxDigits);
    var maxByHeight = renderedCell * 0.42;
    var fits = maxByWidth >= needed && maxByHeight >= needed && renderedCell >= 26;
    if (!fits) {
      for (var j = 0; j < nums.length; j++) nums[j].setAttribute("display", "none");
      return;
    }
    // Choose a user-unit font size that renders at >= 12.4 px (small safety margin) but stays within the cell.
    var targetPx = Math.min(Math.max(12.4, needed), maxByWidth, Math.max(needed, maxByHeight));
    var userSize = targetPx / scale;
    for (var k = 0; k < nums.length; k++) {
      var t = nums[k];
      t.removeAttribute("display");
      var cx = parseFloat(t.getAttribute("data-cx"));
      var cy = parseFloat(t.getAttribute("data-cy"));
      t.setAttribute("font-size", userSize.toFixed(2));
      t.setAttribute("x", (cx + Math.max(2, cell * 0.07)).toFixed(2));
      t.setAttribute("y", (cy + userSize * 0.95 + Math.max(1, cell * 0.04)).toFixed(2));
    }
  }

  // Answer-key letters are SVG text too: keep every visible letter >= 12 CSS px where the cell allows it.
  function fitAnswerLetters() {
    if (!gridWrapEl) return;
    var svg = gridWrapEl.querySelector("svg.cw-svg");
    if (!svg) return;
    var letters = svg.querySelectorAll("text.cw-letter");
    if (!letters.length) return;
    var ctm = svg.getScreenCTM();
    if (!ctm) return;
    var scale = Math.hypot(ctm.a, ctm.b);
    if (!scale) return;
    for (var i = 0; i < letters.length; i++) {
      var t = letters[i];
      var cell = parseFloat(t.getAttribute("data-cell")) || 36;
      var base = Math.round(cell * 0.56);
      var minUser = 12.4 / scale;
      var maxUser = cell * 0.78;
      var size = Math.max(base, Math.min(minUser, maxUser));
      if (size * scale < 12 && maxUser * scale >= 12) size = 12.05 / scale;
      t.setAttribute("font-size", size.toFixed(2));
    }
  }

  var gridResizeObserver = null;
  function observeGridResize() {
    if (!gridWrapEl || typeof ResizeObserver === "undefined") return;
    if (gridResizeObserver) gridResizeObserver.disconnect();
    gridResizeObserver = new ResizeObserver(function () { fitClueNumbers();
        fitAnswerLetters(); });
    var svg = gridWrapEl.querySelector("svg.cw-svg");
    if (svg) gridResizeObserver.observe(svg);
  }

  function renderClueList(target, entries) {
    if (!target) return;
    target.innerHTML = "";
    for (var i = 0; i < entries.length; i++) {
      var li = document.createElement("li");
      var num = document.createElement("span");
      num.className = "clue-num";
      num.textContent = entries[i].number + ".";
      li.appendChild(num);
      li.appendChild(document.createTextNode(entries[i].clue || "(blank clue)"));
      target.appendChild(li);
    }
  }

  function relayoutAndRender(allowAnimate) {
    currentLayout = Engine.generateCrossword(state.words, state.seed);
    var sig = JSON.stringify(currentLayout.grid);
    var changed = allowAnimate && previousGridSignature && sig !== previousGridSignature;
    previousGridSignature = sig;

    if (sheetTitleEl) sheetTitleEl.textContent = state.title.trim() || "Untitled crossword";
    if (sheetNameDateEl) sheetNameDateEl.hidden = !state.nameDate;

    if (gridWrapEl) {
      gridWrapEl.innerHTML = "";
      if (currentLayout.placedCount > 0) {
        gridWrapEl.appendChild(buildGridSvg(currentLayout, state.view === "answer", changed));
        fitClueNumbers();
        fitAnswerLetters();
        observeGridResize();
      } else {
        var emptyP = document.createElement("p");
        emptyP.textContent = "Add at least one word (2–21 letters) to draw the crossword grid.";
        gridWrapEl.appendChild(emptyP);
      }
    }

    renderClueList(sheetAcrossEl, currentLayout.across);
    renderClueList(sheetDownEl, currentLayout.down);
    renderClueList(mobileAcrossEl, currentLayout.across);
    renderClueList(mobileDownEl, currentLayout.down);

    if (sheetWordBankEl) {
      if (state.wordBank && currentLayout.wordBank.length > 0) {
        sheetWordBankEl.hidden = false;
        sheetWordBankEl.innerHTML = "";
        var strong = document.createElement("strong");
        strong.textContent = "Word bank: ";
        sheetWordBankEl.appendChild(strong);
        sheetWordBankEl.appendChild(document.createTextNode(currentLayout.wordBank.join("  •  ")));
      } else {
        sheetWordBankEl.hidden = true;
      }
    }

    if (placementMetaEl) {
      var msg = currentLayout.placedCount + " placed";
      if (currentLayout.rows > 0) msg += " (" + currentLayout.rows + " × " + currentLayout.cols + " grid)";
      if (currentLayout.notPlaced.length > 0) {
        msg += " — " + currentLayout.notPlaced.length + " not placed";
        placementMetaEl.className = "placement-meta has-warn";
      } else {
        placementMetaEl.className = "placement-meta";
      }
      if (currentLayout.truncatedCount > 0) {
        msg += " (first 60 answers used)";
      }
      placementMetaEl.textContent = msg;
    }

    if (notPlacedBox && notPlacedList) {
      if (currentLayout.notPlaced.length > 0) {
        notPlacedBox.hidden = false;
        notPlacedList.innerHTML = "";
        for (var i = 0; i < currentLayout.notPlaced.length; i++) {
          var np = currentLayout.notPlaced[i];
          var li = document.createElement("li");
          li.textContent = np.original + " — " + np.reason;
          notPlacedList.appendChild(li);
        }
      } else {
        notPlacedBox.hidden = true;
      }
    }
  }

  function triggerDownload(bytes, filename) {
    var blob = new Blob([bytes], { type: "application/pdf" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function slugify(str) {
    return String(str || "crossword").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "crossword";
  }

  // Saved puzzles panel
  function renderSavedPuzzles() {
    if (!savedListEl || !savedEmptyEl) return;
    var store = readStorage();
    var list = (store && Array.isArray(store.saved)) ? store.saved : [];
    savedListEl.innerHTML = "";
    if (list.length === 0) {
      savedEmptyEl.hidden = false;
      return;
    }
    savedEmptyEl.hidden = true;
    for (var i = 0; i < list.length; i++) {
      (function (idx) {
        var item = list[idx];
        var li = document.createElement("li");
        li.className = "saved-item";

        var info = document.createElement("div");
        var nameSpan = document.createElement("span");
        nameSpan.className = "saved-name";
        nameSpan.textContent = item.title || "Untitled crossword";
        var metaSpan = document.createElement("span");
        metaSpan.className = "saved-meta";
        metaSpan.textContent = (item.words ? item.words.length : 0) + " words";
        info.appendChild(nameSpan);
        info.appendChild(metaSpan);

        var actions = document.createElement("div");
        actions.className = "saved-actions";

        var openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "key-btn";
        openBtn.textContent = "Open";
        openBtn.addEventListener("click", function () {
          state.title = item.title;
          state.words = item.words.map(function (w) { return { answer: w.answer, clue: w.clue }; });
          state.paperSize = item.paperSize || state.paperSize;
          state.wordBank = !!item.wordBank;
          state.nameDate = !!item.nameDate;
          state.answerKeyPage = item.answerKeyPage !== false;
          state.squareSize = item.squareSize || "standard";
          state.seed = item.seed || 0;
          state.isSample = false;
          state.fromShare = false;
          syncControlStates();
          renderWordRows();
          relayoutAndRender(true);
          persistLastPuzzle();
          showBanner("Opened “" + item.title + "”.", "ok");
        });

        var dupBtn = document.createElement("button");
        dupBtn.type = "button";
        dupBtn.className = "key-btn";
        dupBtn.textContent = "Duplicate";
        dupBtn.addEventListener("click", function () {
          var s = readStorage() || { v: 1, saved: [] };
          s.saved = s.saved || [];
          var copy = JSON.parse(JSON.stringify(item));
          copy.id = "p_" + Date.now();
          copy.title = (item.title || "Crossword") + " (copy)";
          s.saved.unshift(copy);
          writeStorage(s);
          renderSavedPuzzles();
        });

        var delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "utility-link";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", function () {
          var s = readStorage() || { v: 1, saved: [] };
          s.saved = s.saved || [];
          var removed = s.saved.splice(idx, 1)[0];
          writeStorage(s);
          renderSavedPuzzles();
          showBanner("Deleted “" + (removed.title || "puzzle") + "”.", "", "Undo", function () {
            var s2 = readStorage() || { v: 1, saved: [] };
            s2.saved = s2.saved || [];
            s2.saved.splice(idx, 0, removed);
            writeStorage(s2);
            renderSavedPuzzles();
            hideBanner();
          });
        });

        actions.appendChild(openBtn);
        actions.appendChild(dupBtn);
        actions.appendChild(delBtn);
        li.appendChild(info);
        li.appendChild(actions);
        savedListEl.appendChild(li);
      })(i);
    }
  }

  // Event bindings
  if (titleInput) {
    titleInput.addEventListener("input", function () {
      state.title = titleInput.value;
      markEdited();
      if (sheetTitleEl) sheetTitleEl.textContent = state.title.trim() || "Untitled crossword";
    });
  }

  var paperBtns = document.querySelectorAll("[data-paper]");
  for (var p = 0; p < paperBtns.length; p++) {
    paperBtns[p].addEventListener("click", function (ev) {
      state.paperSize = ev.currentTarget.getAttribute("data-paper") === "a4" ? "a4" : "letter";
      syncControlStates();
      persistPreferredPaper();
      persistLastPuzzle();
    });
  }

  var sizeBtns = document.querySelectorAll("[data-size]");
  for (var s = 0; s < sizeBtns.length; s++) {
    sizeBtns[s].addEventListener("click", function (ev) {
      state.squareSize = ev.currentTarget.getAttribute("data-size") || "standard";
      syncControlStates();
      relayoutAndRender(false);
      persistLastPuzzle();
    });
  }

  var viewBtns = document.querySelectorAll("[data-view-mode]");
  for (var v = 0; v < viewBtns.length; v++) {
    viewBtns[v].addEventListener("click", function (ev) {
      state.view = ev.currentTarget.getAttribute("data-view-mode") === "answer" ? "answer" : "puzzle";
      syncControlStates();
      relayoutAndRender(false);
    });
  }

  var wbBtn = document.getElementById("opt-wordbank");
  if (wbBtn) {
    wbBtn.addEventListener("click", function () {
      state.wordBank = !state.wordBank;
      syncControlStates();
      relayoutAndRender(false);
      persistLastPuzzle();
    });
  }

  var ndBtn = document.getElementById("opt-namedate");
  if (ndBtn) {
    ndBtn.addEventListener("click", function () {
      state.nameDate = !state.nameDate;
      syncControlStates();
      relayoutAndRender(false);
      persistLastPuzzle();
    });
  }

  var akBtn = document.getElementById("opt-answerkey");
  if (akBtn) {
    akBtn.addEventListener("click", function () {
      state.answerKeyPage = !state.answerKeyPage;
      syncControlStates();
      persistLastPuzzle();
    });
  }

  if (downloadPdfBtn) {
    downloadPdfBtn.addEventListener("click", function () {
      if (!currentLayout || currentLayout.placedCount === 0) {
        showBanner("Add at least two crossing words before downloading a PDF.", "warn");
        return;
      }
      var bytes = PDF.createPuzzlePdf(currentLayout, {
        title: state.title,
        paperSize: state.paperSize,
        wordBank: state.wordBank,
        nameDate: state.nameDate,
        answerKeyPage: state.answerKeyPage,
        squareSize: state.squareSize
      });
      triggerDownload(bytes, slugify(state.title) + "-crossword.pdf");
    });
  }

  if (downloadKeyBtn) {
    downloadKeyBtn.addEventListener("click", function () {
      if (!currentLayout || currentLayout.placedCount === 0) {
        showBanner("Add at least two crossing words before downloading an answer key.", "warn");
        return;
      }
      var bytes = PDF.createAnswerKeyPdf(currentLayout, {
        title: state.title,
        paperSize: state.paperSize
      });
      triggerDownload(bytes, slugify(state.title) + "-answer-key.pdf");
    });
  }

  if (shuffleBtn) {
    shuffleBtn.addEventListener("click", function () {
      state.seed = (state.seed + 1) % 9999;
      relayoutAndRender(true);
      persistLastPuzzle();
    });
  }

  if (printBtn) {
    printBtn.addEventListener("click", function () {
      window.print();
    });
  }

  if (addRowBtn) {
    addRowBtn.addEventListener("click", function () {
      state.words.push({ answer: "", clue: "" });
      markEdited();
      renderWordRows();
      var inputs = wordListEl.querySelectorAll(".answer-input");
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
  }

  if (toggleBulkBtn && bulkBox) {
    toggleBulkBtn.addEventListener("click", function () {
      var willShow = bulkBox.hidden;
      bulkBox.hidden = !willShow;
      toggleBulkBtn.setAttribute("aria-expanded", willShow ? "true" : "false");
      if (willShow && bulkTextarea) {
        bulkTextarea.value = state.words.map(function (w) {
          return w.clue ? w.answer + " - " + w.clue : w.answer;
        }).join("\n");
        bulkTextarea.focus();
      }
    });
  }

  if (applyBulkBtn && bulkTextarea) {
    applyBulkBtn.addEventListener("click", function () {
      var parsed = Engine.parseBulkList(bulkTextarea.value);
      if (parsed.length === 0) {
        showBanner("Paste at least one word per line (for example: SOIL - Earth that plants grow in).", "warn");
        return;
      }
      state.words = parsed;
      state.seed = 0;
      markEdited();
      renderWordRows();
      relayoutAndRender(true);
      bulkBox.hidden = true;
      toggleBulkBtn.setAttribute("aria-expanded", "false");
      showBanner("Loaded " + parsed.length + " words from your list.", "ok");
    });
  }

  if (saveBtn) {
    saveBtn.addEventListener("click", function () {
      var s = readStorage() || { v: 1, saved: [] };
      s.saved = s.saved || [];
      s.saved.unshift({
        id: "p_" + Date.now(),
        title: state.title.trim() || "Untitled crossword",
        words: state.words.map(function (w) { return { answer: w.answer, clue: w.clue }; }),
        paperSize: state.paperSize,
        wordBank: state.wordBank,
        nameDate: state.nameDate,
        answerKeyPage: state.answerKeyPage,
        squareSize: state.squareSize,
        seed: state.seed
      });
      s.paperSize = state.paperSize;
      writeStorage(s);
      renderSavedPuzzles();
      showBanner("Saved “" + (state.title.trim() || "Untitled crossword") + "” in this browser.", "ok");
    });
  }

  if (copyLinkBtn) {
    copyLinkBtn.addEventListener("click", function () {
      var hash = Engine.encodeShareState(state);
      var url = window.location.origin + window.location.pathname + hash;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          showBanner("Share link copied. Opening it shows this puzzle without overwriting anyone’s saved puzzles.", "ok");
        }).catch(function () {
          window.location.hash = hash;
          showBanner("Share link added to the address bar.", "ok");
        });
      } else {
        window.location.hash = hash;
        showBanner("Share link added to the address bar.", "ok");
      }
    });
  }

  function resetToSample() {
    state.title = samplePack.title;
    state.words = samplePack.words.map(function (w) { return { answer: w.answer, clue: w.clue }; });
    state.wordBank = presetWordBank;
    state.nameDate = presetNameDate;
    state.answerKeyPage = true;
    state.squareSize = presetSquareSize;
    state.view = presetView;
    state.seed = 0;
    state.isSample = true;
    state.fromShare = false;
    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname);
    }
    syncControlStates();
    renderWordRows();
    relayoutAndRender(true);
    hideBanner();
  }

  if (resetBtn) {
    resetBtn.addEventListener("click", resetToSample);
  }

  // Initialization:
  // 1. Check share link hash (#p=...) first — NEVER overwrites localStorage
  // 2. Otherwise read stored preferences / last puzzle WITHOUT writing anything on sample load
  function applyShareHash(rawHash) {
    if (!rawHash || rawHash.indexOf("#p=") !== 0) return false;
    var decoded = Engine.decodeShareHash(rawHash);
    if (decoded.ok) {
      var sh = decoded.state;
      state.title = sh.title;
      state.words = sh.words;
      state.paperSize = sh.paperSize;
      state.wordBank = sh.wordBank;
      state.nameDate = sh.nameDate;
      state.answerKeyPage = sh.answerKeyPage;
      state.squareSize = sh.squareSize;
      state.seed = sh.seed;
      state.isSample = false;
      state.fromShare = true;
      showBanner("Opened a shared puzzle. Your saved puzzles were left as they were.", "ok", "Reset to sample", resetToSample);
    } else {
      showBanner("This link could not be read. Your saved puzzles were left as they were.", "warn");
    }
    return true;
  }

  window.addEventListener("hashchange", function () {
    if (applyShareHash(window.location.hash || "")) {
      syncControlStates();
      renderWordRows();
      relayoutAndRender(true);
    }
  });

  var rawHash = window.location.hash || "";
  if (applyShareHash(rawHash)) {
    // Handled above without touching localStorage
  } else {
    var stored = readStorage();
    if (stored) {
      if (stored.paperSize === "a4" || stored.paperSize === "letter") {
        state.paperSize = stored.paperSize;
      }
      if (presetAllowRestore && stored.lastPuzzle && Array.isArray(stored.lastPuzzle.words) && stored.lastPuzzle.words.length > 0) {
        var lp = stored.lastPuzzle;
        state.title = lp.title || state.title;
        state.words = lp.words;
        state.paperSize = lp.paperSize || state.paperSize;
        state.wordBank = !!lp.wordBank;
        state.nameDate = !!lp.nameDate;
        state.answerKeyPage = lp.answerKeyPage !== false;
        state.squareSize = lp.squareSize || "standard";
        state.seed = lp.seed || 0;
        state.isSample = false;
        showBanner("Restored your last puzzle.", "ok", "Reset to sample", resetToSample);
      }
    }
  }

  syncControlStates();
  renderWordRows();
  relayoutAndRender(false);
  renderSavedPuzzles();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fitClueNumbers();
        fitAnswerLetters(); });
  window.addEventListener("resize", function () { fitClueNumbers();
        fitAnswerLetters(); });
})();
