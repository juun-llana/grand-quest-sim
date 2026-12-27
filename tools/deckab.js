// Deck A/B: node tools/deckab.js N seed "no:str,no:str" [ai]  -> variant deck vs today's deck, same AI, seats alternate
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const N = +process.argv[2],
  s0 = +process.argv[3],
  ch = Object.fromEntries(
    (process.argv[4] || '')
      .split(',')
      .filter(Boolean)
      .map(x => x.split(':'))
  ),
  ai = process.argv[5] || 'std';
const base = JSON.parse(JSON.stringify(GQ.DEF.decks.mordanis)),
  alt = JSON.parse(JSON.stringify(base));
alt.forEach(e => {
  if (ch[e.no]) {
    const [a, b] = ch[e.no].split('/');
    e.str = +a;
    if (b) e.tp = +b;
  }
});
const o = ai === 'smart' ? { s2: true, K: 6, margin: 0, N: 4 } : undefined;
let w = 0,
  l = 0,
  tn = 0,
  sw = [0, 0],
  big = 0;
for (let i = 0; i < N; i++) {
  let t = (s0 * 100003 + i) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const sa = i % 2;
  const decks = { mordanis: base, alt };
  let g = GQ.newGame({
      p2Energy: 1,
      mulligan: true,
      decks,
      deckSel: sa === 0 ? ['alt', 'mordanis'] : ['mordanis', 'alt'],
    }),
    n = 0;
  while (g.winner === null && n++ < 8000) {
    const c = g.cur;
    const a = GQ.ai(g, c, o) || GQ.ai(g, 1 - c);
    if (!a) break;
    g = GQ.act(g, a);
  }
  if (g.winner === null) continue;
  tn += g.turn;
  sw[g.winner]++;
  g.winner === sa ? w++ : l++;
}
const n = w + l,
  p = w / n,
  z = 1.96,
  d = 1 + (z * z) / n,
  c0 = (p + (z * z) / (2 * n)) / d,
  hw = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
console.log(
  `variant ${JSON.stringify(ch)}: ${w}-${l} ${(100 * p).toFixed(1)}% [${(100 * (c0 - hw)).toFixed(1)}, ${(100 * (c0 + hw)).toFixed(1)}] avg turn ${(tn / n).toFixed(1)} first-player wins ${((100 * sw[0]) / n).toFixed(1)}%`
);
