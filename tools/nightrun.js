// Long run (Smart AI by default; 6th argument std = Standard AI) with checkpoints: node tools/nightrun.js MATCHUP TARGET SECONDS [OUTDIR]
// MATCHUP = cm (ciradyn vs mordanis) | mm (mordanis mirror) | cc (ciradyn mirror). Appends one JSON line per game to OUTDIR/MATCHUP.jsonl and resumes from the lines already there.
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const M = { cm: ['ciradyn', 'mordanis'], mm: ['mordanis', 'mordanis'], cc: ['ciradyn', 'ciradyn'] };
const [mu, target, secs, dir, lvl] = [
  process.argv[2],
  +process.argv[3],
  +process.argv[4],
  process.argv[5] || '/home/claude/night',
  process.argv[6] || 'smart',
];
const [DA, DB] = M[mu];
const file = path.join(dir, mu + '.jsonl');
const done = fs.existsSync(file)
  ? fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length
  : 0;
const o = lvl === 'std' ? undefined : { s2: true, K: 6, margin: 0, N: 4 };
const stop = Date.now() + secs * 1000;
const names = {}; // card name -> deck colour tag, to attribute log lines
for (const d of new Set([DA, DB])) for (const e of GQ.DEF.decks[d]) if (e.name) names[e.name] = 1;
for (let i = done; i < target && Date.now() < stop; i++) {
  let t = ((700 + i) * 100003) >>> 0;
  Math.random = () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const sa = i % 2,
    sel = sa === 0 ? [DA, DB] : [DB, DA];
  let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: sel }),
    n = 0;
  while (g.winner === null && n++ < 8000) {
    const c = g.cur;
    const a = GQ.ai(g, c, o) || GQ.ai(g, 1 - c);
    if (!a) break;
    g = GQ.act(g, a);
  }
  // card usage per seat from the log: recruited X / [activate] X / X attacks (prefix = the acting player)
  const use = [{}, {}],
    att = [{}, {}];
  for (const l of g.log) {
    const m = /^T\d+ Player (\d): (.*)$/.exec(typeof l === 'string' ? l : '');
    if (!m) continue;
    const p = +m[1] - 1,
      tx = m[2];
    let r;
    if ((r = /^recruited (.+?)( \(|$)/.exec(tx))) use[p][r[1]] = (use[p][r[1]] || 0) + 1;
    else if ((r = /^\[activate\] (.+?)(:|$)/.exec(tx)))
      use[p]['@' + r[1]] = (use[p]['@' + r[1]] || 0) + 1;
    else if ((r = /^(.+?) attacks /.exec(tx)) && names[r[1]])
      att[p][r[1]] = (att[p][r[1]] || 0) + 1;
  }
  const rec = {
    i,
    mu,
    sel,
    first: 0,
    winner: g.winner,
    turn: g.turn,
    unfinished: g.winner === null,
    tp: g.players.map(p => p.treasure),
    dest: g.players.map(p => p.dest.cur),
    use,
    att,
  };
  fs.appendFileSync(file, JSON.stringify(rec) + '\n');
}
console.log(
  mu,
  'lines',
  fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).length,
  '/',
  target
);
