// Reads Grand Quest game logs (the .json files from the "Download log" button, or from simulate.js) and prints what
// happened across all of them: win rates, game length, and how each card does.
// Usage: node analyze/analyze.js <file-or-folder>... [--mode online|vs-ai|ai-vs-ai|hotseat] [--humans]
//                                [--csv cards.csv] [--json summary.json]
// Plain Node, no packages. The same game downloaded by both online players is counted once (same id).
const fs = require('fs'),
  path = require('path');
const args = process.argv.slice(2),
  paths = [],
  opt = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--humans') opt.humans = true;
  else if (/^--(mode|csv|json)$/.test(args[i])) opt[args[i].slice(2)] = args[++i];
  else paths.push(args[i]);
}
if (!paths.length) {
  console.log(
    'Usage: node analyze/analyze.js <file-or-folder>... [--mode M] [--humans] [--csv f] [--json f]'
  );
  process.exit(1);
}
// Every .json / .jsonl file under the given paths.
const files = [];
const walk = p => {
  if (fs.statSync(p).isDirectory()) fs.readdirSync(p).forEach(f => walk(path.join(p, f)));
  else if (/\.jsonl?$/.test(p)) files.push(p);
};
paths.forEach(walk);
const games = new Map();
let bad = 0;
for (const f of files) {
  let txt = fs.readFileSync(f, 'utf8'),
    items = [];
  try {
    items = f.endsWith('.jsonl')
      ? txt
          .split('\n')
          .filter(Boolean)
          .map(l => JSON.parse(l))
      : [].concat(JSON.parse(txt));
  } catch (e) {
    bad++;
    continue;
  }
  for (const r of items) {
    if (!r || r.format !== 'grand-quest-log' || r.winner === null || r.winner === undefined) {
      bad++;
      continue;
    }
    if (opt.mode && r.mode !== opt.mode) continue;
    if (opt.humans && !r.players.some(p => p.control === 'human')) continue;
    games.set(r.id || f + games.size, r);
  }
}
const G = [...games.values()];
if (!G.length) {
  console.log(
    'No finished game logs found' + (bad ? ' (' + bad + ' unreadable or unfinished)' : '') + '.'
  );
  process.exit(0);
}
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + '%' : '-'),
  avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0),
  med = a => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0),
  pad = (v, n, r) => (r ? String(v).padStart(n) : String(v).padEnd(n));
const names = {};
G.forEach(g => Object.assign(names, g.cards || {}));
const out = [],
  say = s => out.push(s);
const finished = G.filter(g => g.conceded === null);
say('GRAND QUEST LOG REPORT');
say(
  'Games: ' +
    G.length +
    ' (' +
    (G.length - finished.length) +
    ' ended by concede)' +
    (bad ? ', ' + bad + ' files skipped' : '')
);
const modes = {};
G.forEach(g => (modes[g.mode] = (modes[g.mode] || 0) + 1));
say(
  'Modes: ' +
    Object.entries(modes)
      .map(e => e[0] + ' ' + e[1])
      .join(', ')
);
const turns = finished.map(g => g.turns);
say(
  'Length (turns, both players): average ' +
    avg(turns).toFixed(1) +
    ', median ' +
    med(turns) +
    ', shortest ' +
    Math.min(...turns) +
    ', longest ' +
    Math.max(...turns)
);
// Win rates
const fw = finished.filter(g => g.first !== null && g.first !== undefined);
say('\nWIN RATES (games not ended by concede)');
say(
  '  Player who went first: ' +
    fw.filter(g => g.winner === g.first).length +
    ' of ' +
    fw.length +
    ' (' +
    pct(fw.filter(g => g.winner === g.first).length, fw.length) +
    ')'
);
say(
  '  Seat 1: ' +
    pct(finished.filter(g => g.winner === 0).length, finished.length) +
    '   Seat 2: ' +
    pct(finished.filter(g => g.winner === 1).length, finished.length)
);
const byCtl = {};
finished.forEach(g =>
  g.players.forEach(p => {
    const k = p.control || '?',
      o = (byCtl[k] = byCtl[k] || { g: 0, w: 0 });
    o.g++;
    if (g.winner === p.seat) o.w++;
  })
);
say(
  '  By player type: ' +
    Object.entries(byCtl)
      .map(([k, o]) => k + ' ' + pct(o.w, o.g) + ' (' + o.g + ')')
      .join(', ')
);
const byDeck = {};
finished.forEach(g =>
  g.players.forEach(p => {
    const o = (byDeck[p.deck] = byDeck[p.deck] || { g: 0, w: 0 });
    o.g++;
    if (g.winner === p.seat) o.w++;
  })
);
say(
  '  By deck: ' +
    Object.entries(byDeck)
      .map(([k, o]) => k + ' ' + pct(o.w, o.g) + ' (' + o.g + ')')
      .join(', ')
);
// Per-game averages
const ct = (g, k) => g.events.filter(e => e.k === k).length;
say('\nPER GAME AVERAGES');
say(
  '  Hire attacks on a Destination: ' +
    avg(G.map(g => ct(g, 'attackDest'))).toFixed(1) +
    '   on a Hire: ' +
    avg(G.map(g => ct(g, 'attackHire'))).toFixed(1)
);
say(
  '  Breaches: ' +
    avg(G.map(g => ct(g, 'breach'))).toFixed(1) +
    '   Hires destroyed: ' +
    avg(G.map(g => ct(g, 'destroyed'))).toFixed(1) +
    '   Recruits: ' +
    avg(G.map(g => ct(g, 'recruit'))).toFixed(1)
);
say(
  '  Final Treasure: winner ' +
    avg(finished.map(g => g.players[g.winner].treasure)).toFixed(1) +
    ', loser ' +
    avg(finished.map(g => g.players[1 - g.winner].treasure)).toFixed(1)
);
const mull = G.flatMap(g => g.events.filter(e => e.k === 'keep' || e.k === 'mulligan'));
if (mull.length)
  say(
    '  Mulligans taken: ' +
      pct(mull.filter(e => e.k === 'mulligan').length, mull.length) +
      ' of opening hands'
  );
// Cards
const cards = {};
const card = no =>
  (cards[no] = cards[no] || {
    rec: 0,
    chg: 0,
    act: 0,
    res: 0,
    atk: 0,
    des: 0,
    pg: 0,
    pw: 0,
    npg: 0,
    npw: 0,
  });
for (const g of finished)
  for (const p of g.players) {
    const mine = g.events.filter(e => e.p === p.seat && e.c),
      played = new Set(
        mine.filter(e => e.k === 'recruit' || e.k === 'activate' || e.k === 'resolve').map(e => e.c)
      ),
      won = g.winner === p.seat,
      inDeck = Object.keys(p.deckList || {}).map(k => k.replace(/^captain:/, ''));
    inDeck.forEach(no => {
      const c = card(no);
      if (played.has(no)) {
        c.pg++;
        if (won) c.pw++;
      } else {
        c.npg++;
        if (won) c.npw++;
      }
    });
  }
for (const g of G)
  for (const e of g.events) {
    if (!e.c) continue;
    const c = card(e.c);
    if (e.k === 'recruit') c.rec++;
    else if (e.k === 'charge') c.chg++;
    else if (e.k === 'activate') c.act++;
    else if (e.k === 'resolve') c.res++;
    else if (e.k === 'attackDest' || e.k === 'attackHire') c.atk++;
    else if (e.k === 'destroyed') c.des++;
  }
const rows = Object.entries(cards).sort((a, b) => b[1].rec + b[1].act - (a[1].rec + a[1].act));
say(
  '\nCARDS (per game; "win% played" = win rate of players in games where they recruited or used it at least once)'
);
say(
  pad('Card', 28) +
    pad('Played', 8, 1) +
    pad('Charged', 9, 1) +
    pad('Effects', 9, 1) +
    pad('Attacks', 9, 1) +
    pad('Destroyed', 11, 1) +
    pad('Win% played', 13, 1) +
    pad('Win% not', 10, 1)
);
const N = G.length;
for (const [no, c] of rows)
  say(
    pad((names[no] || no).slice(0, 26), 28) +
      pad((c.rec / N).toFixed(2), 8, 1) +
      pad((c.chg / N).toFixed(2), 9, 1) +
      pad(((c.act + c.res) / N).toFixed(2), 9, 1) +
      pad((c.atk / N).toFixed(2), 9, 1) +
      pad((c.des / N).toFixed(2), 11, 1) +
      pad(pct(c.pw, c.pg), 13, 1) +
      pad(pct(c.npw, c.npg), 10, 1)
  );
say(
  '\nNote: "Win% played" shows what goes with winning, not what causes it. A card the AI only uses when it is already ahead will look strong.'
);
say(
  'Effects = abilities and actions that went on the stack, counted once when used and once when resolved.'
);
console.log(out.join('\n'));
if (opt.csv) {
  const head =
    'number,name,played_total,played_per_game,charged_total,effects_total,attacks_total,destroyed_total,games_played,wins_when_played,games_not_played,wins_when_not_played';
  fs.writeFileSync(
    opt.csv,
    [head]
      .concat(
        rows.map(([no, c]) =>
          [
            no,
            '"' + (names[no] || '') + '"',
            c.rec,
            (c.rec / N).toFixed(3),
            c.chg,
            c.act + c.res,
            c.atk,
            c.des,
            c.pg,
            c.pw,
            c.npg,
            c.npw,
          ].join(',')
        )
      )
      .join('\n') + '\n'
  );
  console.log('\nWrote ' + opt.csv);
}
if (opt.json) {
  fs.writeFileSync(
    opt.json,
    JSON.stringify(
      {
        games: G.length,
        concede: G.length - finished.length,
        avgTurns: avg(turns),
        cards: Object.fromEntries(
          rows.map(([no, c]) => [no, Object.assign({ name: names[no] || null }, c)])
        ),
      },
      null,
      1
    )
  );
  console.log('Wrote ' + opt.json);
}
