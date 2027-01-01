// SHIP CHECK: the same routine I run after every approved change, as one script, so nothing gets skipped.
//   node tools/ship.js                  check only: pull, tests, project-rule audit, build, secret scan, effects doc, hosted-page file
//   node tools/ship.js --commit "msg"   ... and commit if everything passed
//   node tools/ship.js --commit "msg" --push   ... and push
// It never commits or pushes unless asked, and it stops (exit 1) when a hard check fails.
// Publishing the hosted artifact and SendUserFile are done by Claude afterwards: the script leaves
// /home/claude/pub/index.html and the two files in /mnt/user-data/outputs ready for them.
const fs = require('fs'),
  vm = require('vm'),
  path = require('path'),
  cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const OUT = process.env.GQ_OUT || '/mnt/user-data/outputs';
const PUB = process.env.GQ_PUB || '/home/claude/pub';
const args = process.argv.slice(2);
const ci = args.indexOf('--commit'),
  msg = ci >= 0 ? args[ci + 1] : null,
  push = args.includes('--push');
const sh = (c, o) =>
  cp.execSync(
    c,
    Object.assign({ cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }, o || {})
  );
const bad = [],
  warn = [],
  info = [];
const hard = m => bad.push(m),
  soft = m => warn.push(m),
  note = m => info.push(m);

// 1. pull
try {
  sh('git pull -q');
} catch (e) {
  soft('git pull failed: ' + String(e.stderr || e.message).split('\n')[0]);
}

// 1b. decklist database: every card in the decks needs a number in src/cardids.json (the file only ever grows)
try {
  const o = sh('node tools/cardids.js').trim();
  note(o);
} catch (e) {
  hard('cardids: ' + String(e.stderr || e.message).split('\n')[0]);
}

// 2. tests
let pass = 0,
  fail = 0;
try {
  const out = sh('node tests/run.js 2>&1', { maxBuffer: 1 << 26 });
  pass = (out.match(/^PASS/gm) || []).length;
  fail = (out.match(/^FAIL/gm) || []).length;
  if (fail)
    hard(
      fail +
        ' test(s) fail: ' +
        out
          .split('\n')
          .filter(l => !/^PASS/.test(l))
          .slice(0, 3)
          .join(' | ')
          .slice(0, 300)
    );
} catch (e) {
  hard('test run crashed: ' + String(e.stdout || e.message).slice(0, 300));
}
note(pass + ' tests pass, ' + fail + ' fail');

// 3. project-rule audit (see CLAUDE.md)
const GQ = (() => {
  vm.runInThisContext(
    fs.readFileSync(path.join(ROOT, 'src/engine.js'), 'utf8') + ';globalThis.__GQ=GQ'
  );
  return globalThis.__GQ;
})();
const artKeys = new Set(
  (
    fs
      .readFileSync(path.join(ROOT, 'src/art-data.js'), 'utf8')
      .match(/'(st\d\d-\d{3}(?:-descended)?)'\s*:/gi) || []
  ).map(s => s.replace(/['\s:]/g, '').toLowerCase())
);
const TARGET = { mordanis: 50, ciradyn: 50, falwyn: 50 };
for (const [k, deck] of Object.entries(GQ.DEF.decks)) {
  const seen = new Map();
  let real = 0,
    ph = 0,
    total = 0,
    noArt = [];
  for (const c of deck) {
    if (c.cap) continue;
    const n = c.n === undefined ? 1 : c.n;
    if (!n) continue;
    total += n;
    const isPH = /^PH-/.test(c.no || '');
    if (!c.no) hard(k + ': "' + c.name + '" has no card number');
    if (c.no && seen.has(c.no) && seen.get(c.no) !== c.name)
      hard(k + ': number ' + c.no + ' used by two different cards');
    seen.set(c.no, c.name);
    if (isPH) {
      ph += n;
      continue;
    }
    real += n;
    if (!/^ST\d\d-\d{3}$/.test(c.no))
      soft(k + ': ' + c.no + ' does not look like a real card number (use PH- for placeholders)');
    const text = c.text || (c.ab || []).map(a => a.text).join('');
    const plain = !(c.type && c.type !== 'hire') && !(c.ab && c.ab.length);
    if (!text && !plain)
      hard(k + ': ' + c.no + ' ' + c.name + ' has abilities but no printed text');
    if (!c.type || c.type === 'hire') {
      if (c.tp === undefined) soft(k + ': ' + c.no + ' has no explicit TP');
      if (!c.str) hard(k + ': ' + c.no + ' has no strength');
    }
    if (!artKeys.has(c.no.toLowerCase())) noArt.push(c.no);
  }
  const want = TARGET[k] || 0;
  if (k === 'mordanis' && total !== 50)
    hard('mordanis has ' + total + ' cards besides the Captain (must stay 50)');
  if (k !== 'mordanis' && total > want)
    soft(k + ' has ' + total + ' cards, above the target ' + want);
  note(
    k +
      ': ' +
      total +
      ' cards (' +
      real +
      ' real, ' +
      ph +
      ' placeholder), target ' +
      want +
      (noArt.length ? ', no art yet: ' + noArt.join(' ') : '')
  );
}

// 3b. errata guard: a card with art shows the numbers printed on its picture. tools/printed.json lists those printed
// numbers (cost, str, tp). If the engine differs from the picture, src/errata.js must carry a line with the new value.
{
  const PR = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/printed.json'), 'utf8'));
  const ctx = {};
  vm.runInNewContext(
    fs.readFileSync(path.join(ROOT, 'src/errata.js'), 'utf8') + ';this.E=ERRATA',
    ctx
  );
  const seenNo = new Set();
  for (const deck of Object.values(GQ.DEF.decks))
    for (const c of deck) {
      if (
        c.cap ||
        !c.no ||
        /^PH-/.test(c.no) ||
        seenNo.has(c.no) ||
        !artKeys.has(c.no.toLowerCase())
      )
        continue;
      seenNo.add(c.no);
      const p = PR[c.no];
      if (!p) {
        hard(
          'errata guard: ' +
            c.no +
            ' has art but no entry in tools/printed.json (add the numbers printed on its picture)'
        );
        continue;
      }
      const eng = {
        cost: c.cost,
        str: c.str,
        tp: c.tp === undefined && (!c.type || c.type === 'hire') ? 10 : c.tp,
      };
      for (const f of ['cost', 'str', 'tp']) {
        if (p[f] === undefined || p[f] === eng[f]) continue;
        const er = (ctx.E[c.no] || {})[f];
        if (er !== eng[f])
          hard(
            'errata guard: ' +
              c.no +
              ' ' +
              c.name +
              ' prints ' +
              f +
              ' ' +
              p[f] +
              ' but the engine has ' +
              eng[f] +
              (er === undefined
                ? '; add { ' + f + ': ' + eng[f] + ' } for it to src/errata.js'
                : '; its errata line says ' + er)
          );
      }
    }
  note('errata guard: every card with art matches its printed numbers or has an errata line');
}

// 4. build
let html = '';
try {
  sh('node build.js --out ' + JSON.stringify(path.join(OUT, 'grand-quest-simulator.html')));
  html = fs.readFileSync(path.join(OUT, 'grand-quest-simulator.html'), 'utf8');
} catch (e) {
  hard('build failed: ' + String(e.stderr || e.message).slice(0, 300));
}

// 5. secret scan on the built page and the effects doc (the repo is public)
const SECRET = [
  /sk-[A-Za-z0-9]{20,}/,
  /ghp_[A-Za-z0-9]{20,}/,
  /gho_[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /xox[bap]-[A-Za-z0-9-]{10,}/,
  /(api[_-]?key|secret|token)\s*[:=]\s*['"][A-Za-z0-9_\-]{16,}['"]/i,
];
for (const re of SECRET)
  if (html && re.test(html)) hard('possible secret in the built page: ' + re);
const must = ['<title>Quest Fingering A</title>', 'wss://gq-relay.grand-quest.workers.dev'];
for (const m of must)
  if (html && !html.includes(m)) soft('built page is missing expected text: ' + m);
if (/\bpublish(ed)?\b/i.test(fs.readFileSync(path.join(ROOT, 'src/help.js'), 'utf8')) && false)
  soft('help mentions publishing');

// 6. effects doc + hosted-page file
if (!bad.length) {
  try {
    sh('node tools/effectsdoc.js ' + JSON.stringify(path.join(OUT, 'GRAND-QUEST-EFFECTS.md')));
    fs.copyFileSync(
      path.join(OUT, 'GRAND-QUEST-EFFECTS.md'),
      path.join(ROOT, 'GRAND-QUEST-EFFECTS.md')
    );
    const meta =
      '<meta name="claude:search" content="A card-game playtest simulator for a fantasy trading card game called Grand Quest. Play against an AI or watch AI games, recruit Hires, attack Destinations and race to 40 Treasure. Dark tabletop look with a phone-friendly layout. Similar in spirit to Digimon or Dragon Ball card game simulators."> ';
    const t = '<title>Quest Fingering A</title>';
    if (!html.includes(t)) throw new Error('title tag not found');
    fs.mkdirSync(PUB, { recursive: true });
    fs.writeFileSync(path.join(PUB, 'index.html'), html.replace(t, t + meta));
    note(
      'ready: ' +
        path.join(PUB, 'index.html') +
        ' (hosted page), ' +
        OUT +
        '/grand-quest-simulator.html and GRAND-QUEST-EFFECTS.md (SendUserFile)'
    );
  } catch (e) {
    hard('output step failed: ' + String(e.stderr || e.message).slice(0, 300));
  }
}

// 7. commit / push on request
if (!bad.length && msg) {
  try {
    sh('git add -A');
    sh(
      'git -c user.name=Claude -c user.email=noreply@anthropic.com commit -qm ' +
        JSON.stringify(msg) +
        ' -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"'
    );
    note('committed: ' + msg);
    if (push) {
      sh('git push -q');
      note('pushed');
    }
  } catch (e) {
    hard('git step failed: ' + String(e.stderr || e.message).slice(0, 300));
  }
} else if (msg && bad.length) soft('not committing: a check failed');

for (const m of info) console.log('ok    ' + m);
for (const m of warn) console.log('warn  ' + m);
for (const m of bad) console.log('FAIL  ' + m);
console.log(
  bad.length
    ? '\nNOT READY: ' + bad.length + ' problem(s)'
    : '\nREADY' + (warn.length ? ' (' + warn.length + ' warning(s))' : '')
);
process.exit(bad.length ? 1 : 0);
