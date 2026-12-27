#!/usr/bin/env node
// Keeps src/cardids.json up to date. It maps every card number in the decks (placeholders too) to a small number
// used by the decklist codec. It only ever ADDS: a number is never reused or removed, or old saved decklists would
// change meaning. Run by tools/ship.js; safe to run any time.
//   node tools/cardids.js           add any new cards, print what was added
//   node tools/cardids.js --check   change nothing, exit 1 if a card is missing
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const ROOT = path.join(__dirname, '..'),
  FILE = path.join(ROOT, 'src', 'cardids.json');
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/engine.js'), 'utf8') + ';this.GQ=GQ', ctx);
const reg = fs.existsSync(FILE)
  ? JSON.parse(fs.readFileSync(FILE, 'utf8'))
  : { next: 1, ids: {}, captains: [], destinations: [] };
reg.destinations = reg.destinations || [];
const added = [];
for (const deck of Object.values(ctx.GQ.DEF.decks))
  for (const c of deck) {
    if (!c.no) continue;
    if (!reg.ids[c.no]) {
      reg.ids[c.no] = reg.next++;
      added.push(c.no);
    }
    if (c.cap && !reg.captains.includes(c.no)) {
      reg.captains.push(c.no);
      if (!added.includes(c.no)) added.push(c.no + ' (captain)');
    }
  }
for (const d of Object.values(ctx.GQ.DEF.destinations || {})) {
  if (!reg.ids[d.no]) {
    reg.ids[d.no] = reg.next++;
    added.push(d.no + ' (destination)');
  }
  if (!reg.destinations.includes(d.no)) {
    reg.destinations.push(d.no);
    if (!added.some(a => a.startsWith(d.no))) added.push(d.no + ' (destination)');
  }
}
if (process.argv.includes('--check')) {
  if (added.length) {
    console.error('cardids.json is missing: ' + added.join(', '));
    process.exit(1);
  }
  process.exit(0);
}
if (added.length) fs.writeFileSync(FILE, JSON.stringify(reg, null, 1) + '\n');
console.log(
  added.length
    ? 'cardids.json: added ' + added.join(', ')
    : 'cardids.json: up to date (' + Object.keys(reg.ids).length + ' cards)'
);
