// Headless match runner: node tools/match.js N seed0 A B  (A,B in std|aggro|smart|hy:K:K1:keep:blend:margin|ev:K:H:margin|s2:K:margin:N|sage:K:K1:caution|search:K:D:N). MU=cm|mm|cc picks the decks (default cm: Ciradyn vs Mordanis, swapped every two games so A plays both).
// Prints wins for A (both seats, alternating) with a 95% Wilson interval. Run two copies for two cores.
const fs = require('fs'),
  vm = require('vm'),
  path = require('path');
vm.runInThisContext(
  fs.readFileSync(path.join(__dirname, '../src/engine.js'), 'utf8') + ';globalThis.GQ=GQ'
);
const [N, s0, A, B] = [
  +process.argv[2] || 100,
  +process.argv[3] || 1,
  process.argv[4] || 'std',
  process.argv[5] || 'std',
];
function pol(spec) {
  const p = spec.split(':');
  const o =
    p[0] === 'aggro'
      ? { aggro: true }
      : p[0] === 'sage'
        ? {
            sage: true,
            K: +p[1] || 6,
            K1: +p[2] || 5,
            caution: p[3] === undefined ? 1 : +p[3],
            N: 4,
          }
        : p[0] === 'smart'
          ? { search: true }
          : p[0] === 'mc'
            ? { search: true, K: +p[1] || 4, depth: +p[2] || 2 }
            : p[0] === 'hy'
              ? {
                  s2: true,
                  hy: true,
                  K: +p[1] || 6,
                  K1: +p[2] || 6,
                  keep: +p[3] || 3,
                  blend: p[4] === undefined ? 0.3 : +p[4],
                  margin: p[5] === undefined ? 1 : +p[5],
                  N: 4,
                }
              : p[0] === 'ev'
                ? {
                    s2: true,
                    ev: true,
                    K: +p[1] || 6,
                    H: +p[2] || 2,
                    margin: p[3] === undefined ? 0 : +p[3],
                    N: +p[4] || 4,
                    q: p[5] === 'q',
                  }
                : p[0] === 's2'
                  ? {
                      s2: true,
                      K: +p[1] || 8,
                      margin: p[2] === undefined ? 1 : +p[2],
                      N: +p[3] || 4,
                      nolethal: p[4] === 'nl',
                    }
                  : p[0] === 'wr'
                    ? {
                        search: true,
                        term: true,
                        K: +p[1] || 8,
                        depth: 40,
                        margin: +p[2] || 0,
                        N: +p[3] || 5,
                        nolethal: p[4] === 'nl',
                        noguard: p[4] === 'ng' || p[5] === 'ng',
                      }
                    : undefined;
  return (g, c) => GQ.ai(g, c, o);
}
const pa = pol(A),
  pb = pol(B);
let w = 0,
  l = 0,
  dr = 0,
  turns = 0,
  t0 = Date.now();
for (let i = 0; i < N; i++) {
  const sa = i % 2; // seat of A
  {
    let t = (s0 * 100003 + i) >>> 0;
    Math.random = () => {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  const MU = {
      cm: ['ciradyn', 'mordanis'],
      mm: ['mordanis', 'mordanis'],
      cc: ['ciradyn', 'ciradyn'],
    }[process.env.MU || 'cm'],
    sel = i % 4 < 2 ? MU : [MU[1], MU[0]];
  let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: sel }),
    n = 0;
  while (g.winner === null && n++ < 8000) {
    const c = g.cur;
    const a = (c === sa ? pa : pb)(g, c) || (1 - c === sa ? pa : pb)(g, 1 - c);
    if (!a) break;
    g = GQ.act(g, a);
  }
  if (g.winner === null) {
    dr++;
    continue;
  }
  turns += g.turn;
  g.winner === sa ? w++ : l++;
}
const n = w + l,
  p = w / n,
  z = 1.96,
  d = 1 + (z * z) / n;
const ctr = (p + (z * z) / (2 * n)) / d,
  hw = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
console.log(
  `${A} vs ${B}: ${w}-${l} (draw ${dr}) ${(100 * p).toFixed(1)}% [${(100 * (ctr - hw)).toFixed(1)}, ${(100 * (ctr + hw)).toFixed(1)}] avg turn ${(turns / n).toFixed(1)} ${((Date.now() - t0) / 1000).toFixed(1)}s`
);
