// node tests/perft.test.js  — kural motorunun bilinen perft değerleriyle doğrulanması
const assert = require("assert");
const { ChessGame, normalizeFen } = require("../web/game.js");

function perft(g, depth) {
  const moves = g.legalMoves();
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) {
    assert(g.play(m));
    n += perft(g, depth - 1);
    assert(g.undo());
  }
  return n;
}

const cases = [
  ["rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", 4, 197281],
  ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
  ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 5, 674624],
  ["r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1", 3, 9467],
  ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62379],
];
for (const [fen, d, expected] of cases) {
  const g = ChessGame.fromFen(fen);
  const t = Date.now();
  const n = perft(g, d);
  assert.strictEqual(n, expected, fen);
  assert.strictEqual(g.toFen(), normalizeFen(fen));
  console.log(`OK  perft(${d}) = ${n}  (${Date.now() - t} ms)  ${fen}`);
}
const g = ChessGame.newGame();
["f2f3", "e7e5", "g2g4", "d8h4"].forEach((u) => assert(g.playUci(u)));
assert.strictEqual(g.legalMoves().length, 0);
assert(g.statusText().startsWith("Şah mat"));
console.log("OK  mat tespiti:", g.statusText());
