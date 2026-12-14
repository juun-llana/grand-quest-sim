// Plays N computer-vs-computer games with the engine and saves each one as a game log, so the analysis script has
// data without anyone playing by hand. Usage: node analyze/simulate.js <games> <out-folder> [standard|aggro|smart]
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const N = +process.argv[2] || 100,
  out = process.argv[3] || 'logs',
  lvl = process.argv[4] || 'standard';
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '..', 'src', 'engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const opt =
  lvl === 'aggro'
    ? { aggro: true }
    : lvl === 'smart'
      ? { search: true, K: 8, depth: 3, N: 6 }
      : undefined;
fs.mkdirSync(out, { recursive: true });
let done = 0;
for (let i = 0; i < N; i++) {
  let g = GQ.newGame({ p2Energy: 1, mulligan: true }),
    n = 0;
  g.players[0].name = 'AI 1';
  g.players[1].name = 'AI 2';
  while (g.winner === null && n++ < 8000) {
    const a = GQ.ai(g, 0, opt) || GQ.ai(g, 1, opt);
    if (!a) break;
    g = GQ.act(g, a);
  }
  if (g.winner === null) continue;
  const rec = GQ.record(g, {
    mode: 'ai-vs-ai',
    control: [lvl, lvl],
    endedAt: new Date().toISOString(),
    build: 'simulate',
  });
  fs.writeFileSync(
    path.join(out, 'sim-' + String(i).padStart(5, '0') + '-' + g.gid + '.json'),
    JSON.stringify(rec)
  );
  done++;
}
console.log('Saved ' + done + ' game logs to ' + out);
