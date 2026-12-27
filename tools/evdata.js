// Training data for the position scorer: node tools/evdata.js MATCHUP GAMES OUTFILE [SEEDBASE] [smart]
// Plays Standard-vs-Standard games and writes one JSON line per game: { w: winner seat, s: [ [features seen by the player to move, seat, turn] ... ] }.
// One snapshot per turn, cut at the first main-phase state of the turn (the same moment the AI scores a position).
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const M = { cm: ['ciradyn', 'mordanis'], mm: ['mordanis', 'mordanis'], cc: ['ciradyn', 'ciradyn'] };
const [mu, N, out, base] = [
  process.argv[2],
  +process.argv[3],
  process.argv[4],
  +(process.argv[5] || 90000),
];
const [DA, DB] = M[mu];
const o = process.argv[6] === 'smart' ? { s2: true, K: 4, margin: 0, N: 4 } : undefined;
const lines = [];
for (let i = 0; i < N; i++) {
  let t = ((base + i) * 100003) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const sel = i % 2 === 0 ? [DA, DB] : [DB, DA];
  let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: sel }),
    n = 0,
    last = -1;
  const snaps = [];
  while (g.winner === null && n++ < 8000) {
    if (g.phase === 'main' && g.turn !== last) {
      last = g.turn;
      snaps.push([GQ.featOf(g, g.cur).map(x => +x.toFixed(4)), g.cur, g.turn]);
    }
    const c = g.cur;
    const a = GQ.ai(g, c, o) || GQ.ai(g, 1 - c, o);
    if (!a) break;
    g = GQ.act(g, a);
  }
  if (g.winner === null) continue;
  lines.push(JSON.stringify({ w: g.winner, s: snaps }));
}
fs.writeFileSync(out, lines.join('\n') + '\n');
console.log(mu, lines.length, 'games ->', out);
