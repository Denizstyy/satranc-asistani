/* Satranç Asistanı — web arayüzü (Android uygulamasının tahta + yüzen panel davranışı) */
(function () {
  "use strict";

  const SAMPLE_FEN = "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4";
  // Klasik fil fedası (Bxh7+!!) — açık mavi oku görmek için örnek pozisyon
  const BRILLIANT_FEN = "rnbq1rk1/pppn1ppp/4p3/3pP3/3P4/3B1N2/PPP2PPP/RNBQK2R w KQ - 1 7";
  const STORAGE_KEY = "satranc-asistani-v1";
  const COLORS = {
    light: "#EEEED2", dark: "#769656",
    best: "#00C853", mid: "#FF9100", worst: "#F44336", brilliant: "#40C4FF",
  };
  const GLYPHS = { K: "\u265A", Q: "\u265B", R: "\u265C", B: "\u265D", N: "\u265E", P: "\u265F\uFE0E" };
  const PIECE_FONT = '"Segoe UI Symbol","Noto Sans Symbols 2","Noto Sans Symbols","DejaVu Sans","Arial Unicode MS",serif';

  const $ = (id) => document.getElementById(id);
  const canvas = $("board");
  const panel = $("panel");

  // ------------------------------------------------------------------ state
  const saved = loadSaved();
  let game = (saved.fen && ChessGame.fromFen(saved.fen)) || ChessGame.newGame();
  let whiteBottom = !saved.flipped;
  let autoAnalyze = !!saved.auto;
  let selected = -1;
  let targets = [];
  let rec = null;
  let pendingPromotion = null;
  let pipWindow = null;

  // Motor (.wasm) önce sitenin kendisinden yüklenir; olmazsa npm paketinin CDN kopyaları denenir.
  const WASM_URLS = window.STOCKFISH_WASM_URLS || [
    null,
    "https://cdn.jsdelivr.net/npm/stockfish@19.0.2/bin/stockfish-19-lite-single.wasm",
    "https://unpkg.com/stockfish@19.0.2/bin/stockfish-19-lite-single.wasm",
  ];
  const engine = new Engine("engine/stockfish-19-lite-single.js", WASM_URLS);
  engine.onError = (msg) => setStatus("Motor hatası: " + msg, "error");

  // ------------------------------------------------------------------ persistence
  function loadSaved() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
  }
  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        fen: game.toFen(), flipped: !whiteBottom, auto: autoAnalyze,
        depth: $("selDepth").value, time: $("selTime").value,
      }));
    } catch { /* gizli mod vb. */ }
  }

  // ------------------------------------------------------------------ geometry
  let sq = 0;
  const col = (i) => (whiteBottom ? i % 8 : 7 - (i % 8));
  const row = (i) => (whiteBottom ? 7 - Math.floor(i / 8) : Math.floor(i / 8));
  const cx = (i) => (col(i) + 0.5) * sq;
  const cy = (i) => (row(i) + 0.5) * sq;

  function squareAt(x, y) {
    const c = Math.floor(x / sq), r = Math.floor(y / sq);
    if (c < 0 || c > 7 || r < 0 || r > 7) return -1;
    const file = whiteBottom ? c : 7 - c;
    const rank = whiteBottom ? 7 - r : r;
    return rank * 8 + file;
  }

  // ------------------------------------------------------------------ drawing
  function resizeBoard() {
    const view = canvas.ownerDocument.defaultView || window;
    const dpr = view.devicePixelRatio || 1;
    const size = Math.max(160, Math.round(canvas.getBoundingClientRect().width));
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    sq = size / 8;
    draw();
  }

  function fillSquare(ctx, i, color) {
    ctx.fillStyle = color;
    ctx.fillRect(col(i) * sq, row(i) * sq, sq, sq);
  }

  function draw() {
    if (!sq) return;
    const ctx = canvas.getContext("2d");

    for (let i = 0; i < 64; i++) {
      const dark = ((i % 8) + Math.floor(i / 8)) % 2 === 0;
      fillSquare(ctx, i, dark ? COLORS.dark : COLORS.light);
    }
    if (game.lastMove) {
      fillSquare(ctx, game.lastMove.from, "rgba(255,235,59,.43)");
      fillSquare(ctx, game.lastMove.to, "rgba(255,235,59,.43)");
    }
    if (selected >= 0) fillSquare(ctx, selected, "rgba(255,235,59,.55)");

    if (game.isInCheck()) {
      const k = game.kingSquare(game.whiteToMove);
      const g = ctx.createRadialGradient(cx(k), cy(k), sq * 0.1, cx(k), cy(k), sq * 0.55);
      g.addColorStop(0, "rgba(229,57,53,.95)");
      g.addColorStop(1, "rgba(229,57,53,0)");
      ctx.fillStyle = g;
      ctx.fillRect(col(k) * sq, row(k) * sq, sq, sq);
    }

    // Koordinatlar
    ctx.font = `bold ${Math.round(sq * 0.2)}px system-ui, sans-serif`;
    ctx.textBaseline = "alphabetic";
    const bottomRank = whiteBottom ? 0 : 7;
    for (let c = 0; c < 8; c++) {
      const file = whiteBottom ? c : 7 - c;
      ctx.fillStyle = (file + bottomRank) % 2 === 0 ? COLORS.light : COLORS.dark;
      ctx.textAlign = "right";
      ctx.fillText("abcdefgh"[file], (c + 1) * sq - sq * 0.06, 8 * sq - sq * 0.06);
    }
    const leftFile = whiteBottom ? 0 : 7;
    for (let r = 0; r < 8; r++) {
      const rank = whiteBottom ? 7 - r : r;
      ctx.fillStyle = (leftFile + rank) % 2 === 0 ? COLORS.light : COLORS.dark;
      ctx.textAlign = "left";
      ctx.fillText(String(rank + 1), sq * 0.05, r * sq + sq * 0.22);
    }

    // Taşlar
    ctx.font = `${Math.round(sq * 0.82)}px ${PIECE_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    ctx.lineWidth = Math.max(1, sq * 0.035);
    for (let i = 0; i < 64; i++) {
      const p = game.pieceAt(i);
      if (!p) continue;
      const white = p === p.toUpperCase();
      const glyph = GLYPHS[p.toUpperCase()];
      const y = cy(i) + sq * 0.04;
      ctx.fillStyle = white ? "#ffffff" : "#1e1e1e";
      ctx.strokeStyle = white ? "#1e1e1e" : "#bdbdbd";
      ctx.fillText(glyph, cx(i), y);
      ctx.strokeText(glyph, cx(i), y);
    }

    // Legal hedefler
    ctx.fillStyle = "rgba(0,0,0,.35)";
    ctx.strokeStyle = "rgba(0,0,0,.35)";
    ctx.lineWidth = sq * 0.08;
    const seen = new Set();
    for (const m of targets) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      ctx.beginPath();
      if (game.pieceAt(m.to)) {
        ctx.arc(cx(m.to), cy(m.to), sq * 0.44, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.arc(cx(m.to), cy(m.to), sq * 0.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Oklar: kırmızı -> turuncu -> yeşil (en iyi en üstte)
    if (rec && rec.fen === normalizeFen(game.toFen())) {
      if (rec.worst) drawArrow(ctx, rec.worst.uci, COLORS.worst);
      const bri = rec.brilliant && rec.brilliant.uci;
      if (rec.middle && rec.middle.uci !== bri) drawArrow(ctx, rec.middle.uci, COLORS.mid);
      if (rec.best.uci !== bri) drawArrow(ctx, rec.best.uci, COLORS.best);
      if (bri) drawArrow(ctx, bri, COLORS.brilliant); // açık mavi: brilliant (!!) en üstte
    }
  }

  function drawArrow(ctx, uci, color) {
    const from = parseSquare(uci.slice(0, 2));
    const to = parseSquare(uci.slice(2, 4));
    if (from === null || to === null) return;
    const fx = cx(from), fy = cy(from), tx = cx(to), ty = cy(to);
    const dx = tx - fx, dy = ty - fy;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len, uy = dy / len;
    const shaft = sq * 0.17;
    const headLen = Math.min(sq * 0.5, len * 0.6);
    const headHalf = sq * 0.24;
    const bx = tx - ux * headLen, by = ty - uy * headLen;

    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineCap = "round";
    ctx.lineWidth = shaft;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(bx, by);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(bx - uy * headHalf, by + ux * headHalf);
    ctx.lineTo(bx + uy * headHalf, by - ux * headHalf);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = Math.max(1, sq * 0.02);
    ctx.strokeStyle = "rgba(0,0,0,.55)";
    ctx.lineJoin = "round";
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(fx, fy, shaft * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------------ notation
  function toSan(g, uci) {
    const from = parseSquare(uci.slice(0, 2));
    const to = parseSquare(uci.slice(2, 4));
    const piece = from === null ? null : g.pieceAt(from);
    if (!piece || to === null) return uci;
    const P = piece.toUpperCase();
    const promo = uci[4] || null;
    let s;
    if (P === "K" && Math.abs(to - from) === 2) {
      s = to % 8 === 6 ? "O-O" : "O-O-O";
    } else {
      const capture = g.pieceAt(to) !== null || (P === "P" && from % 8 !== to % 8);
      if (P === "P") {
        s = (capture ? "abcdefgh"[from % 8] + "x" : "") + squareName(to) + (promo ? "=" + promo.toUpperCase() : "");
      } else {
        const others = g.legalMoves().filter((m) => m.to === to && m.from !== from && g.pieceAt(m.from) === piece);
        let dis = "";
        if (others.length) {
          const sameFile = others.some((m) => m.from % 8 === from % 8);
          const sameRank = others.some((m) => Math.floor(m.from / 8) === Math.floor(from / 8));
          dis = !sameFile ? "abcdefgh"[from % 8] : !sameRank ? String(Math.floor(from / 8) + 1) : squareName(from);
        }
        s = P + dis + (capture ? "x" : "") + squareName(to);
      }
    }
    const after = g.copyState();
    if (after.playUci(uci) && after.isInCheck()) s += after.legalMoves().length ? "+" : "#";
    return s;
  }

  // ------------------------------------------------------------------ UI updates
  function setStatus(text, state) {
    $("statusText").textContent = text;
    const dot = $("engineDot");
    dot.className = "dot" + (state ? " " + state : "");
    if (!rec || rec.fen !== normalizeFen(game.toFen())) renderEval();
  }

  function currentRec() {
    return rec && rec.fen === normalizeFen(game.toFen()) ? rec : null;
  }

  function renderEval() {
    const r = currentRec();
    const el = $("evalLine");
    if (r) {
      const sameAsBest = r.brilliant && r.brilliant.uci === r.best.uci;
      const parts = sameAsBest ? [] : [`<span class="b">🟢 ${toSan(game, r.best.uci)} ${scoreText(r.best)}</span>`];
      if (r.middle) parts.push(`<span class="m">🟠 ${toSan(game, r.middle.uci)}</span>`);
      if (r.worst) parts.push(`<span class="w">🔴 ${toSan(game, r.worst.uci)}</span>`);
      if (r.brilliant) parts.unshift(`<span class="x">💎 ${toSan(game, r.brilliant.uci)}!! ${scoreText(r.brilliant)}</span>`);
      el.innerHTML = parts.join("  ");
    } else {
      el.textContent = `${game.statusText()}\n${$("statusText").textContent}`;
    }

    const items = $("resultList").children;
    const slots = r ? [r.best, r.middle, r.worst, r.brilliant] : [null, null, null, null];
    slots.forEach((c, i) => {
      items[i].querySelector(".mv").textContent = c ? `${toSan(game, c.uci)}${i === 3 ? "!!" : ""}` : "—";
      items[i].querySelector(".sc").textContent = c ? `${scoreText(c)}  ${c.uci}` : (r && i === 3 ? "bu pozisyonda yok" : "");
    });
    $("resultMeta").textContent = r ? `Derinlik ${r.best.depth} • ${r.total} aday hamle puanlandı` : "";
  }

  function render() {
    $("gameStatus").textContent = game.statusText();
    const fenBox = $("fenInput");
    if (fenBox.ownerDocument.activeElement !== fenBox) fenBox.value = game.toFen();
    $("fenError").hidden = true;
    $("btnUndo").disabled = !game.canUndo;
    $("btnAuto").textContent = autoAnalyze ? "Oto ✔" : "Oto ✖";
    $("chkAuto").checked = autoAnalyze;
    draw();
    renderEval();
    persist();
  }

  // ------------------------------------------------------------------ actions
  async function analyze() {
    if (game.legalMoves().length === 0) {
      engine.stop();
      setStatus(game.statusText(), "ready");
      return;
    }
    const fen = normalizeFen(game.toFen());
    setStatus("Analiz ediliyor…", "busy");
    try {
      const r = await engine.analyze(fen, {
        depth: Number($("selDepth").value),
        movetime: Number($("selTime").value),
        onProgress: (d) => setStatus(`Analiz ediliyor… derinlik ${d}`, "busy"),
      });
      if (!r) return; // daha yeni bir istek geldi
      r.brilliant = findBrilliant(game, r.lines);
      rec = r;
      setStatus(r.brilliant
        ? `💎 Brilliant: ${toSan(game, r.brilliant.uci)}!! (${scoreText(r.brilliant)})`
        : `En iyi: ${toSan(game, r.best.uci)} (${scoreText(r.best)})`, "ready");
      render();
    } catch (e) {
      setStatus("Motor hatası: " + (e && e.message ? e.message : e), "error");
    }
  }

  function afterMove() {
    selected = -1;
    targets = [];
    pendingPromotion = null;
    $("promoRow").hidden = true;
    render();
    if (game.legalMoves().length === 0) {
      engine.stop();
      setStatus(game.statusText(), "ready");
    } else if (autoAnalyze) {
      analyze();
    } else {
      engine.stop();
      setStatus("Hamle işlendi — Tamam'a basın", "ready");
    }
  }

  function playBest() {
    const r = currentRec();
    if (!r) { setStatus("Önce Tamam'a basıp analiz edin", "ready"); return; }
    if (game.playUci(r.best.uci)) afterMove();
  }

  function undo() {
    if (game.undo()) afterMove();
  }

  function newGame() {
    game = ChessGame.newGame();
    rec = null;
    afterMove();
  }

  function flip() {
    whiteBottom = !whiteBottom;
    render();
  }

  function loadFen(text) {
    const g = ChessGame.fromFen(text);
    if (!g) { $("fenError").hidden = false; return; }
    game = g;
    selected = -1; targets = [];
    render();
    analyze();
  }

  function showPromotion(options) {
    pendingPromotion = options;
    const rowEl = $("promoRow");
    rowEl.innerHTML = "";
    const white = game.whiteToMove;
    const labels = { q: (white ? "♕" : "♛") + " Vezir", r: "Kale", b: "Fil", n: "At" };
    for (const p of ["q", "r", "b", "n"]) {
      const b = rowEl.ownerDocument.createElement("button");
      b.className = "pill";
      b.textContent = labels[p];
      b.addEventListener("click", () => {
        const m = pendingPromotion && pendingPromotion.find((x) => x.promotion === p);
        if (m && game.play(m)) afterMove();
      });
      rowEl.appendChild(b);
    }
    rowEl.hidden = false;
  }

  function handleTap(square) {
    if (square < 0) return;
    if (selected >= 0) {
      const options = targets.filter((m) => m.to === square);
      if (options.length > 1) { showPromotion(options); return; }
      if (options.length === 1) { if (game.play(options[0])) afterMove(); return; }
    }
    const p = game.pieceAt(square);
    if (p && (p === p.toUpperCase()) === game.whiteToMove && square !== selected) {
      selected = square;
      targets = game.legalMoves().filter((m) => m.from === square);
    } else {
      selected = -1;
      targets = [];
    }
    $("promoRow").hidden = true;
    draw();
  }

  // ------------------------------------------------------------------ floating window (Document PiP)
  async function togglePip() {
    if (pipWindow) { pipWindow.close(); return; }
    if (!("documentPictureInPicture" in window)) {
      setStatus("Yüzen pencere bu tarayıcıda yok (bilgisayarda Chrome/Edge gerekir)", "error");
      return;
    }
    try {
      pipWindow = await window.documentPictureInPicture.requestWindow({ width: 380, height: 580 });
    } catch (e) {
      setStatus("Yüzen pencere açılamadı: " + e.message, "error");
      return;
    }
    const pipDoc = pipWindow.document;
    for (const sheet of document.styleSheets) {
      try {
        const style = pipDoc.createElement("style");
        style.textContent = Array.from(sheet.cssRules).map((r) => r.cssText).join("\n");
        pipDoc.head.appendChild(style);
      } catch {
        const link = pipDoc.createElement("link");
        link.rel = "stylesheet";
        link.href = sheet.href;
        pipDoc.head.appendChild(link);
      }
    }
    pipDoc.title = "♞ Satranç Asistanı";
    pipDoc.body.className = "pip";
    const placeholder = document.createElement("div");
    placeholder.id = "panelPlaceholder";
    placeholder.className = "card note";
    placeholder.textContent = "Tahta yüzen pencerede açık. Kapatınca buraya geri döner.";
    panel.before(placeholder);
    pipDoc.body.appendChild(panel);
    $("btnPip").setAttribute("aria-pressed", "true");
    pipWindow.addEventListener("resize", resizeBoard);
    pipWindow.addEventListener("pagehide", () => {
      placeholder.replaceWith(panel);
      pipWindow = null;
      $("btnPip").setAttribute("aria-pressed", "false");
      requestAnimationFrame(resizeBoard);
    });
    requestAnimationFrame(resizeBoard);
  }

  // ------------------------------------------------------------------ wiring
  canvas.addEventListener("pointerup", (e) => {
    const rect = canvas.getBoundingClientRect();
    handleTap(squareAt(e.clientX - rect.left, e.clientY - rect.top));
  });

  $("btnSettings").addEventListener("click", () => {
    const r = $("settingsRow");
    r.hidden = !r.hidden;
    $("btnSettings").setAttribute("aria-pressed", String(!r.hidden));
  });
  $("btnPip").addEventListener("click", togglePip);
  $("btnFlip").addEventListener("click", flip);
  $("btnNew").addEventListener("click", newGame);
  $("btnAuto").addEventListener("click", () => { autoAnalyze = !autoAnalyze; render(); });
  $("chkAuto").addEventListener("change", (e) => { autoAnalyze = e.target.checked; render(); });
  $("btnUndo").addEventListener("click", undo);
  $("btnAnalyze").addEventListener("click", analyze);
  $("btnPlayBest").addEventListener("click", playBest);
  $("btnLoadFen").addEventListener("click", () => loadFen($("fenInput").value));
  $("btnSample").addEventListener("click", () => { $("fenInput").value = SAMPLE_FEN; loadFen(SAMPLE_FEN); });
  $("btnBrilliant").addEventListener("click", () => { $("fenInput").value = BRILLIANT_FEN; loadFen(BRILLIANT_FEN); });
  $("btnCopyFen").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(game.toFen()); setStatus("FEN kopyalandı", "ready"); }
    catch { $("fenInput").select(); }
  });
  $("selDepth").addEventListener("change", persist);
  $("selTime").addEventListener("change", persist);

  document.addEventListener("keydown", (e) => {
    if (e.target && (e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT")) return;
    if (e.key === "ArrowLeft") undo();
    else if (e.key === "Enter") analyze();
    else if (e.key === "f") flip();
  });

  if (saved.depth) $("selDepth").value = saved.depth;
  if (saved.time) $("selTime").value = saved.time;

  new ResizeObserver(resizeBoard).observe(canvas);
  window.addEventListener("resize", resizeBoard);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);

  render();
  resizeBoard();
  engine.start().then(
    () => setStatus("Motor hazır — hamle yapıp Tamam'a basın", "ready"),
    (e) => setStatus("Motor yüklenemedi: " + e, "error")
  );
})();
