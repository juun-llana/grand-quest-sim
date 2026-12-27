#!/usr/bin/env node
// Admin tool for the decklist store. Needs two environment variables (never put them in a file in the repo):
//   GQ_DECKS_URL=https://gq-decks.<name>.workers.dev      GQ_ADMIN_TOKEN=<the ADMIN_TOKEN secret>
//   node tools/deckstats.js stats                 totals, by source, by Captain, most played cards
//   node tools/deckstats.js pair ST02-001 ST01-019  the card scores (copies / (decks x 4)) for a Captain and Destination
//   node tools/deckstats.js card ST02-002         how many decks play a card, average copies, cards played with it
//   node tools/deckstats.js deck <id>             one decklist, with card numbers
//   node tools/deckstats.js export decks.ndjson   download every decklist (one line each) for offline work
//   node tools/deckstats.js analyze decks.ndjson  offline analysis of an export: card use, pairs, colour mix, Captains
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..');
const GQDeck = require(path.join(ROOT, 'src/decklist.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/cardids.json'), 'utf8'));
const [cmd, arg] = process.argv.slice(2);

async function api(p) {
  const base = (process.env.GQ_DECKS_URL || '').replace(/\/+$/, ''),
    tok = process.env.GQ_ADMIN_TOKEN;
  if (!base || !tok) {
    console.error('Set GQ_DECKS_URL and GQ_ADMIN_TOKEN first (see the top of this file).');
    process.exit(2);
  }
  const r = await fetch(base + p, { headers: { authorization: 'Bearer ' + tok } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    console.error('The store said ' + r.status + ': ' + (j.error || ''));
    process.exit(1);
  }
  return j;
}
const when = t => (t ? new Date(t).toISOString().slice(0, 16).replace('T', ' ') : '-');
const table = (rows, cols) =>
  rows.forEach(r => console.log('  ' + cols.map(([k, w]) => String(r[k]).padEnd(w)).join(' ')));

// Offline analysis of an export: rows of { b64, times, source }. Every sent deck counts, so a deck sent 5 times weighs 5.
function analyze(rows) {
  const ctx = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(ROOT, 'src/engine.js'), 'utf8') + ';this.GQ=GQ',
    ctx
  );
  const info = no => ctx.GQ.CARD[no] || {};
  const decks = rows.map(r => ({
    ...GQDeck.decode(GQDeck.fromB64(r.b64), CAT.ids),
    w: r.times || 1,
    source: r.source,
  }));
  const W = decks.reduce((a, d) => a + d.w, 0);
  console.log(decks.length + ' different decklists, ' + W + ' sent');
  const cap = {},
    card = {},
    pair = {},
    col = {};
  for (const d of decks) {
    cap[d.captain] = (cap[d.captain] || 0) + d.w;
    const nos = Object.keys(d.cards);
    for (const no of nos) {
      const c = (card[no] = card[no] || { decks: 0, w: 0, copies: 0 });
      c.decks++;
      c.w += d.w;
      c.copies += d.cards[no] * d.w;
    }
    for (let i = 0; i < nos.length; i++)
      for (let j = i + 1; j < nos.length; j++) {
        const k = [nos[i], nos[j]].sort().join(' + ');
        pair[k] = (pair[k] || 0) + d.w;
      }
    const mix = {};
    for (const no of nos) {
      const cl = info(no).col || (/^PH-/.test(no) ? 'placeholder' : 'none');
      mix[cl] = (mix[cl] || 0) + d.cards[no];
    }
    const key = Object.keys(mix)
      .sort()
      .map(k => k + ':' + mix[k])
      .join(' ');
    col[key] = (col[key] || 0) + d.w;
  }
  console.log('\nCaptains');
  table(
    Object.entries(cap)
      .sort((a, b) => b[1] - a[1])
      .map(([no, n]) => ({ no, name: info(no).name || '', n })),
    [
      ['no', 10],
      ['name', 28],
      ['n', 6],
    ]
  );
  console.log('\nMost played cards (by decklists sent; "avg" is copies per deck that plays it)');
  table(
    Object.entries(card)
      .sort((a, b) => b[1].w - a[1].w)
      .slice(0, 25)
      .map(([no, c]) => ({
        no,
        name: (info(no).name || '').slice(0, 26),
        sent: c.w,
        share: Math.round((100 * c.w) / W) + '%',
        avg: (c.copies / c.w).toFixed(1),
      })),
    [
      ['no', 10],
      ['name', 28],
      ['sent', 6],
      ['share', 6],
      ['avg', 5],
    ]
  );
  console.log('\nCards played together most');
  table(
    Object.entries(pair)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([k, n]) => ({ k, n })),
    [
      ['k', 26],
      ['n', 6],
    ]
  );
  console.log('\nColour mix of the decks (cards by colour)');
  table(
    Object.entries(col)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([k, n]) => ({ k, n })),
    [
      ['k', 44],
      ['n', 6],
    ]
  );
}

(async () => {
  if (cmd === 'stats') {
    const s = await api('/admin/stats');
    console.log(
      s.decks +
        ' different decklists, ' +
        s.sent +
        ' sent, first ' +
        when(s.first) +
        ', last ' +
        when(s.last)
    );
    console.log('\nBy source');
    table(s.bySource, [
      ['source', 10],
      ['decks', 6],
      ['sent', 6],
    ]);
    console.log('\nBy Captain');
    table(s.byCaptain, [
      ['captain', 10],
      ['decks', 6],
      ['sent', 6],
    ]);
    console.log('\nBy Captain + Destination');
    table(
      s.byPair.map(r => ({ ...r, destination: r.destination || 'none' })),
      [
        ['captain', 10],
        ['destination', 16],
        ['decks', 6],
        ['sent', 6],
      ]
    );
    console.log('\nMost played cards');
    table(s.topCards, [
      ['card', 10],
      ['decks', 6],
      ['copies', 7],
      ['sent', 6],
    ]);
  } else if (cmd === 'pair' && arg && process.argv[4]) {
    const p = await api(
      '/admin/pair/' + encodeURIComponent(arg) + '/' + encodeURIComponent(process.argv[4])
    );
    console.log(
      p.captain + ' + ' + p.destination + ': ' + p.decks + ' different decks, ' + p.sent + ' sent'
    );
    console.log('\nCard score = copies / (decks x 4)');
    table(
      p.cards.map(c => ({ ...c, score: c.score.toFixed(3) })),
      [
        ['card', 12],
        ['score', 7],
        ['copies', 7],
        ['decks', 6],
      ]
    );
  } else if (cmd === 'card' && arg) {
    const c = await api('/admin/card/' + encodeURIComponent(arg));
    console.log(
      c.card +
        ': in ' +
        c.decks +
        ' decklists, ' +
        c.sent +
        ' sent, ' +
        Number(c.avgCopies).toFixed(1) +
        ' copies on average'
    );
    console.log('\nPlayed with');
    table(c.playedWith, [
      ['card', 10],
      ['decks', 6],
    ]);
  } else if (cmd === 'deck' && arg) {
    console.log(JSON.stringify(await api('/admin/deck/' + encodeURIComponent(arg)), null, 1));
  } else if (cmd === 'export' && arg) {
    const out = fs.createWriteStream(arg);
    let after = 0,
      n = 0;
    for (;;) {
      const j = await api('/admin/export?limit=1000&after=' + after);
      for (const r of j.rows) {
        out.write(JSON.stringify(r) + '\n');
        n++;
      }
      if (j.next === null) break;
      after = j.next;
    }
    out.end();
    console.log('wrote ' + n + ' decklists to ' + arg);
  } else if (cmd === 'analyze' && arg) {
    analyze(
      fs
        .readFileSync(arg, 'utf8')
        .split('\n')
        .filter(Boolean)
        .map(l => JSON.parse(l))
    );
  } else {
    console.log(
      fs
        .readFileSync(__filename, 'utf8')
        .split('\n')
        .slice(1, 12)
        .map(l => l.replace(/^\/\/ ?/, ''))
        .join('\n')
    );
  }
})();
