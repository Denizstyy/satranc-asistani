/*
 * Tarayıcıda çalışan Stockfish (WASM, Web Worker) için UCI sarmalayıcı.
 * Android'deki StockfishEngine.kt ile aynı mantık: MultiPV ile tüm hamleleri puanlar,
 * en iyi / orta / en kötü hamleyi döndürür.
 */
(function (root) {
  "use strict";

  const MAX_MULTIPV = 256;

  function sortKey(c) {
    if (c.mate !== null) return c.mate > 0 ? 1e6 - c.mate : -1e6 - c.mate;
    return c.cp ?? 0;
  }

  function scoreText(c) {
    if (c.mate !== null) return `M${c.mate}`;
    const v = (c.cp ?? 0) / 100;
    return (v >= 0 ? "+" : "") + v.toFixed(2);
  }

  function parseInfo(line) {
    if (!line.includes(" pv ") || line.includes("lowerbound") || line.includes("upperbound")) return null;
    const t = line.trim().split(/\s+/);
    let depth = 0, multipv = 1, cp = null, mate = null, pv = [];
    for (let i = 1; i < t.length;) {
      switch (t[i]) {
        case "depth": depth = parseInt(t[i + 1], 10) || 0; i += 2; break;
        case "multipv": multipv = parseInt(t[i + 1], 10) || 1; i += 2; break;
        case "score":
          if (t[i + 1] === "cp") cp = parseInt(t[i + 2], 10);
          else if (t[i + 1] === "mate") mate = parseInt(t[i + 2], 10);
          i += 3; break;
        case "pv": pv = t.slice(i + 1); i = t.length; break;
        default: i++;
      }
    }
    if (!pv.length || (cp === null && mate === null)) return null;
    return { multipv, uci: pv[0], cp: isNaN(cp) ? null : cp, mate: isNaN(mate) ? null : mate, depth, pv };
  }

  class Engine {
    constructor(url, wasmUrls) {
      this.url = url;
      this.wasmUrls = wasmUrls && wasmUrls.length ? wasmUrls : [null];
      this.worker = null;
      this.handlers = new Set();
      this.chain = Promise.resolve();
      this.requestId = 0;
      this.searching = false;
      this.ready = null;
    }

    /**
     * Motoru başlatır. wasmUrls sırayla denenir (ör. önce CDN, sonra yedek CDN);
     * biri yüklenemezse sonrakine geçilir.
     */
    start() {
      if (this.ready) return this.ready;
      this.ready = (async () => {
        let lastErr = null;
        for (const wasm of this.wasmUrls) {
          try {
            await this.boot(wasm);
            return;
          } catch (e) {
            lastErr = e;
            this.terminate();
          }
        }
        throw lastErr || new Error("motor yüklenemedi");
      })();
      this.ready.catch(() => { this.ready = null; });
      return this.ready;
    }

    boot(wasmUrl) {
      const src = wasmUrl ? `${this.url}#${encodeURIComponent(wasmUrl)}` : this.url;
      this.worker = new Worker(src);
      this.worker.onmessage = (e) => {
        const line = typeof e.data === "string" ? e.data : String(e.data);
        for (const h of Array.from(this.handlers)) h(line);
      };
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("motor zaman aşımı")), 25000);
        this.worker.onerror = (e) => {
          clearTimeout(timer);
          reject(new Error(e && e.message ? e.message : "çalışan (worker) hatası"));
        };
        (async () => {
          this.send("uci");
          await this.waitFor((l) => l === "uciok");
          this.send("setoption name Hash value 32");
          this.send("isready");
          await this.waitFor((l) => l === "readyok");
          clearTimeout(timer);
          this.worker.onerror = (e) => {
            if (this.onError) this.onError(e && e.message ? e.message : "çalışan (worker) hatası");
          };
          resolve();
        })();
      });
    }

    terminate() {
      if (this.worker) this.worker.terminate();
      this.worker = null;
      this.handlers.clear();
      this.searching = false;
    }

    send(cmd) { this.worker.postMessage(cmd); }

    waitFor(pred, onLine) {
      return new Promise((resolve) => {
        const h = (line) => {
          if (onLine) onLine(line);
          if (pred(line)) { this.handlers.delete(h); resolve(line); }
        };
        this.handlers.add(h);
      });
    }

    /** Devam eden aramayı durdurur (sonuç atılır). */
    stop() {
      this.requestId++;
      if (this.searching) this.send("stop");
    }

    /**
     * @returns {Promise<object|null>} öneri; pozisyonda hamle yoksa veya istek eskidiyse null.
     * onProgress(depth) her yeni derinlikte çağrılır.
     */
    analyze(fen, { depth = 14, movetime = 4000, multipv = MAX_MULTIPV, onProgress } = {}) {
      const id = ++this.requestId;
      if (this.searching) this.send("stop");
      const run = async () => {
        await this.start();
        if (id !== this.requestId) return null;
        this.send(`setoption name MultiPV value ${multipv}`);
        this.send(`position fen ${fen}`);
        this.send("isready");
        await this.waitFor((l) => l === "readyok");
        if (id !== this.requestId) return null;

        const lines = new Map();
        let lastDepth = 0;
        this.searching = true;
        this.send(`go depth ${depth} movetime ${movetime}`);
        const best = await this.waitFor(
          (l) => l.startsWith("bestmove"),
          (l) => {
            if (!l.startsWith("info ")) return;
            const c = parseInfo(l);
            if (!c) return;
            lines.set(c.multipv, c);
            if (c.depth > lastDepth) { lastDepth = c.depth; if (onProgress && id === this.requestId) onProgress(c.depth); }
          }
        );
        this.searching = false;
        if (id !== this.requestId) return null;

        const bm = best.trim().split(/\s+/)[1];
        if (!bm || bm === "(none)") return null;
        const sorted = Array.from(lines.values()).sort((a, b) => sortKey(b) - sortKey(a));
        if (!sorted.length) {
          const only = { multipv: 1, uci: bm, cp: null, mate: null, depth: 0, pv: [bm] };
          return { fen, best: only, middle: null, worst: null, total: 1 };
        }
        return {
          fen,
          best: sorted[0],
          middle: sorted.length >= 3 ? sorted[Math.floor(sorted.length / 2)] : null,
          worst: sorted.length >= 2 ? sorted[sorted.length - 1] : null,
          total: sorted.length,
          lines: sorted,
        };
      };
      const p = this.chain.then(run, run);
      this.chain = p.catch(() => null);
      return p;
    }
  }

  Object.assign(root, { Engine, scoreText });
})(window);
