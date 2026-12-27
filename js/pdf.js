/* Cluequire Vector PDF Generator (%PDF-1.7) — zero external dependencies */
(function (root) {
  "use strict";

  var PAPER = {
    letter: { width: 612, height: 792, name: "US Letter" },
    a4: { width: 595.28, height: 841.89, name: "A4" }
  };

  // Convert UTF-8 string to PDF WinAnsi literal string bytes
  var WINANSI_MAP = {
    0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94,
    0x2013: 0x96, 0x2014: 0x97, 0x2026: 0x85, 0x2022: 0x95,
    0x20ac: 0x80
  };

  function encodeWinAnsi(str) {
    var out = "";
    var s = String(str || "");
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i);
      var b = 63; // '?'
      if (code >= 32 && code <= 126) {
        b = code;
      } else if (code >= 160 && code <= 255) {
        b = code;
      } else if (WINANSI_MAP[code] !== undefined) {
        b = WINANSI_MAP[code];
      } else if (code === 9 || code === 10 || code === 13) {
        b = 32;
      }
      if (b === 40 || b === 41 || b === 92) {
        out += "\\" + String.fromCharCode(b);
      } else if (b < 32 || b > 126) {
        var oct = b.toString(8);
        while (oct.length < 3) oct = "0" + oct;
        out += "\\" + oct;
      } else {
        out += String.fromCharCode(b);
      }
    }
    return "(" + out + ")";
  }

  function n(v) {
    return Number(v).toFixed(2).replace(/\.00$/, "");
  }

  // Approximate character width in em for Helvetica
  function measureText(text, fontSize, bold) {
    var s = String(text || "");
    var w = 0;
    var factor = bold ? 1.04 : 1.0;
    for (var i = 0; i < s.length; i++) {
      var ch = s[i];
      if (ch === "i" || ch === "l" || ch === "I" || ch === "." || ch === "," || ch === ":" || ch === ";" || ch === "!" || ch === "'") w += 0.28;
      else if (ch === "f" || ch === "r" || ch === "t" || ch === "j" || ch === " ") w += 0.34;
      else if (ch === "m" || ch === "w" || ch === "M" || ch === "W") w += 0.84;
      else if (ch >= "A" && ch <= "Z") w += 0.68;
      else w += 0.54;
    }
    return w * fontSize * factor;
  }

  function wrapText(text, maxWidth, fontSize, bold) {
    var words = String(text || "").trim().split(/\s+/);
    var lines = [];
    var current = "";
    for (var i = 0; i < words.length; i++) {
      var word = words[i];
      var test = current ? current + " " + word : word;
      if (measureText(test, fontSize, bold) <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [""];
  }

  function drawGridOps(layout, x0, topY, cellSize, filled) {
    var ops = [];
    var rows = layout.rows;
    var cols = layout.cols;

    // Outer light border around bounding box is not needed; draw each active/blocked cell cleanly
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var ch = layout.grid[r][c];
        var x = x0 + c * cellSize;
        var y = topY - (r + 1) * cellSize;

        if (ch === null) {
          // Blocked square in deep ink (#1B2430 -> 0.106 0.141 0.188)
          ops.push("0.106 0.141 0.188 rg");
          ops.push(n(x) + " " + n(y) + " " + n(cellSize) + " " + n(cellSize) + " re f");
        } else {
          // Open white square with crisp border
          ops.push("1 1 1 rg 0.106 0.141 0.188 RG 0.75 w");
          ops.push(n(x) + " " + n(y) + " " + n(cellSize) + " " + n(cellSize) + " re B");

          // Clue number top-left
          var num = layout.numbers[r][c];
          if (num > 0) {
            var numSize = Math.max(6.5, Math.min(10.5, cellSize * 0.28));
            ops.push("0.106 0.141 0.188 rg");
            ops.push("BT /F1 " + n(numSize) + " Tf " + n(x + 2.2) + " " + n(y + cellSize - numSize - 1.4) + " Td " + encodeWinAnsi(String(num)) + " Tj ET");
          }

          // Answer key letter
          if (filled) {
            var letterSize = Math.max(9, Math.min(20, cellSize * 0.56));
            var lw = measureText(ch, letterSize, true);
            var lx = x + (cellSize - lw) / 2;
            var ly = y + (cellSize - letterSize * 0.72) / 2 - (num > 0 ? cellSize * 0.06 : 0);
            ops.push("0.106 0.141 0.188 rg");
            ops.push("BT /F2 " + n(letterSize) + " Tf " + n(lx) + " " + n(ly) + " Td " + encodeWinAnsi(ch) + " Tj ET");
          }
        }
      }
    }

    // Crisp outer frame around entire grid
    ops.push("0.106 0.141 0.188 RG 1.1 w");
    ops.push(n(x0) + " " + n(topY - rows * cellSize) + " " + n(cols * cellSize) + " " + n(rows * cellSize) + " re S");
    return ops;
  }

  function footerOps(pw, margin, pageLabel) {
    var ops = [];
    ops.push("0.36 0.42 0.48 rg");
    ops.push("BT /F1 8.5 Tf " + n(margin) + " " + n(margin * 0.52) + " Td " + encodeWinAnsi("cluequire.vercel.app") + " Tj ET");
    if (pageLabel) {
      var w = measureText(pageLabel, 8.5, false);
      ops.push("BT /F1 8.5 Tf " + n(pw - margin - w) + " " + n(margin * 0.52) + " Td " + encodeWinAnsi(pageLabel) + " Tj ET");
    }
    return ops;
  }

  function buildPuzzlePages(layout, opts) {
    var paper = PAPER[opts.paperSize === "a4" ? "a4" : "letter"];
    var pw = paper.width;
    var ph = paper.height;
    var margin = 40; // ~14.1 mm (>= 12 mm required)
    var contentW = pw - margin * 2;
    var pages = [];

    var title = String(opts.title || "Crossword").trim() || "Crossword";
    var isLarge = opts.squareSize === "large";
    var isKids = opts.squareSize === "kids";

    var clueFontSize = isLarge ? 14 : (isKids ? 11.5 : 10);
    var clueLineH = isLarge ? 18 : (isKids ? 15 : 13.2);
    var headingFontSize = isLarge ? 15 : 11.5;

    // Start Page 1
    var p1 = [];
    var cursorY = ph - margin;

    // Title
    var titleSize = isLarge ? 22 : 19;
    p1.push("0.106 0.141 0.188 rg");
    p1.push("BT /F3 " + n(titleSize) + " Tf " + n(margin) + " " + n(cursorY - titleSize) + " Td " + encodeWinAnsi(title) + " Tj ET");
    cursorY -= titleSize + 10;

    // Optional Name & Date lines
    if (opts.nameDate) {
      var ndSize = isLarge ? 12 : 10.5;
      p1.push("0.27 0.32 0.37 rg");
      p1.push("BT /F1 " + n(ndSize) + " Tf " + n(margin) + " " + n(cursorY - ndSize) + " Td " + encodeWinAnsi("Name:") + " Tj ET");
      p1.push("0.36 0.42 0.48 RG 0.7 w");
      p1.push(n(margin + 38) + " " + n(cursorY - ndSize - 1) + " m " + n(margin + contentW * 0.62) + " " + n(cursorY - ndSize - 1) + " l S");
      p1.push("BT /F1 " + n(ndSize) + " Tf " + n(margin + contentW * 0.66) + " " + n(cursorY - ndSize) + " Td " + encodeWinAnsi("Date:") + " Tj ET");
      p1.push(n(margin + contentW * 0.66 + 34) + " " + n(cursorY - ndSize - 1) + " m " + n(margin + contentW) + " " + n(cursorY - ndSize - 1) + " l S");
      cursorY -= ndSize + 14;
    }

    // Compute grid cell size
    var maxCell = isLarge ? 36 : (isKids ? 34 : 26);
    var maxGridH = isLarge ? (ph * 0.50) : (ph * 0.44);
    var cellW = contentW / Math.max(1, layout.cols);
    var cellH = maxGridH / Math.max(1, layout.rows);
    var cellSize = Math.max(12, Math.min(maxCell, cellW, cellH));
    var gridW = cellSize * layout.cols;
    var gridH = cellSize * layout.rows;
    var gridX = margin + (contentW - gridW) / 2;

    p1 = p1.concat(drawGridOps(layout, gridX, cursorY, cellSize, false));
    cursorY -= gridH + 18;

    // Prepare clue items (two columns: Across left, Down right, or single-column wrap if Large Print)
    var colGap = 20;
    var colW = isLarge ? contentW : (contentW - colGap) / 2;

    function formatClues(list) {
      var rows = [];
      for (var i = 0; i < list.length; i++) {
        var e = list[i];
        var clueText = e.clue ? e.clue : "(no clue)";
        var prefix = e.number + ". ";
        var wrapped = wrapText(prefix + clueText, colW, clueFontSize, false);
        for (var w = 0; w < wrapped.length; w++) {
          rows.push(wrapped[w]);
        }
      }
      return rows;
    }

    var acrossLines = formatClues(layout.across);
    var downLines = formatClues(layout.down);
    var minY = margin + 22;

    if (!isLarge) {
      // Two-column Across & Down
      var maxRowsHere = Math.floor((cursorY - headingFontSize - 10 - minY) / clueLineH);
      var aIdx = 0;
      var dIdx = 0;

      if (maxRowsHere >= 2) {
        p1.push("0.106 0.141 0.188 rg");
        p1.push("BT /F2 " + n(headingFontSize) + " Tf " + n(margin) + " " + n(cursorY - headingFontSize) + " Td (ACROSS) Tj ET");
        p1.push("BT /F2 " + n(headingFontSize) + " Tf " + n(margin + colW + colGap) + " " + n(cursorY - headingFontSize) + " Td (DOWN) Tj ET");
        cursorY -= headingFontSize + 8;

        var usedRows = 0;
        while (usedRows < maxRowsHere && (aIdx < acrossLines.length || dIdx < downLines.length)) {
          var lineY = cursorY - usedRows * clueLineH - clueFontSize;
          if (aIdx < acrossLines.length) {
            p1.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin) + " " + n(lineY) + " Td " + encodeWinAnsi(acrossLines[aIdx++]) + " Tj ET");
          }
          if (dIdx < downLines.length) {
            p1.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin + colW + colGap) + " " + n(lineY) + " Td " + encodeWinAnsi(downLines[dIdx++]) + " Tj ET");
          }
          usedRows++;
        }
        cursorY -= usedRows * clueLineH + 10;
      }

      // Optional Word Bank on Page 1 if it fits, else on continuation page
      var wordBankLines = [];
      if (opts.wordBank && layout.wordBank.length > 0) {
        wordBankLines = wrapText(layout.wordBank.join("   |   "), contentW - 16, clueFontSize, false);
      }

      var needOverflow = (aIdx < acrossLines.length || dIdx < downLines.length);
      var wbHeight = wordBankLines.length ? (wordBankLines.length * clueLineH + 26) : 0;

      if (!needOverflow && wordBankLines.length > 0 && cursorY - wbHeight >= minY) {
        var boxTop = cursorY;
        var boxBottom = boxTop - wbHeight;
        p1.push("0.933 0.949 0.961 rg 0.36 0.42 0.48 RG 0.7 w");
        p1.push(n(margin) + " " + n(boxBottom) + " " + n(contentW) + " " + n(wbHeight) + " re B");
        p1.push("0.106 0.141 0.188 rg");
        p1.push("BT /F2 " + n(headingFontSize - 0.5) + " Tf " + n(margin + 8) + " " + n(boxTop - 15) + " Td (WORD BANK) Tj ET");
        for (var wi = 0; wi < wordBankLines.length; wi++) {
          p1.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin + 8) + " " + n(boxTop - 19 - (wi + 1) * clueLineH) + " Td " + encodeWinAnsi(wordBankLines[wi]) + " Tj ET");
        }
        wordBankLines = [];
      }

      pages.push(p1);

      // Continuation page(s) if clues or word bank overflowed
      while (aIdx < acrossLines.length || dIdx < downLines.length || wordBankLines.length > 0) {
        var pc = [];
        var cy = ph - margin;
        pc.push("0.106 0.141 0.188 rg");
        pc.push("BT /F3 15 Tf " + n(margin) + " " + n(cy - 15) + " Td " + encodeWinAnsi(title + " — Clues") + " Tj ET");
        cy -= 28;
        if (aIdx < acrossLines.length || dIdx < downLines.length) {
          pc.push("BT /F2 " + n(headingFontSize) + " Tf " + n(margin) + " " + n(cy - headingFontSize) + " Td (ACROSS) Tj ET");
          pc.push("BT /F2 " + n(headingFontSize) + " Tf " + n(margin + colW + colGap) + " " + n(cy - headingFontSize) + " Td (DOWN) Tj ET");
          cy -= headingFontSize + 8;
          while (cy - clueLineH >= minY && (aIdx < acrossLines.length || dIdx < downLines.length)) {
            if (aIdx < acrossLines.length) {
              pc.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin) + " " + n(cy - clueFontSize) + " Td " + encodeWinAnsi(acrossLines[aIdx++]) + " Tj ET");
            }
            if (dIdx < downLines.length) {
              pc.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin + colW + colGap) + " " + n(cy - clueFontSize) + " Td " + encodeWinAnsi(downLines[dIdx++]) + " Tj ET");
            }
            cy -= clueLineH;
          }
          cy -= 10;
        }
        if (wordBankLines.length > 0 && cy - (wordBankLines.length * clueLineH + 26) >= minY) {
          var wbH2 = wordBankLines.length * clueLineH + 26;
          pc.push("0.933 0.949 0.961 rg 0.36 0.42 0.48 RG 0.7 w");
          pc.push(n(margin) + " " + n(cy - wbH2) + " " + n(contentW) + " " + n(wbH2) + " re B");
          pc.push("0.106 0.141 0.188 rg");
          pc.push("BT /F2 " + n(headingFontSize - 0.5) + " Tf " + n(margin + 8) + " " + n(cy - 15) + " Td (WORD BANK) Tj ET");
          for (var w2 = 0; w2 < wordBankLines.length; w2++) {
            pc.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin + 8) + " " + n(cy - 19 - (w2 + 1) * clueLineH) + " Td " + encodeWinAnsi(wordBankLines[w2]) + " Tj ET");
          }
          wordBankLines = [];
        }
        pages.push(pc);
      }
    } else {
      // Large print: sequential 14 pt Across, Down, and optional Word Bank, flowing cleanly across pages
      var seq = [{ heading: "ACROSS" }]
        .concat(acrossLines.map(function (t) { return { text: t }; }))
        .concat([{ heading: "DOWN" }])
        .concat(downLines.map(function (t) { return { text: t }; }));
      if (opts.wordBank && layout.wordBank.length > 0) {
        seq.push({ heading: "WORD BANK" });
        var wbL = wrapText(layout.wordBank.join("  |  "), contentW, clueFontSize, false);
        for (var wl = 0; wl < wbL.length; wl++) seq.push({ text: wbL[wl] });
      }

      var curPage = p1;
      var curY = cursorY;
      for (var si = 0; si < seq.length; si++) {
        var item = seq[si];
        var needed = item.heading ? (headingFontSize + 10) : clueLineH;
        if (curY - needed < minY) {
          pages.push(curPage);
          curPage = [];
          curY = ph - margin;
          curPage.push("0.106 0.141 0.188 rg");
          curPage.push("BT /F3 17 Tf " + n(margin) + " " + n(curY - 17) + " Td " + encodeWinAnsi(title + " — Clues (Large Print)") + " Tj ET");
          curY -= 30;
        }
        curPage.push("0.106 0.141 0.188 rg");
        if (item.heading) {
          curY -= 4;
          curPage.push("BT /F2 " + n(headingFontSize) + " Tf " + n(margin) + " " + n(curY - headingFontSize) + " Td " + encodeWinAnsi(item.heading) + " Tj ET");
          curY -= headingFontSize + 6;
        } else {
          curPage.push("BT /F1 " + n(clueFontSize) + " Tf " + n(margin) + " " + n(curY - clueFontSize) + " Td " + encodeWinAnsi(item.text) + " Tj ET");
          curY -= clueLineH;
        }
      }
      pages.push(curPage);
    }

    return pages;
  }

  function buildAnswerKeyPage(layout, opts) {
    var paper = PAPER[opts.paperSize === "a4" ? "a4" : "letter"];
    var pw = paper.width;
    var ph = paper.height;
    var margin = 40;
    var contentW = pw - margin * 2;
    var title = String(opts.title || "Crossword").trim() || "Crossword";

    var ops = [];
    var cursorY = ph - margin;

    ops.push("0.706 0.137 0.094 rg"); // pencil red accent label
    ops.push("BT /F2 10.5 Tf " + n(margin) + " " + n(cursorY - 11) + " Td (ANSWER KEY) Tj ET");
    cursorY -= 16;

    ops.push("0.106 0.141 0.188 rg");
    ops.push("BT /F3 18 Tf " + n(margin) + " " + n(cursorY - 18) + " Td " + encodeWinAnsi(title) + " Tj ET");
    cursorY -= 28;

    var maxGridH = ph * 0.56;
    var cellW = contentW / Math.max(1, layout.cols);
    var cellH = maxGridH / Math.max(1, layout.rows);
    var cellSize = Math.max(12, Math.min(34, cellW, cellH));
    var gridW = cellSize * layout.cols;
    var gridH = cellSize * layout.rows;
    var gridX = margin + (contentW - gridW) / 2;

    ops = ops.concat(drawGridOps(layout, gridX, cursorY, cellSize, true));
    cursorY -= gridH + 18;

    // Compact numbered answer list with original spellings (e.g. "Mary Jane")
    var colGap = 20;
    var colW = (contentW - colGap) / 2;
    var minY = margin + 22;
    ops.push("0.106 0.141 0.188 rg");
    ops.push("BT /F2 10.5 Tf " + n(margin) + " " + n(cursorY - 11) + " Td (ACROSS ANSWERS) Tj ET");
    ops.push("BT /F2 10.5 Tf " + n(margin + colW + colGap) + " " + n(cursorY - 11) + " Td (DOWN ANSWERS) Tj ET");
    cursorY -= 18;

    var maxRows = Math.max(layout.across.length, layout.down.length);
    for (var i = 0; i < maxRows; i++) {
      var y = cursorY - i * 13 - 9.5;
      if (y < minY) break;
      if (i < layout.across.length) {
        var a = layout.across[i];
        ops.push("BT /F1 9.5 Tf " + n(margin) + " " + n(y) + " Td " + encodeWinAnsi(a.number + ". " + a.original) + " Tj ET");
      }
      if (i < layout.down.length) {
        var d = layout.down[i];
        ops.push("BT /F1 9.5 Tf " + n(margin + colW + colGap) + " " + n(y) + " Td " + encodeWinAnsi(d.number + ". " + d.original) + " Tj ET");
      }
    }

    return ops;
  }

  function assemblePdf(pageStreams, paperSize) {
    var paper = PAPER[paperSize === "a4" ? "a4" : "letter"];
    var pw = paper.width;
    var ph = paper.height;
    var margin = 40;

    // Add footers with page numbers
    var total = pageStreams.length;
    var finalStreams = pageStreams.map(function (ops, idx) {
      var withFooter = ops.concat(footerOps(pw, margin, "Page " + (idx + 1) + " of " + total));
      return withFooter.join("\n");
    });

    // Build PDF 1.7 objects
    // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Helvetica-Bold, 5: F3 Times-Bold
    // Then pairs of (Page, Content) starting at obj 6
    var objs = [];
    objs.push("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    var pageRefs = [];
    for (var p = 0; p < finalStreams.length; p++) {
      pageRefs.push((6 + p * 2) + " 0 R");
    }
    objs.push("2 0 obj\n<< /Type /Pages /Kids [ " + pageRefs.join(" ") + " ] /Count " + finalStreams.length + " >>\nendobj\n");
    objs.push("3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n");
    objs.push("4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");
    objs.push("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Times-Bold /Encoding /WinAnsiEncoding >>\nendobj\n");

    for (var i = 0; i < finalStreams.length; i++) {
      var pageObjNum = 6 + i * 2;
      var contentObjNum = pageObjNum + 1;
      var stream = finalStreams[i];
      objs.push(
        pageObjNum + " 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 " + n(pw) + " " + n(ph) + " ] " +
        "/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents " + contentObjNum + " 0 R >>\nendobj\n"
      );
      objs.push(
        contentObjNum + " 0 obj\n<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream\nendobj\n"
      );
    }

    var header = "%PDF-1.7\n%\xE2\xE3\xCF\xD3\n";
    // Build byte-accurate offsets using ASCII/Latin-1 bytes
    var chunks = ["%PDF-1.7\n"];
    var offsets = [0];
    var byteLen = chunks[0].length;

    for (var k = 0; k < objs.length; k++) {
      offsets.push(byteLen);
      chunks.push(objs[k]);
      byteLen += objs[k].length;
    }

    var xrefOffset = byteLen;
    var xref = "xref\n0 " + (objs.length + 1) + "\n0000000000 65535 f \n";
    for (var x = 1; x <= objs.length; x++) {
      var offStr = String(offsets[x]);
      while (offStr.length < 10) offStr = "0" + offStr;
      xref += offStr + " 00000 n \n";
    }
    var trailer = "trailer\n<< /Size " + (objs.length + 1) + " /Root 1 0 R >>\nstartxref\n" + xrefOffset + "\n%%EOF\n";
    chunks.push(xref + trailer);

    var pdfStr = chunks.join("");
    var bytes = new Uint8Array(pdfStr.length);
    for (var b = 0; b < pdfStr.length; b++) {
      bytes[b] = pdfStr.charCodeAt(b) & 0xff;
    }
    return bytes;
  }

  function createPuzzlePdf(layout, opts) {
    var options = opts || {};
    var streams = buildPuzzlePages(layout, options);
    if (options.answerKeyPage !== false) {
      streams.push(buildAnswerKeyPage(layout, options));
    }
    return assemblePdf(streams, options.paperSize);
  }

  function createAnswerKeyPdf(layout, opts) {
    var options = opts || {};
    var streams = [buildAnswerKeyPage(layout, options)];
    return assemblePdf(streams, options.paperSize);
  }

  var api = {
    PAPER: PAPER,
    createPuzzlePdf: createPuzzlePdf,
    createAnswerKeyPdf: createAnswerKeyPdf
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.CluequirePDF = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
