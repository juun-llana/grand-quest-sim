// Plays games and reports every Fortification play with what it did: node tools/fortwatch.js N seed [std|smart]
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const N = +process.argv[2] || 100,
  s0 = +process.argv[3] || 1,
  lv = process.argv[4] || 'std';
const o = lv === 'smart' ? { s2: true, K: 6, margin: 0, N: 4 } : undefined;
const out = [];
let plays = 0,
  games = 0;
for (let i = 0; i < N; i++) {
  let t = (s0 * 100003 + i) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  let g = GQ.newGame({ p2Energy: 1, mulligan: true }),
    n = 0;
  games++;
  const mine = [];
  while (g.winner === null && n++ < 8000) {
    const c = g.cur,
      a = GQ.ai(g, c, o) || GQ.ai(g, 1 - c);
    if (!a) break;
    let rec = null;
    if (a.t === 'activate' && a.ab === 'play') {
      const f = GQ.tryFind(g, a.id);
      if (f && f.c.name === 'Fortification') {
        const tf = GQ.tryFind(g, a.targets.t1);
        rec = {
          game: i,
          turn: g.turn,
          seat: c,
          target: tf.c.name,
          str: GQ.st(tf.c),
          l0: g.log.length,
          dest: g.players[c].dest.cur,
          tre: g.players.map(p => p.treasure),
          hand: g.players[c].hand.length,
        };
      }
    }
    g = GQ.act(g, a);
    if (rec) {
      rec.l1 = g.log.length;
      mine.push(rec);
      plays++;
    }
  }
  for (const r of mine) {
    const lines = g.log.slice(r.l0, r.l1 + 14),
      later = g.log.slice(r.l1, r.l1 + 120);
    r.effects = lines
      .filter(
        l =>
          /\[resolve\]|destroyed|draws|Recover|recovers|Strength/.test(l) &&
          !/Fortification/.test(l.split(':')[0] || '')
      )
      .map(l => l.replace(/^T\d+ Player \d: /, '').trim())
      .slice(0, 8);
    r.blocked = later
      .filter(
        l =>
          /blocks;/.test(l) && l.includes(r.target) && !l.includes('Player ' + (r.seat + 1) + ':')
      )
      .slice(0, 2)
      .map(l => l.replace(/^T\d+ Player \d: /, '').trim());
    r.winner = g.winner;
    r.final = g.players.map(p => p.treasure);
    r.turns = g.turn;
    out.push(r);
  }
}
console.log(
  JSON.stringify({
    games,
    plays,
    kills: out.filter(r => r.effects.some(e => /destroyed/.test(e))).length,
    blocks: out.filter(r => r.blocked.length).length,
  })
);
fs.writeFileSync('/tmp/fort.json', JSON.stringify(out));
