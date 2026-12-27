// Rest experiment: node tools/restexp.js N seed COST XMAX [plusStr]  -> hire of COST gets "[On Recruit] rest 1 opposing hire with cost XMAX or less" vs the same hire vanilla (std AI, seats alternate)
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const N = +process.argv[2],
  s0 = +process.argv[3],
  C = +process.argv[4],
  X = +process.argv[5],
  plus = +(process.argv[6] || 0),
  ai = process.argv[7] || 'std';
const NO = { 2: 'ST01-004', 3: 'ST01-005', 4: 'ST01-006' }[C];
const mk = alt => {
  const d = JSON.parse(JSON.stringify(GQ.DEF.decks.mordanis));
  d.forEach(e => {
    if (e.no === NO) {
      e.ab = [];
      delete e.text;
      if (alt) {
        if (X)
          e.ab = [
            {
              id: 'restx',
              kind: 'triggered',
              on: 'recruit',
              who: 'self',
              optional: true,
              targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire', cost: { max: X } } },
              effect: [{ op: 'rest', to: 't1' }],
              text: 'rest',
            },
          ];
        e.str += plus;
      }
    }
  });
  return d;
};
const base = mk(false),
  alt = mk(true),
  o = ai === 'smart' ? { s2: true, K: 6, margin: 0, N: 4 } : undefined;
let w = 0,
  l = 0,
  tn = 0,
  uses = 0,
  g0 = 0;
for (let i = 0; i < N; i++) {
  let t = (s0 * 100003 + i) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const sa = i % 2,
    decks = { mordanis: base, alt };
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
  uses += (g.log || []).filter(x => /Rests$/.test(typeof x === 'string' ? x : x.t || '')).length;
  tn += g.turn;
  g.winner === sa ? w++ : l++;
}
const n = w + l,
  p = w / n,
  z = 1.96,
  d = 1 + (z * z) / n,
  c0 = (p + (z * z) / (2 * n)) / d,
  hw = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
console.log(
  `cost ${C} rest<=${X} +${plus}str: ${w}-${l} ${(100 * p).toFixed(1)}% [${(100 * (c0 - hw)).toFixed(1)}, ${(100 * (c0 + hw)).toFixed(1)}] avg turn ${(tn / n).toFixed(1)} rests/game ${(uses / n).toFixed(2)}`
);
