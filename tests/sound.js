// Sound effect tests: which log lines make which sound, and which sounds win when many lines arrive at once. No audio is played.
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
module.exports = async () => {
  const R = [];
  const ok = (name, cond) => R.push((cond ? 'PASS ' : 'FAIL ') + name);
  // sound.js also sets up the browser parts, so give it just enough of a page to load
  const ctx = {
    document: { addEventListener() {}, hidden: false },
    window: {},
    LS: { get: (k, d) => d },
    S: {},
    ui: {},
    isAI: () => false,
  };
  vm.createContext(ctx);
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '..', 'src', 'sound.js'), 'utf8') +
      '\nthis.kind = sfxKind; this.pick = sfxPick;',
    ctx
  );
  const K = ctx.kind,
    P = ctx.pick;
  const cases = [
    [
      'T12 AI: Mordanis (Descended) BREACHED You Destination (800→0) and scored +5 TP; it remains at 0',
      'breach',
    ],
    [
      'T15 You: Stormlance Cavalier, Simeon follow-up scored +10 TP; Destination restored immediately to 2000',
      'score',
    ],
    ['T21 You: Laval Captain (c68) destroyed', 'destroy'],
    ['T4 AI: Lava Bat dealt 500 to You Destination (1500/2000); no TP', 'hit'],
    ['T4 AI:    200 damage to the You Destination (1300/2000); no TP', 'hit'],
    [
      'T9 You: Ciradyn Descends (tapped 5 Crystals) into the Battleground; summoning sickness applies',
      'descend',
    ],
    ['T3 You: recruited Radiant Fox', 'recruit'],
    ['T3 You:    You priority recruits Klaudrake from hand (no cost paid)', 'recruit'],
    ['T1 You: charged Stratos Castle into the Keep (Active)', 'charge'],
    ['T5 You: Klaudrake attacks Lava Bat (simultaneous damage)', 'attack'],
    ['T6 AI: [resolve] Fortification: [Main] Choose 1 red hire in your battleground', 'effect'],
    ['T2 AI: [window] AI passes', null],
    ['T1 You: drew 1', null],
    ['T1 You: end of turn (Destinations are not healed)', null],
    ['T12 AI: You drew 1 card (their Destination was breached); deck 33', null],
  ];
  const bad = cases.filter(([l, k]) => K(l) !== k);
  ok(
    'S1 every log line type maps to the right sound' +
      (bad.length ? ' (wrong: ' + bad.map(b => b[1]).join(',') + ')' : ''),
    !bad.length
  );
  ok(
    'S2 a busy redraw plays at most three sounds, most important first (breach, then destroy, then recruit)',
    JSON.stringify(
      P([
        'T1 You: Klaudrake attacks Lava Bat (simultaneous damage)',
        'T1 You: Laval Captain (c68) destroyed',
        'T1 You: Mordanis BREACHED You Destination (800→0) and scored +5 TP',
        'T1 You: recruited Radiant Fox',
        'T1 You: charged X into the Keep (Active)',
      ])
    ) === '["breach","destroy","recruit"]'
  );
  ok(
    'S3 lines with no sound give an empty list',
    P(['T2 AI: [window] AI passes', 'T1 You: drew 1']).length === 0
  );
  return R.join('\n');
};
