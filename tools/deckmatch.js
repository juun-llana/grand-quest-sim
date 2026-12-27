// Deck vs deck: node tools/deckmatch.js N seed DECK_A DECK_B [std|smart|aggro]  (decks: mordanis | ciradyn). Seats alternate; same AI on both sides.
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const [N, s0, DA, DB, ai] = [
  +process.argv[2] || 100,
  +process.argv[3] || 1,
  process.argv[4] || 'ciradyn',
  process.argv[5] || 'mordanis',
  process.argv[6] || 'std',
];
const o =
  ai === 'smart'
    ? { s2: true, K: 6, margin: 0, N: 4 }
    : ai === 'aggro'
      ? { aggro: true }
      : undefined;
let w = 0,
  l = 0,
  tn = 0,
  un = 0,
  cw = [0, 0];
for (let i = 0; i < N; i++) {
  let t = (s0 * 100003 + i) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const sa = i % 2;
  let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: sa === 0 ? [DA, DB] : [DB, DA] }),
    n = 0;
  while (g.winner === null && n++ < 8000) {
    const c = g.cur;
    const a = GQ.ai(g, c, o) || GQ.ai(g, 1 - c);
    if (!a) break;
    g = GQ.act(g, a);
  }
  if (g.winner === null) {
    un++;
    continue;
  }
  tn += g.turn;
  g.winner === sa ? w++ : l++;
  cw[g.winner]++;
}
const n = w + l,
  p = w / n,
  z = 1.96,
  d = 1 + (z * z) / n,
  c0 = (p + (z * z) / (2 * n)) / d,
  hw = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
console.log(
  `${DA} vs ${DB} (${ai}): ${DA} wins ${w}-${l} ${(100 * p).toFixed(1)}% [${(100 * (c0 - hw)).toFixed(1)}, ${(100 * (c0 + hw)).toFixed(1)}] avg turn ${(tn / n).toFixed(1)} first-player wins ${((100 * cw[0]) / n).toFixed(1)}% unfinished ${un}`
);
