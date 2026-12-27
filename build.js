#!/usr/bin/env node
// Builds the single playable page from the files in src/.
//   node build.js                  writes ./index.html (what GitHub Pages serves)
//   node build.js --out some.html  also writes a copy to some.html (repeat --out for more)
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const src = path.join(__dirname, 'src');

// Catch a typo in any script file by name, before it ends up inside the big page.
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.js'))) {
  try {
    new vm.Script(fs.readFileSync(path.join(src, f), 'utf8'), { filename: 'src/' + f });
  } catch (e) {
    console.error('Syntax error in src/' + f + ': ' + e.message);
    process.exit(1);
  }
}

// Every built-in card image must be a data: URL, or the card shows a broken picture.
{
  const bad = [
    ...fs
      .readFileSync(path.join(src, 'art-data.js'), 'utf8')
      .matchAll(/'(st\d+-[\w-]+)':\s*'(?!data:image\/)/g),
  ].map(m => m[1]);
  if (bad.length) {
    console.error('Card art without a data:image/ prefix: ' + bad.join(', '));
    process.exit(1);
  }
}

// Errata overlay entries (src/errata.js) must agree with the engine on cost, Strength and TP, so a picture can never contradict the rules.
{
  const ctx = {};
  vm.runInNewContext(fs.readFileSync(path.join(src, 'engine.js'), 'utf8') + ';this.GQ=GQ', ctx);
  vm.runInNewContext(fs.readFileSync(path.join(src, 'errata.js'), 'utf8') + ';this.E=ERRATA', ctx, {
    filename: 'errata.js',
  });
  const FIELDS = ['cost', 'str', 'tp', 'name', 'trait', 'text'],
    problems = [];
  for (const [key, e] of Object.entries(ctx.E)) {
    const m = /^(.+?)(-b)?$/.exec(key),
      card = ctx.GQ.CARD[m[1]];
    if (!card) {
      problems.push(key + ': no card with that number');
      continue;
    }
    for (const f of Object.keys(e))
      if (!FIELDS.includes(f)) problems.push(key + ': unknown field ' + f);
    for (const f of ['cost', 'str', 'tp'])
      if (e[f] !== undefined && e[f] !== card[f])
        problems.push(key + ': errata ' + f + ' ' + e[f] + ' but the engine has ' + card[f]);
  }
  if (problems.length) {
    console.error('Errata problems:\n  ' + problems.join('\n  '));
    process.exit(1);
  }
}

// index.html is the page shell. Each {{file}} in it is replaced by that file from src/.
const shell = fs.readFileSync(path.join(src, 'index.html'), 'utf8');
const html = shell.replace(/\{\{([\w./-]+)\}\}/g, (m, f) =>
  fs.readFileSync(path.join(src, f), 'utf8')
);

const outs = [path.join(__dirname, 'index.html')];
const a = process.argv.slice(2);
for (let i = 0; i < a.length; i++)
  if (a[i] === '--out' && a[i + 1]) outs.push(path.resolve(a[++i]));
for (const o of outs) {
  fs.writeFileSync(o, html);
  console.log('wrote ' + o + ' (' + Math.round(html.length / 1024) + ' KB)');
}
