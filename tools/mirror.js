// Mirror stats: node tools/mirror.js N seed "no:str[/tp],..." -> both seats play the (modified) deck with the Standard AI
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
  );
const deck = JSON.parse(JSON.stringify(GQ.DEF.decks.mordanis));
deck.forEach(e => {
  if (ch[e.no]) {
    const [a, b] = ch[e.no].split('/');
    e.str = +a;
    if (b) e.tp = +b;
  }
});
const S = { n: 0, w0: 0, turns: [], rec: {}, tp: {}, atk: {}, tpTot: 0, close: 0, hi: 0 };
for (let i = 0; i < N; i++) {
  let t = (s0 * 100003 + i) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  let g = GQ.newGame({ p2Energy: 1, mulligan: true, decks: { mordanis: deck } }),
    n = 0;
  while (g.winner === null && n++ < 8000) {
    const c = g.cur,
      a = GQ.ai(g, c) || GQ.ai(g, 1 - c);
    if (!a) break;
    let cost = null,
      tr0 = null;
    if (a.t === 'recruit' || a.t === 'attackDest') {
      const f = GQ.find(g, a.id);
      if (f) {
        cost = f.c.cost;
        tr0 = g.players[g.cur].treasure;
      }
    }
    const who = g.cur;
    g = GQ.act(g, a);
    if (cost !== null) {
      const k = cost >= 5 ? '5+' : String(cost);
      if (a.t === 'recruit') S.rec[k] = (S.rec[k] || 0) + 1;
      else {
        S.atk[k] = (S.atk[k] || 0) + 1;
        const d = g.players[who].treasure - tr0;
        if (d > 0) {
          S.tp[k] = (S.tp[k] || 0) + d;
          S.tpTot += d;
        }
      }
    }
  }
  if (g.winner === null) continue;
  S.n++;
  if (g.winner === 0) S.w0++;
  S.turns.push(g.turn);
  const lo = Math.min(g.players[0].treasure, g.players[1].treasure);
  if (lo >= g.cfg.threshold * 0.75) S.close++;
}
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const ks = ['1', '2', '3', '4', '5+'];
console.log(
  JSON.stringify({
    games: S.n,
    seat0: +((100 * S.w0) / S.n).toFixed(1),
    turns: +avg(S.turns).toFixed(1),
    close: +((100 * S.close) / S.n).toFixed(1),
    recruitsPerGame: Object.fromEntries(ks.map(k => [k, +((S.rec[k] || 0) / S.n).toFixed(2)])),
    tpShareByAttackerCost: Object.fromEntries(
      ks.map(k => [k, +((100 * (S.tp[k] || 0)) / S.tpTot).toFixed(1)])
    ),
  })
);
