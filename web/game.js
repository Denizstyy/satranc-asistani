/*
 * Satranç kural motoru (Android uygulamasındaki ChessGame.kt'nin JavaScript karşılığı).
 * Kare indeksi: rank * 8 + file  (a1 = 0, h1 = 7, a8 = 56, h8 = 63)
 */
(function (root) {
  "use strict";

  const EMPTY = ".";
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const ROOK_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const BISHOP_DIRS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

  const PIECE_VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };
  const isUpper = (c) => c !== EMPTY && c === c.toUpperCase();
  const squareName = (sq) => "abcdefgh"[sq % 8] + (Math.floor(sq / 8) + 1);

  function parseSquare(s) {
    if (!s || s.length < 2) return null;
    const f = s.charCodeAt(0) - 97;
    const r = s.charCodeAt(1) - 49;
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    return r * 8 + f;
  }

  /** Basit FEN doğrulama + eksik alanları tamamlama. Geçersizse null. */
  function normalizeFen(raw) {
    if (typeof raw !== "string") return null;
    const parts = raw.trim().split(/\s+/);
    if (parts.length < 2) return null;
    const ranks = parts[0].split("/");
    if (ranks.length !== 8) return null;
    for (const rank of ranks) {
      let count = 0;
      for (const c of rank) {
        if (c >= "1" && c <= "8") count += Number(c);
        else if ("pnbrqkPNBRQK".includes(c)) count += 1;
        else return null;
      }
      if (count !== 8) return null;
    }
    const kings = (ch) => parts[0].split("").filter((c) => c === ch).length;
    if (kings("K") !== 1 || kings("k") !== 1) return null;
    if (parts[1] !== "w" && parts[1] !== "b") return null;
    const castling = parts[2] || "-";
    const ep = parts[3] || "-";
    const half = parseInt(parts[4], 10);
    const full = parseInt(parts[5], 10);
    return `${parts[0]} ${parts[1]} ${castling} ${ep} ${isNaN(half) ? 0 : half} ${isNaN(full) ? 1 : full}`;
  }

  function moveUci(m) {
    return squareName(m.from) + squareName(m.to) + (m.promotion || "");
  }

  class ChessGame {
    constructor() {
      this.board = new Array(64).fill(EMPTY);
      this.whiteToMove = true;
      this.castleWK = this.castleWQ = this.castleBK = this.castleBQ = false;
      this.epSquare = -1;
      this.halfmove = 0;
      this.fullmove = 1;
      this.lastMove = null;
      this.history = [];
    }

    static fromFen(fen) {
      const norm = normalizeFen(fen);
      if (!norm) return null;
      const p = norm.split(" ");
      const g = new ChessGame();
      p[0].split("/").forEach((row, i) => {
        const rank = 7 - i;
        let file = 0;
        for (const c of row) {
          if (c >= "1" && c <= "8") file += Number(c);
          else { g.board[rank * 8 + file] = c; file++; }
        }
      });
      g.whiteToMove = p[1] === "w";
      g.castleWK = p[2].includes("K");
      g.castleWQ = p[2].includes("Q");
      g.castleBK = p[2].includes("k");
      g.castleBQ = p[2].includes("q");
      g.epSquare = p[3] === "-" ? -1 : (parseSquare(p[3]) ?? -1);
      g.halfmove = parseInt(p[4], 10) || 0;
      g.fullmove = parseInt(p[5], 10) || 1;
      return g;
    }

    static newGame() { return ChessGame.fromFen(START_FEN); }

    pieceAt(sq) { return this.board[sq] === EMPTY ? null : this.board[sq]; }

    copyState() {
      const g = new ChessGame();
      g.board = this.board.slice();
      g.whiteToMove = this.whiteToMove;
      g.castleWK = this.castleWK; g.castleWQ = this.castleWQ;
      g.castleBK = this.castleBK; g.castleBQ = this.castleBQ;
      g.epSquare = this.epSquare;
      g.halfmove = this.halfmove;
      g.fullmove = this.fullmove;
      return g;
    }

    restoreFrom(s) {
      this.board = s.board.slice();
      this.whiteToMove = s.whiteToMove;
      this.castleWK = s.castleWK; this.castleWQ = s.castleWQ;
      this.castleBK = s.castleBK; this.castleBQ = s.castleBQ;
      this.epSquare = s.epSquare;
      this.halfmove = s.halfmove;
      this.fullmove = s.fullmove;
    }

    toFen() {
      let out = "";
      for (let rank = 7; rank >= 0; rank--) {
        let empty = 0;
        for (let file = 0; file < 8; file++) {
          const c = this.board[rank * 8 + file];
          if (c === EMPTY) empty++;
          else { if (empty) { out += empty; empty = 0; } out += c; }
        }
        if (empty) out += empty;
        if (rank > 0) out += "/";
      }
      let castling = "";
      if (this.castleWK) castling += "K";
      if (this.castleWQ) castling += "Q";
      if (this.castleBK) castling += "k";
      if (this.castleBQ) castling += "q";
      return `${out} ${this.whiteToMove ? "w" : "b"} ${castling || "-"} ${this.epSquare >= 0 ? squareName(this.epSquare) : "-"} ${this.halfmove} ${this.fullmove}`;
    }

    // ---------------------------------------------------------------- attacks

    kingSquare(white) { return this.board.indexOf(white ? "K" : "k"); }

    isInCheck(white = this.whiteToMove) {
      const k = this.kingSquare(white);
      return k >= 0 && this.isAttacked(k, !white);
    }

    isAttacked(sq, byWhite) {
      const b = this.board;
      const f = sq % 8, r = Math.floor(sq / 8);
      const pr = byWhite ? r - 1 : r + 1;
      const pawn = byWhite ? "P" : "p";
      for (const df of [-1, 1]) {
        const pf = f + df;
        if (pf >= 0 && pf < 8 && pr >= 0 && pr < 8 && b[pr * 8 + pf] === pawn) return true;
      }
      const knight = byWhite ? "N" : "n";
      for (const [dx, dy] of KNIGHT) {
        const nf = f + dx, nr = r + dy;
        if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === knight) return true;
      }
      const king = byWhite ? "K" : "k";
      for (const [dx, dy] of KING) {
        const nf = f + dx, nr = r + dy;
        if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === king) return true;
      }
      const queen = byWhite ? "Q" : "q";
      if (this.rayHits(f, r, ROOK_DIRS, byWhite ? "R" : "r", queen)) return true;
      if (this.rayHits(f, r, BISHOP_DIRS, byWhite ? "B" : "b", queen)) return true;
      return false;
    }

    rayHits(f, r, dirs, a, q) {
      for (const [dx, dy] of dirs) {
        let nf = f + dx, nr = r + dy;
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const c = this.board[nr * 8 + nf];
          if (c !== EMPTY) { if (c === a || c === q) return true; break; }
          nf += dx; nr += dy;
        }
      }
      return false;
    }

    // ---------------------------------------------------------------- generation

    isOwn(c, white) { return c !== EMPTY && isUpper(c) === white; }

    pseudoMoves() {
      const moves = [];
      const white = this.whiteToMove;
      for (let sq = 0; sq < 64; sq++) {
        const c = this.board[sq];
        if (!this.isOwn(c, white)) continue;
        const f = sq % 8, r = Math.floor(sq / 8);
        switch (c.toUpperCase()) {
          case "P": this.pawnMoves(moves, sq, f, r, white); break;
          case "N": this.stepMoves(moves, sq, f, r, KNIGHT, white); break;
          case "B": this.slideMoves(moves, sq, f, r, BISHOP_DIRS, white); break;
          case "R": this.slideMoves(moves, sq, f, r, ROOK_DIRS, white); break;
          case "Q":
            this.slideMoves(moves, sq, f, r, ROOK_DIRS, white);
            this.slideMoves(moves, sq, f, r, BISHOP_DIRS, white);
            break;
          case "K":
            this.stepMoves(moves, sq, f, r, KING, white);
            this.castlingMoves(moves, sq, white);
            break;
        }
      }
      return moves;
    }

    pawnMoves(moves, sq, f, r, white) {
      const dir = white ? 1 : -1;
      const startRank = white ? 1 : 6;
      const lastRank = white ? 7 : 0;
      const r1 = r + dir;
      if (r1 < 0 || r1 > 7) return;
      const one = r1 * 8 + f;
      if (this.board[one] === EMPTY) {
        this.addPawnMove(moves, sq, one, r1 === lastRank);
        if (r === startRank) {
          const two = (r + 2 * dir) * 8 + f;
          if (this.board[two] === EMPTY) moves.push({ from: sq, to: two, promotion: null });
        }
      }
      for (const df of [-1, 1]) {
        const nf = f + df;
        if (nf < 0 || nf > 7) continue;
        const t = r1 * 8 + nf;
        const target = this.board[t];
        if ((target !== EMPTY && isUpper(target) !== white) || t === this.epSquare) {
          this.addPawnMove(moves, sq, t, r1 === lastRank);
        }
      }
    }

    addPawnMove(moves, from, to, promotion) {
      if (promotion) for (const p of "qrbn") moves.push({ from, to, promotion: p });
      else moves.push({ from, to, promotion: null });
    }

    stepMoves(moves, sq, f, r, offsets, white) {
      for (const [dx, dy] of offsets) {
        const nf = f + dx, nr = r + dy;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        const t = nr * 8 + nf;
        if (!this.isOwn(this.board[t], white)) moves.push({ from: sq, to: t, promotion: null });
      }
    }

    slideMoves(moves, sq, f, r, dirs, white) {
      for (const [dx, dy] of dirs) {
        let nf = f + dx, nr = r + dy;
        while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
          const t = nr * 8 + nf;
          const c = this.board[t];
          if (c === EMPTY) moves.push({ from: sq, to: t, promotion: null });
          else { if (!this.isOwn(c, white)) moves.push({ from: sq, to: t, promotion: null }); break; }
          nf += dx; nr += dy;
        }
      }
    }

    castlingMoves(moves, sq, white) {
      const b = this.board;
      if (white && sq === 4) {
        if (this.castleWK && b[5] === EMPTY && b[6] === EMPTY && b[7] === "R" &&
          !this.isAttacked(4, false) && !this.isAttacked(5, false) && !this.isAttacked(6, false))
          moves.push({ from: 4, to: 6, promotion: null });
        if (this.castleWQ && b[3] === EMPTY && b[2] === EMPTY && b[1] === EMPTY && b[0] === "R" &&
          !this.isAttacked(4, false) && !this.isAttacked(3, false) && !this.isAttacked(2, false))
          moves.push({ from: 4, to: 2, promotion: null });
      } else if (!white && sq === 60) {
        if (this.castleBK && b[61] === EMPTY && b[62] === EMPTY && b[63] === "r" &&
          !this.isAttacked(60, true) && !this.isAttacked(61, true) && !this.isAttacked(62, true))
          moves.push({ from: 60, to: 62, promotion: null });
        if (this.castleBQ && b[59] === EMPTY && b[58] === EMPTY && b[57] === EMPTY && b[56] === "r" &&
          !this.isAttacked(60, true) && !this.isAttacked(59, true) && !this.isAttacked(58, true))
          moves.push({ from: 60, to: 58, promotion: null });
      }
    }

    legalMoves() {
      const white = this.whiteToMove;
      return this.pseudoMoves().filter((m) => {
        const g = this.copyState();
        g.applyUnchecked(m);
        return !g.isInCheck(white);
      });
    }

    applyUnchecked(m) {
      const b = this.board;
      const piece = b[m.from];
      const white = isUpper(piece);
      const captured = b[m.to];
      const isPawn = piece.toUpperCase() === "P";

      if (isPawn && m.to === this.epSquare && captured === EMPTY && m.from % 8 !== m.to % 8) {
        b[m.to + (white ? -8 : 8)] = EMPTY;
      }
      b[m.to] = m.promotion ? (white ? m.promotion.toUpperCase() : m.promotion.toLowerCase()) : piece;
      b[m.from] = EMPTY;

      if (piece.toUpperCase() === "K" && Math.abs(m.to - m.from) === 2) {
        if (m.to === 6) { b[5] = b[7]; b[7] = EMPTY; }
        else if (m.to === 2) { b[3] = b[0]; b[0] = EMPTY; }
        else if (m.to === 62) { b[61] = b[63]; b[63] = EMPTY; }
        else if (m.to === 58) { b[59] = b[56]; b[56] = EMPTY; }
      }
      if (piece === "K") { this.castleWK = false; this.castleWQ = false; }
      if (piece === "k") { this.castleBK = false; this.castleBQ = false; }
      for (const s of [m.from, m.to]) {
        if (s === 0) this.castleWQ = false;
        else if (s === 7) this.castleWK = false;
        else if (s === 56) this.castleBQ = false;
        else if (s === 63) this.castleBK = false;
      }
      this.epSquare = isPawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1;
      this.halfmove = isPawn || captured !== EMPTY ? 0 : this.halfmove + 1;
      if (!white) this.fullmove++;
      this.whiteToMove = !white;
    }

    // ---------------------------------------------------------------- play API

    play(move) {
      const legal = this.legalMoves().find((m) =>
        m.from === move.from && m.to === move.to && (m.promotion || null) === (move.promotion || null));
      if (!legal) return false;
      this.history.push({ state: this.copyState(), lastMove: this.lastMove });
      this.applyUnchecked(legal);
      this.lastMove = legal;
      return true;
    }

    playUci(uci) {
      if (!uci || uci.length < 4) return false;
      const from = parseSquare(uci.slice(0, 2));
      const to = parseSquare(uci.slice(2, 4));
      if (from === null || to === null) return false;
      const cands = this.legalMoves().filter((m) => m.from === from && m.to === to);
      if (!cands.length) return false;
      const promo = uci[4] ? uci[4].toLowerCase() : null;
      const move = cands.find((m) => m.promotion === promo) || cands.find((m) => m.promotion === "q") || cands[0];
      return this.play(move);
    }

    undo() {
      const snap = this.history.pop();
      if (!snap) return false;
      this.restoreFrom(snap.state);
      this.lastMove = snap.lastMove;
      return true;
    }

    get canUndo() { return this.history.length > 0; }

    // ---------------------------------------------------------------- feda (sacrifice) tespiti

    /** sq karesine `byWhite` tarafından saldıran en ucuz taşın değeri (yoksa null; şah = 0). */
    cheapestAttacker(sq, byWhite) {
      let best = null;
      const g = this.copyState();
      g.whiteToMove = byWhite;
      g.epSquare = -1;
      // Karede saldıranın rakibine ait bir taş varmış gibi say (savunmayı da ölçebilmek için).
      g.board[sq] = byWhite ? "q" : "Q";
      for (const m of g.pseudoMoves()) {
        if (m.to !== sq) continue;
        const v = PIECE_VALUE[g.board[m.from].toUpperCase()];
        const t = g.copyState();
        t.applyUnchecked(m);
        if (t.isInCheck(byWhite)) continue; // yasal olmayan alım sayılmaz
        if (best === null || v < best) best = v;
      }
      return best;
    }

    /** `white` tarafının alınabilecek (asılı) en değerli taşının kaybı (piyon cinsinden, yaklaşık). */
    hangingValue(white) {
      let worst = 0;
      for (let sq = 0; sq < 64; sq++) {
        const c = this.board[sq];
        if (!this.isOwn(c, white) || c.toUpperCase() === "K") continue;
        const v = PIECE_VALUE[c.toUpperCase()];
        const att = this.cheapestAttacker(sq, !white);
        if (att === null) continue;
        const defended = this.cheapestAttacker(sq, white) !== null;
        const loss = defended ? Math.max(0, v - att) : v;
        if (loss > worst) worst = loss;
      }
      return worst;
    }

    /**
     * Hamle bir taş fedası mı? Kazanılan malzemeye göre net olarak tehlikeye atılan değer
     * (piyon cinsinden). 0 = feda yok.
     */
    sacrificeValue(uci) {
      const from = parseSquare(uci.slice(0, 2));
      const to = parseSquare(uci.slice(2, 4));
      if (from === null || to === null) return 0;
      const piece = this.board[from];
      if (piece === EMPTY) return 0;
      const white = isUpper(piece);
      let gain = this.board[to] !== EMPTY ? PIECE_VALUE[this.board[to].toUpperCase()] : 0;
      if (piece.toUpperCase() === "P" && to === this.epSquare && this.board[to] === EMPTY) gain = 1;
      if (uci[4]) gain += PIECE_VALUE[uci[4].toUpperCase()] - 1;
      const before = this.hangingValue(white);
      const after = this.copyState();
      if (!after.playUci(uci)) return 0;
      if (after.legalMoves().length === 0) return 0; // mat/pat: feda değil
      const risk = after.hangingValue(white);
      if (risk <= before) return 0;
      return Math.max(0, risk - gain);
    }

    statusText() {
      const side = this.whiteToMove ? "Beyaz" : "Siyah";
      const noMoves = this.legalMoves().length === 0;
      const check = this.isInCheck();
      if (noMoves && check) return `Şah mat! ${this.whiteToMove ? "Siyah" : "Beyaz"} kazandı`;
      if (noMoves) return "Pat — berabere";
      if (this.halfmove >= 100) return "50 hamle kuralı — berabere";
      if (check) return `${side} oynar — ŞAH!`;
      return `${side} oynar (hamle ${this.fullmove})`;
    }
  }

  /**
   * "Brilliant" (!!) hamle: en iyi hamleye çok yakın (≤ 0,5 piyon), kaybettirmeyen ve en az bir
   * hafif taş değerinde (≥ 2) feda içeren hamle. lines: motorun puanladığı adaylar (iyiden kötüye).
   */
  function findBrilliant(game, lines) {
    if (!lines || !lines.length) return null;
    const key = (c) => (c.mate !== null && c.mate !== undefined ? (c.mate > 0 ? 100000 - c.mate : -100000 - c.mate) : (c.cp ?? 0));
    const best = key(lines[0]);
    for (const c of lines.slice(0, 8)) {
      const k = key(c);
      if (best - k > 50) break;      // en iyiden belirgin kötü
      if (k < -50) break;            // kaybettiren pozisyon
      if (c.mate !== null && c.mate !== undefined && c.mate < 0) break;
      if (game.sacrificeValue(c.uci) >= 2) return c;
    }
    return null;
  }

  const api = { ChessGame, findBrilliant, START_FEN, normalizeFen, parseSquare, squareName, moveUci };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else Object.assign(root, api);
})(typeof window !== "undefined" ? window : globalThis);
