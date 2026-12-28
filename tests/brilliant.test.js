// node tests/brilliant.test.js — feda tespiti ve brilliant seçimi
const assert = require("assert");
const { ChessGame, findBrilliant } = require("../web/game.js");

const g = (fen) => ChessGame.fromFen(fen);

// 1) Normal gelişim hamlesi feda değildir
assert.strictEqual(g("rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1").sacrificeValue("g8f6"), 0);

// 2) Vezir korunmasız kareye: piyonun aldığı yere gider -> büyük feda
assert.ok(g("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2").sacrificeValue("d1g4") === 0, "Vg4 alınamaz");
assert.ok(g("rnbqkbnr/ppp2ppp/8/3pp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3").sacrificeValue("d1h5") === 0);
const qSac = g("rnbqkbnr/ppp2ppp/8/3pp3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3").sacrificeValue("d1g4");
assert.ok(qSac >= 8, "Vg4 Fc8 tarafından alınır: " + qSac);

// 3) Korunan taşı alma (değiş tokuş) feda değildir: Fxf7+ ama f7'yi şah korur, fil 3 > piyon 1 → feda 2
const greek = g("r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4");
assert.ok(greek.sacrificeValue("c4f7") >= 2, "Fxf7+ fil fedası");
assert.strictEqual(greek.sacrificeValue("e1g1"), 0, "rok feda değil");

// 4) Korunan kareye gitmek (ör. at, piyonla korunan) — rakip piyon alırsa piyon geri alır: N(3)-P(1)=2 feda sayılır
// Ama hiç saldırılmayan kareye gitmek feda değil
assert.strictEqual(g("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1").sacrificeValue("g1f3"), 0);

// 5) findBrilliant: yakın skorlu feda seçilir, kötü skorlu feda seçilmez
const lines = [
  { uci: "c4f7", cp: 60, mate: null },
  { uci: "e1g1", cp: 40, mate: null },
];
assert.strictEqual(findBrilliant(greek, lines).uci, "c4f7");
assert.strictEqual(findBrilliant(greek, [{ uci: "e1g1", cp: 60, mate: null }, { uci: "c4f7", cp: -80, mate: null }]), null);
assert.strictEqual(findBrilliant(greek, [{ uci: "e1g1", cp: 300, mate: null }, { uci: "c4f7", cp: 200, mate: null }]), null);
console.log("OK  brilliant testleri geçti");
