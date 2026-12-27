#!/usr/bin/env node
// Builds src/metadecks.json: the decklists the Sage AI uses to guess which deck you are playing.
//
//   node tools/deckstats.js export decks.ndjson      (needs GQ_DECKS_URL and GQ_ADMIN_TOKEN, see tools/deckstats.js)
//   node tools/metadecks.js decks.ndjson [max]        keeps the `max` most-sent decklists (default 40), weight = times sent
//
// The page never reads the deck database itself: it is admin-only, and the admin token must never be in the page or the repo.
// So the AI uses this snapshot, bundled into the page. The two built-in decks are always known and are not listed here.
// Only card numbers and copy counts are kept: no names, no senders.
const fs = require('fs'),
  path = require('path');
const ROOT = path.join(__dirname, '..');
const GQDeck = require(path.join(ROOT, 'src/decklist.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/cardids.json'), 'utf8'));
const [file, maxArg] = process.argv.slice(2);
if (!file) {
  console.error('usage: node tools/metadecks.js decks.ndjson [max]');
  process.exit(2);
}
const max = Math.max(1, +maxArg || 40);
const rows = fs
  .readFileSync(file, 'utf8')
  .split('\n')
  .filter(Boolean)
  .map(l => JSON.parse(l));
const decks = [];
for (const r of rows) {
  try {
    const d = GQDeck.decode(GQDeck.fromB64(r.b64), CAT.ids);
    decks.push({ w: r.times || 1, captain: d.captain, cards: d.cards });
  } catch (e) {
    console.error('skipped one decklist: ' + e.message);
  }
}
decks.sort((a, b) => b.w - a.w);
const out = {
  format: 'grand-quest-metadecks',
  schema: 1,
  decks: decks.slice(0, max),
};
fs.writeFileSync(path.join(ROOT, 'src/metadecks.json'), JSON.stringify(out) + '\n');
console.log('wrote src/metadecks.json: ' + out.decks.length + ' of ' + decks.length + ' decklists');
