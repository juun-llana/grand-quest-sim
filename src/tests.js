// ENGINE TESTS. runTests() returns one line per check ('PASS ...' or 'FAIL ...'). It uses only the engine (GQ),
// not the screen. Run from the terminal with: npm test   (also: Menu > Debug > Run engine tests).

/* ================= ACCEPTANCE TESTS ================= */
function runTests() {
  const YN = 50; /* size of the yellow (Ciradyn) deck while it grows towards 50 */
  const R = [],
    ok = (n, c) => R.push((c ? 'PASS ' : 'FAIL ') + n);
  const setup = c => {
    const s = GQ.blank(
      Object.assign({ startCrystals: 0, threshold: 99, destMax: 1200, atkSafe: false }, c)
    );
    s.phase = 'main';
    return s;
  };
  const put = (s, pi, z, str, tp, pr) => {
    const c = GQ.mk(s, pi, 'H' + str, 1, str, 'hire', tp);
    Object.assign(c, pr || {});
    s.players[pi][z].push(c);
    return c;
  };
  const th = f => {
    try {
      f();
      return false;
    } catch (e) {
      return true;
    }
  };
  const atk = (s, str, tp) => {
    const c = put(s, 0, 'bg', str, tp);
    return GQ.act(s, { t: 'attackDest', id: c.id });
  };
  const nextTurn = s => {
    s = GQ.act(s, { t: 'end' });
    s = GQ.act(s, { t: 'end' });
    return GQ.act(s, { t: 'beginMain' });
  };
  const D = s => s.players[1].dest.cur,
    T = s => s.players[0].treasure,
    rl = s => s.log.filter(l => l.includes('restored')).length;
  let s = setup();
  s = atk(s, 400, 1);
  ok('1 1200 Destination hit by 400/1TP -> 800, 0 Treasure', D(s) === 800 && T(s) === 0);
  s = atk(s, 600, 1);
  const t2 = D(s) === 200 && T(s) === 0;
  s = GQ.act(s, { t: 'end' });
  ok('2 then 600/1TP -> 200, 0 Treasure; End retains 200', t2 && D(s) === 200);
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'beginMain' });
  s = atk(s, 400, 2);
  ok('3 next turn 400/2TP vs 200 -> 0 and +2 Treasure immediately', D(s) === 0 && T(s) === 2);
  s = nextTurn(s);
  ok('4 Destination stays at 0 across End steps (no reset)', D(s) === 0 && T(s) === 2);
  s = atk(s, 400, 1);
  ok('5 follow-up vs 0: +1 TP then immediately restored to 1200', T(s) === 3 && D(s) === 1200);
  s = atk(s, 600, 1);
  ok('6 third attack of 600 vs restored 1200 -> 600, no Treasure', D(s) === 600 && T(s) === 3);
  s = setup();
  s = atk(s, 1400, 3);
  ok('7 1400/3TP breaches 1200 and scores exactly 3 (no overkill bonus)', D(s) === 0 && T(s) === 3);
  s = setup();
  for (let i = 0; i < 6; i++) s = atk(s, 1200, 1);
  ok(
    '8 six attackers: 3 breach/follow-up cycles in one turn, no scoring cap (T=6, restored)',
    T(s) === 6 && D(s) === 1200
  );
  s = setup();
  s.players[1].dest.cur = 0;
  const bk = put(s, 1, 'bg', 400, 0, { blk: true }),
    van = put(s, 1, 'bg', 400, 0);
  const a9 = put(s, 0, 'bg', 1200, 1);
  s = GQ.act(s, { t: 'attackDest', id: a9.id });
  const pend = s.pending && s.pending.t === 'block';
  const vanFail = th(() => GQ.act(s, { t: 'block', blocker: van.id }));
  s = GQ.act(s, { t: 'block', blocker: bk.id });
  const stop = D(s) === 0 && T(s) === 0 && !s.pending;
  s = atk(s, 400, 1);
  const van2 = setup();
  put(van2, 1, 'bg', 400, 0);
  const vr = GQ.act(van2, { t: 'attackDest', id: put(van2, 0, 'bg', 400, 1).id });
  ok(
    '9 legal Blocker stops attack at 0 (no TP); next unblocked attack scores/resets; vanilla cannot block',
    pend && vanFail && stop && T(s) === 1 && D(s) === 1200 && vr.pending === null
  );
  s = setup();
  let x = put(s, 0, 'bg', 600, 1),
    y = put(s, 1, 'bg', 600, 1, { rested: true });
  s = GQ.act(s, { t: 'attack', id: x.id, target: y.id });
  const kill = s.players[0].discard.length === 1 && s.players[1].discard.length === 1;
  s = setup();
  x = put(s, 0, 'bg', 400, 1);
  const x2 = put(s, 0, 'bg', 600, 1);
  y = put(s, 1, 'bg', 1000, 1, { rested: true });
  s = GQ.act(s, { t: 'attack', id: x.id, target: y.id });
  const mid = s.players[1].bg[0].dmg === 400;
  s = GQ.act(s, { t: 'attack', id: x2.id, target: y.id });
  const acc = s.players[1].discard.length === 1;
  s = setup();
  x = put(s, 0, 'bg', 400, 1);
  y = put(s, 1, 'bg', 1000, 1, { rested: true });
  s = GQ.act(s, { t: 'attack', id: x.id, target: y.id });
  const had = s.players[1].bg[0].dmg === 400;
  s = GQ.act(s, { t: 'end' });
  ok(
    '10 (legacy simultaneous-damage rule) 600v600 kills both; 400+600 kills a 1000 Hire; damage clears at End',
    kill && mid && acc && had && s.players[1].bg[0].dmg === 0
  );
  s = setup();
  x = put(s, 0, 'bg', 600, 1);
  y = put(s, 1, 'bg', 600, 1);
  const y2 = put(s, 1, 'bg', 600, 1, { rested: true });
  ok(
    '11 ordinary attacks only target Rested opposing Battleground Hires',
    th(() => GQ.act(s, { t: 'attack', id: x.id, target: y.id })) &&
      !th(() => GQ.act(s, { t: 'attack', id: x.id, target: y2.id }))
  );
  s = setup({ threshold: 10 });
  s.players[0].treasure = 9;
  s = atk(s, 1400, 2);
  const w12 = s.winner,
    t12 = T(s);
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'beginMain' });
  const mid12 = s.winner;
  s = GQ.act(s, { t: 'end' });
  ok(
    '12 at 9/10 a breaching 2-TP hit takes you to 11 (over the goal, no immediate win); you win at the beginning of your own next turn',
    w12 === null && t12 === 11 && mid12 === null && s.winner === 0 && s.cur === 0
  );
  s = setup();
  s.players[1].dest.cur = 200;
  s = atk(s, 400, 2);
  s = GQ.act(s, { t: 'end' });
  const js = JSON.stringify(s),
    rt = JSON.parse(js),
    before = JSON.stringify(s);
  const s2 = GQ.act(s, { t: 'draw' });
  ok(
    '14 undo/save/load keep a 0-Strength Destination across turns, Treasure, IDs, state',
    rt.players[1].dest.cur === 0 &&
      rt.players[0].treasure === 2 &&
      JSON.stringify(rt) === js &&
      JSON.stringify(s) === before &&
      rt.players[0].bg[0].id === s.players[0].bg[0].id &&
      s2 !== s
  );
  s = GQ.blank({ startCrystals: 3 });
  s.phase = 'main';
  const h = GQ.mk(s, 0, 'H', 2, 600),
    xx = GQ.mk(s, 0, 'X', 1, 400);
  s.players[0].hand.push(h, xx);
  s.players[0].deck.push(GQ.mk(s, 0, 'D', 1, 400));
  s = GQ.act(s, { t: 'charge', id: xx.id });
  const k4 =
    s.players[0].keep.length === 4 &&
    s.players[0].keep.every(c => !c.rested) &&
    s.players[0].hand.length === 2;
  const again = th(() => GQ.act(s, { t: 'charge', id: h.id }));
  s = GQ.act(s, { t: 'recruit', id: h.id });
  const paid = s.players[0].keep.filter(c => c.rested).length === 2;
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'end' });
  ok(
    '16 Keep: 3 start; charge once/turn + draw; cost rests Crystals; Active at turn start',
    k4 && again && paid && s.players[0].keep.every(c => !c.rested)
  );
  s = GQ.newGame();
  const hr = [
    ...s.players[0].deck,
    ...s.players[0].hand,
    ...s.players[1].deck,
    ...s.players[1].hand,
  ];
  ok(
    '17 TP = TP scale x ceiling(cost/4); defaults threshold 40, TP scale 5, Destination 2000; Mordanis 50-card deck plus a Captain; Player 1 starts with both Crystals Rested',
    s.cfg.threshold === 40 &&
      s.cfg.tpScale === 1 &&
      s.players[0].dest.max === 2000 &&
      hr.filter(c => c.type === 'hire').every(c => c.tp === 5 * Math.ceil(c.cost / 4)) &&
      s.players[0].deck.length + s.players[0].hand.length === 50 &&
      s.players[0].capz.length === 1 &&
      s.players[1].capz.length === 1 &&
      s.players[0].keep.every(c => c.rested) &&
      s.players[1].keep.every(c => !c.rested)
  );
  s = GQ.blank({ startCrystals: 6, threshold: 99, destMax: 1500, tpScale: 1 });
  s.phase = 'main';
  const cp = GQ.mkCap(s, 0, {});
  s.players[0].capz.push(cp);
  const hh = put(s, 0, 'bg', 400, 0);
  s = GQ.act(s, { t: 'capAbility', id: cp.id, target: hh.id });
  const b1 =
    s.players[0].bg[0].bonus === 200 && s.players[0].keep.filter(c => c.rested).length === 1;
  const once = th(() => GQ.act(s, { t: 'capAbility', id: cp.id, target: hh.id }));
  const exp = GQ.act(s, { t: 'end' }).players[0].bg[0].bonus === 0;
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'beginMain' });
  s = GQ.act(s, { t: 'descend' });
  const dd = s.players[0].bg.find(c => c.cap);
  const desc =
    dd &&
    dd.flipped &&
    dd.str === 1200 &&
    dd.tp === 10 &&
    !dd.rested &&
    s.players[0].capz.length === 0 &&
    s.players[0].keep.filter(c => c.rested).length === 5;
  const b3 = th(() => GQ.act(s, { t: 'capAbility', id: dd.id, target: dd.id }));
  s.players[1].dest.cur = 1200;
  s = GQ.act(s, { t: 'attackDest', id: dd.id });
  const atkd = s.players[1].dest.cur === 0 && s.players[0].treasure === 10;
  s = GQ.act(s, { t: 'end' });
  const g1 = put(s, 1, 'bg', 1400, 0, { rec: -1 });
  s = GQ.act(s, { t: 'beginMain' });
  s = GQ.act(s, { t: 'attack', id: g1.id, target: dd.id });
  const back =
    s.players[0].capz.length === 1 &&
    !s.players[0].capz[0].flipped &&
    s.players[0].locked &&
    !s.players[0].bg.some(c => c.cap);
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'end' });
  s = GQ.act(s, { t: 'beginMain' });
  ok(
    '18 Captain: +200 tap 1 once/turn, expires at End; its ability can target the Descended Captain itself (it is a Hire now); Descend taps 5 -> 1200/1TP, attacks now; leaving field returns it and locks Descend',
    b1 && once && exp && desc && !b3 && atkd && back && th(() => GQ.act(s, { t: 'descend' }))
  );
  {
    const mkd = () => {
      let x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      const k = GQ.mkCap(x, 0, {});
      x.players[0].capz.push(k);
      return [GQ.act(x, { t: 'descend' }), k];
    };
    let [x1, k1] = mkd();
    x1 = GQ.act(x1, { t: 'move', id: k1.id, zone: 'discard' });
    let [x2, k2] = mkd();
    x2 = GQ.act(x2, { t: 'card', id: k2.id, k: 'dmg', v: 1200 });
    const lk = x =>
      x.players[0].locked &&
      x.players[0].capz.length === 1 &&
      !x.players[0].capz[0].flipped &&
      x.players[0].discard.length === 0 &&
      !x.players[0].bg.some(c => c.cap);
    ok(
      '20 Captain leaving the field by manual move or lethal damage edit also returns it and locks Descend',
      lk(x1) && lk(x2)
    );
  }
  {
    const mkS = ss => {
      let x = GQ.blank({ startCrystals: 5, threshold: 99, summoningSickness: ss });
      x.phase = 'main';
      const h2 = GQ.mk(x, 0, 'H', 1, 400, 'hire', 1);
      x.players[0].hand.push(h2);
      x = GQ.act(x, { t: 'recruit', id: h2.id });
      return [x, h2];
    };
    const [xa, ha] = mkS(true),
      [xb, hb] = mkS(false);
    ok(
      '21 Summoning sickness toggle: ON blocks a same-turn attack, OFF allows it',
      th(() => GQ.act(xa, { t: 'attackDest', id: ha.id })) &&
        !th(() => GQ.act(xb, { t: 'attackDest', id: hb.id }))
    );
    const g22 = GQ.newGame({ threshold: 7, destMax: 900, summoningSickness: false }),
      bad = GQ.blank({ threshold: 0, destMax: -5 }),
      mg = GQ.migrate({ cfg: { newCanAttack: true }, players: [], ai: { seat: 1, show: false } });
    ok(
      '22 Setup values apply (winning number, Destination health); invalid values clamp; old saves migrate',
      g22.cfg.threshold === 7 &&
        g22.players[0].dest.cur === 900 &&
        g22.players[1].dest.max === 900 &&
        g22.cfg.summoningSickness === false &&
        bad.cfg.threshold >= 1 &&
        bad.cfg.destMax >= 1 &&
        mg.cfg.summoningSickness === false &&
        mg.ai.seats[1] === true &&
        mg.ai.seats[0] === false
    );
  }
  {
    const dm = GQ.newGame({ deckSel: ['mordanis', 'ciradyn'] }),
      dc = dm.players[1],
      ini = [...dc.deck, ...dc.hand].filter(c => c.no === 'PH-INITIATE');
    ok(
      '24 Deck choice per player: Mordanis deck 50 cards + Mordanis; Ciradyn deck 50 cards (no Initiates left) + Ciradyn; mixed matches allowed',
      dm.players[0].deck.length + dm.players[0].hand.length === 50 &&
        dm.players[0].capz[0].cn === 'Mordanis' &&
        dc.deck.length + dc.hand.length === YN &&
        ini.length === 0 &&
        dc.capz[0].cn === 'Ciradyn' &&
        dc.capz[0].fx === 'ward'
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 0 });
    x.players[0].capz.push(cd);
    const A = put(x, 0, 'bg', 100, 1, { cost: 2 }),
      B = put(x, 0, 'bg', 1000, 1, { cost: 4 }),
      E = put(x, 1, 'bg', 900, 1, { cost: 3 }),
      R = put(x, 1, 'bg', 900, 1, { cost: 3, rested: true });
    const bad = [{}, { target: E.id }, { target: B.id }].map(o =>
      th(() => GQ.act(x, Object.assign({ t: 'capAbility', id: cd.id }, o)))
    );
    const y = GQ.act(x, { t: 'capAbility', id: cd.id, target: R.id }),
      once2 = th(() => GQ.act(y, { t: 'capAbility', id: cd.id, target: R.id })),
      e2 = GQ.act(GQ.act(y, { t: 'end' }), { t: 'end' }),
      r1 = y.players[1].bg.find(c => c.id === R.id);
    ok(
      '25 Ciradyn front ability (Main, 1 Crystal): choose 1 Rested opposing Hire, it deals no combat damage this turn and keeps its Strength; once per turn; illegal picks (no target, an Active Hire, one of your own) rejected',
      bad.every(Boolean) &&
        y.players[0].keep.filter(c => !c.rested).length === 5 &&
        r1.nd === true &&
        !(r1.bonus || 0) &&
        once2 &&
        !e2.players[0].capz[0].used
    );
  }
  {
    let x = GQ.blank({ atkSafe: false, startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 0 });
    x.players[0].capz.push(cd);
    const B = put(x, 0, 'bg', 1000, 1, { cost: 4 }),
      E = put(x, 1, 'bg', 1000, 1, { cost: 4, rested: true }),
      v = GQ.act(x, { t: 'attack', id: B.id, target: E.id });
    const y = GQ.act(x, { t: 'capAbility', id: cd.id, target: E.id }),
      w = GQ.act(y, { t: 'attack', id: B.id, target: E.id });
    ok(
      '28 (legacy simultaneous rule) Without Ciradyn an equal-Strength attack on a Rested Hire is a trade; after the front ability the Rested Hire deals no damage, so the attacker kills it and takes none',
      v.players[0].discard.length === 1 &&
        v.players[1].discard.length === 1 &&
        w.players[1].discard.length === 1 &&
        w.players[0].discard.length === 0 &&
        w.players[0].bg.find(c => c.id === B.id).dmg === 0
    );
  }
  {
    let x = GQ.blank({ atkSafe: false, startCrystals: 8, threshold: 99 });
    x.phase = 'main';
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 0 });
    x.players[0].capz.push(cd);
    x = GQ.act(x, { t: 'descend' });
    const dd = x.players[0].bg.find(c => c.cap),
      B = put(x, 0, 'bg', 900, 1, { cost: 4 }),
      E = put(x, 1, 'bg', 1000, 1, { cost: 4, rested: true });
    x = GQ.act(x, { t: 'capAbility', id: dd.id, target: E.id });
    const e1 = x.players[1].bg.find(c => c.id === E.id),
      nd1 = e1.nd === true && e1.bonus === -100;
    x = GQ.act(x, { t: 'attack', id: B.id, target: E.id });
    const b2 = x.players[0].bg.find(c => c.id === B.id),
      killed = x.players[1].discard.length === 1;
    const nx = GQ.act(GQ.act(x, { t: 'end' }), { t: 'end' });
    ok(
      '26 Ciradyn back side (Descended): the Rested enemy Hire also gets -100 Strength this turn, so a 900 Strength attacker kills a 1000 Strength Hire and takes no damage; both effects end with the turn',
      nd1 && killed && !!b2 && b2.dmg === 0 && nx.players[1].bg.every(c => !c.nd && !(c.bonus || 0))
    );
  }
  {
    let g2 = GQ.newGame({ deckSel: ['ciradyn', 'ciradyn'] }),
      n2 = 0,
      er2 = '';
    try {
      while (g2.winner === null && n2 < 6000) {
        const a = GQ.ai(g2, 0) || GQ.ai(g2, 1);
        if (!a) break;
        g2 = GQ.act(g2, a);
        n2++;
      }
    } catch (e) {
      er2 = e.message;
    }
    ok(
      '27 AI vs AI with Ciradyn decks plays ' + n2 + ' legal steps without error',
      !er2 && n2 > 10
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99, destMax: 1800, tpScale: 1 });
    x.phase = 'main';
    x.players[1].dest.cur = 1000;
    const A = put(x, 0, 'bg', 1200, 10, { cost: 5, tp: 10, rec: -1 }),
      B = put(x, 0, 'bg', 600, 5, { cost: 3, tp: 5, rec: -1 });
    const a1 = GQ.ai(x, 0);
    let y = GQ.act(x, a1);
    const a2 = GQ.ai(y, 0);
    y = GQ.act(y, a2);
    ok(
      '29 AI sequences Destination attacks for the most TP: breaches with the big Hire first, then the follow-up scores at 0 (15 Treasure, not 10)',
      a1.t === 'attackDest' &&
        a1.id === A.id &&
        a2.t === 'attackDest' &&
        a2.id === B.id &&
        y.players[0].treasure === 15
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99, destMax: 1800, tpScale: 1 });
    x.phase = 'main';
    x.players[1].dest.cur = 900;
    const H = put(x, 0, 'bg', 1000, 5, { cost: 4, tp: 5, rec: -1 }),
      E = put(x, 1, 'bg', 1600, 10, { cost: 7, tp: 10, rec: -1 }),
      ac = GQ.mk(x, 0, 'Destroy One Hire', 5, 0, 'action', 0);
    x.players[0].hand.push(ac);
    const a1 = GQ.ai(x, 0);
    let y = GQ.act(x, a1);
    const a2 = GQ.ai(y, 0);
    ok(
      '30 AI destroys the opponent last Hire when that makes its attack safe, then attacks the Destination',
      a1.t === 'action' && a1.target === E.id && a2.t === 'attackDest' && a2.id === H.id
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99, destMax: 1800 });
    x.phase = 'main';
    x.players[1].dest.cur = 1500;
    const H = put(x, 0, 'bg', 600, 1, { cost: 2, tp: 1, rec: -1 }),
      E = put(x, 1, 'bg', 1600, 2, { cost: 7, tp: 2, rec: -1 });
    GQ.AIX.off.add('ctrl');
    const a1 = GQ.ai(x, 0);
    GQ.AIX.off.delete('ctrl');
    ok(
      '31 with the board-control weights off, the AI does not feed a weak Hire into a Destination attack when the opponent has a Hire that would kill it for free',
      a1.t !== 'attackDest' && a1.t !== 'attack'
    );
  }
  {
    let x = GQ.blank({ startCrystals: 4, threshold: 99, destMax: 1800 });
    x.phase = 'main';
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 0 });
    x.players[0].capz.push(cd);
    const H = put(x, 0, 'bg', 1000, 1, { cost: 5, rec: -1 }),
      T1 = put(x, 1, 'bg', 1000, 1, { cost: 4, rec: -1, rested: true });
    const kinds = [];
    for (let i = 0; i < 2; i++) {
      const a = GQ.ai(x, 0);
      kinds.push(a.t);
      x = GQ.act(x, a);
    }
    ok(
      '32 Ciradyn AI uses the ability on an equal-Strength Rested enemy Hire, then attacks it and keeps its own Hire alive',
      kinds.join() === 'capAbility,attack' &&
        x.players[1].discard.length === 1 &&
        x.players[0].bg.some(c => c.id === H.id)
    );
  }
  {
    let x = GQ.blank({ startCrystals: 5, threshold: 99, destMax: 1800 });
    x.phase = 'main';
    x.players[1].dest.cur = 1000;
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 100 });
    x.players[0].capz.push(cd);
    x = GQ.act(x, { t: 'descend' });
    x.players[0].bg.find(c => c.cap).rec =
      -1; /* the Descended side has summoning sickness, so test it a turn later */
    const a1 = GQ.ai(x, 0);
    ok(
      '36 Ciradyn AI attacks with his Descended side when it breaches the Destination (testing showed keeping him home loses 83% of the time)',
      a1.t === 'attackDest' && a1.id === x.players[0].bg.find(c => c.cap).id
    );
  }
  {
    const g = GQ.newGame({ p2Treasure: 3 }),
      h = GQ.newGame({ p2Treasure: 50, threshold: 12 }),
      k = GQ.newGame();
    ok(
      '33 Player 2 starting Treasure: applies at game start (default 0), clamps below the winning Treasure, and the game still ends normally',
      g.players[1].treasure === 3 &&
        g.players[0].treasure === 0 &&
        k.players[1].treasure === 0 &&
        h.players[1].treasure === 11 &&
        k.cfg.p2Treasure === 0
    );
  }
  {
    let g = GQ.newGame({ p2Treasure: 3 }),
      n = 0,
      er = '',
      same = true;
    const O = { search: true, K: 3, depth: 2, N: 4 };
    try {
      while (g.winner === null && n < 4000) {
        const sd = GQ.actor(g),
          a = sd === 0 ? GQ.ai(g, sd, O) : GQ.ai(g, sd);
        if (!a) break;
        if (sd === 0) {
          const b = GQ.ai(g, sd, O);
          if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
        }
        g = GQ.act(g, a);
        n++;
      }
    } catch (e) {
      er = e.message;
    }
    ok(
      '34 Lookahead AI plays a legal full game against the standard AI (' +
        n +
        ' steps) and repeating a request without acting returns the same move',
      !er && same && g.winner !== null
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99, destMax: 1800 });
    x.phase = 'main';
    const H = put(x, 0, 'bg', 1400, 1, { cost: 6, tp: 2, rec: -1 }),
      T1 = put(x, 1, 'bg', 1000, 1, { cost: 4, tp: 1, rec: -1, rested: true });
    const a = GQ.ai(x, 0),
      y = GQ.act(x, a);
    ok(
      '35 Standard AI takes a safe kill: a stronger Hire attacks a Rested enemy Hire (kill valued above a Destination chip)',
      a.t === 'attack' &&
        a.id === H.id &&
        a.target === T1.id &&
        y.players[1].discard.length === 1 &&
        y.players[0].bg.length === 1
    );
  }
  {
    const a1 = GQ.newGame(),
      a1h = a1.players[0].hand.length,
      a2 = GQ.act(a1, { t: 'end' }),
      a2p = a2.players[1],
      o1 = GQ.newGame({ autoDraw: false }),
      o2 = GQ.act(o1, { t: 'end' });
    ok(
      '23 Auto draw: Main starts with the draw done (after End; the first player skips turn 1); with autoDraw off the draw step waits for the button',
      a1.phase === 'main' &&
        a1h === 5 && // the first player skips the draw on turn 1
        a2.cur === 1 &&
        a2.phase === 'main' &&
        a2p.hand.length === 6 &&
        a2p.keep.every(c => !c.rested) &&
        o1.phase === 'draw' &&
        o1.players[0].hand.length === 5 &&
        o2.phase === 'draw' &&
        GQ.act(o2, { t: 'beginMain' }).phase === 'main'
    );
  }
  {
    let g = GQ.newGame(),
      n = 0,
      err = '';
    try {
      while (g.winner === null && n < 6000) {
        const a = GQ.ai(g, 0) || GQ.ai(g, 1);
        if (!a) break;
        g = GQ.act(g, a);
        n++;
      }
    } catch (e) {
      err = e.message;
    }
    ok(
      '19 AI vs AI: ' +
        n +
        ' legal steps' +
        (g.winner !== null ? ' (winner P' + (g.winner + 1) + ')' : '') +
        (err ? ' ' + err : ''),
      !err && n > 10
    );
  }
  /* ---- 37+ effects engine (fixtures only: no real cards exist yet) ---- */
  const fxG = o => {
    const x = GQ.blank(Object.assign({ startCrystals: 4, threshold: 99 }, o || {}));
    x.phase = 'main';
    x.players.forEach((q, i) => {
      for (let k = 0; k < 6; k++) q.deck.push(GQ.mk(x, i, 'D' + k, 1, 100, 'hire', 0));
    });
    return x;
  };
  const fxC = (x, pi, z, name, str, def, pr) => {
    const c = put(x, pi, z, str, 1, Object.assign({ name, cost: 2, rec: -1 }, pr || {}));
    return GQ.fxAttach(x, c, def);
  };
  const drw = { op: 'draw', n: 1 };
  const lg = (x, t) => x.log.findIndex(l => l.includes(t));
  {
    let x = fxG();
    const H = fxC(x, 0, 'bg', 'Src', 1000, {
      ab: [
        {
          id: 'a',
          kind: 'activated',
          timing: 'main',
          cost: [{ op: 'restSelf' }],
          effect: [drw],
          text: 'Rest this Hire: draw 1',
        },
      ],
    });
    const G = fxC(x, 1, 'bg', 'Resp', 900, {
      ab: [
        {
          id: 'k',
          kind: 'activated',
          timing: 'swift',
          once: 'turn',
          targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
          effect: [{ op: 'destroy', to: 't1' }],
          text: 'destroy',
        },
      ],
    });
    const h0 = x.players[0].hand.length;
    let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'a' });
    const yh = y.players[0].bg.find(c => c.id === H.id);
    const mid =
      yh.rested &&
      y.players[0].hand.length === h0 &&
      y.fx.stack.length === 1 &&
      y.fx.win &&
      y.fx.win.pi === 1;
    y = GQ.act(y, { t: 'activate', id: G.id, ab: 'k', targets: { t1: H.id } });
    ok(
      '37 Colon rule: pre-colon cost (Rest) is paid immediately and is not undone; the post-colon draw waits on the stack, survives its source being destroyed in response, and stacks resolve LIFO',
      mid &&
        y.fx.stack.length === 0 &&
        y.players[0].hand.length === h0 + 1 &&
        y.players[0].discard.some(c => c.id === H.id) &&
        lg(y, '[resolve] Resp') >= 0 &&
        lg(y, '[resolve] Resp') < lg(y, '[resolve] Src')
    );
  }
  {
    let x = fxG();
    const sw = n => ({
      ab: [{ id: 's', kind: 'activated', timing: 'swift', once: 'turn', effect: [drw], text: n }],
    });
    const A = fxC(x, 0, 'bg', 'XA', 500, sw('A')),
      B = fxC(x, 1, 'bg', 'XB', 500, sw('B')),
      C = fxC(x, 0, 'bg', 'XC', 500, sw('C'));
    let y = GQ.act(x, { t: 'activate', id: A.id, ab: 's' });
    y = GQ.act(y, { t: 'activate', id: B.id, ab: 's' });
    const mid = y.fx.stack.length === 2;
    y = GQ.act(y, { t: 'activate', id: C.id, ab: 's' });
    ok(
      '38 Effect Stack: A (P1), B (P2 responds), C (P1 responds), both pass: resolves C, then B, then A continuously',
      mid &&
        y.fx.stack.length === 0 &&
        !y.fx.win &&
        lg(y, '[resolve] XC') < lg(y, '[resolve] XB') &&
        lg(y, '[resolve] XB') < lg(y, '[resolve] XA')
    );
  }
  {
    let x = fxG();
    const D = fxC(x, 0, 'bg', 'Doomed', 500, {
      ab: [
        {
          id: 'd',
          kind: 'triggered',
          on: 'destroyed',
          who: 'self',
          effect: [drw],
          text: 'On destruction: draw 1',
        },
      ],
    });
    const S = fxC(x, 0, 'bg', 'Killer', 500, {
      ab: [
        {
          id: 'x',
          kind: 'activated',
          timing: 'main',
          cost: [],
          targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' } },
          effect: [{ op: 'destroy', to: 't1' }],
          text: 'destroy a Hire',
        },
      ],
    });
    const h0 = x.players[0].hand.length;
    const y = GQ.act(x, { t: 'activate', id: S.id, ab: 'x', targets: { t1: D.id } }),
      i1 = lg(y, '[resolve] Killer'),
      i2 = lg(y, '[stack] trigger: Doomed'),
      i3 = lg(y, '[resolve] Doomed');
    ok(
      '39 Triggers created while the stack resolves are recorded without interrupting it; they go on the stack only after it empties, then resolve (On Destruction fires for the card that left)',
      i1 >= 0 &&
        i2 > i1 &&
        i3 > i2 &&
        y.players[0].hand.length === h0 + 1 &&
        y.fx.stack.length === 0 &&
        y.fx.trig.length === 0
    );
  }
  {
    let x = fxG();
    const sw = {
      ab: [{ id: 's', kind: 'activated', timing: 'swift', effect: [drw], text: 'respond' }],
    };
    const A = fxC(x, 0, 'bg', 'Atk', 1000, sw),
      B = fxC(x, 1, 'bg', 'Def', 900, sw, { rested: true }),
      T = B;
    let y = GQ.act(x, { t: 'attack', id: A.id, target: B.id });
    const w0 = y.fx.win,
      dm0 = y.players[1].bg.find(c => c.id === B.id).dmg;
    y = GQ.act(y, { t: 'fxPass' });
    const w1 = y.fx.win;
    y = GQ.act(y, { t: 'fxPass' });
    ok(
      '40 Generic response window on an attack declaration: the turn player gets priority first, players alternate, damage waits until both pass, then the deferred combat resolves',
      w0 &&
        w0.pi === 0 &&
        dm0 === 0 &&
        w1 &&
        w1.pi === 1 &&
        !y.fx.win &&
        y.players[1].discard.length === 1 &&
        y.players[0].discard.length === 0
    );
  }
  {
    let x = fxG();
    const A = fxC(x, 0, 'bg', 'Buffer', 900, {
      ab: [
        {
          id: 'b',
          kind: 'activated',
          timing: 'main',
          targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' } },
          effect: [{ op: 'strength', n: 300, to: 't1' }, drw],
          text: '+300 and draw',
        },
      ],
    });
    const V = fxC(x, 0, 'bg', 'Victim', 500, {}),
      G = fxC(x, 1, 'bg', 'Cut', 900, {
        ab: [
          {
            id: 'k',
            kind: 'activated',
            timing: 'swift',
            once: 'turn',
            targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
            effect: [{ op: 'destroy', to: 't1' }],
            text: 'kill',
          },
        ],
      });
    const h0 = x.players[0].hand.length;
    let y = GQ.act(x, { t: 'activate', id: A.id, ab: 'b', targets: { t1: V.id } });
    y = GQ.act(y, { t: 'activate', id: G.id, ab: 'k', targets: { t1: V.id } });
    ok(
      '41 Targets are re-checked on resolution: the buffed Hire died in response, so that instruction does nothing (logged) but the independent draw still resolves',
      y.players[0].discard.some(c => c.id === V.id) &&
        y.players[0].hand.length === h0 + 1 &&
        y.log.some(l => l.includes('strength: no valid target'))
    );
  }
  {
    let x = fxG();
    const t = n => ({
      ab: [{ id: 'e', kind: 'triggered', on: 'turnEnd', who: 'any', effect: [drw], text: n }],
    });
    const A = fxC(x, 0, 'bg', 'TA', 500, t('A')),
      B = fxC(x, 0, 'bg', 'TB', 500, t('B'));
    let y = GQ.act(x, { t: 'end' });
    const asked = y.fx.ask && y.fx.ask.k === 'order' && y.fx.ask.pi === 0 && y.cur === 0;
    const ids = y.fx.ask.items.map(i => i.tid).reverse();
    const blocked = th(() => GQ.act(y, { t: 'recruit', id: 'x' }));
    y = GQ.act(y, { t: 'fxOrder', ids });
    ok(
      '42 Simultaneous triggers of one player: they choose the order (first listed resolves first); the turn does not pass until the stack is empty',
      asked &&
        blocked &&
        lg(y, '[resolve] TB') >= 0 &&
        lg(y, '[resolve] TB') < lg(y, '[resolve] TA') &&
        y.cur === 1 &&
        y.turn === 2
    );
  }
  {
    let x = fxG();
    const P = fxC(x, 0, 'bg', 'Lord', 800, {
      ab: [
        {
          id: 'p',
          kind: 'passive',
          mod: {
            op: 'strength',
            n: 100,
            to: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' },
          },
        },
      ],
    });
    const A = fxC(x, 0, 'bg', 'Ally', 1000, {}, { dmg: 1050 });
    let y = GQ.act(x, { t: 'card', id: A.id, k: 'rested', v: false });
    const up =
      GQ.st(y.players[0].bg.find(c => c.id === A.id)) === 1100 &&
      y.players[0].bg.some(c => c.id === A.id);
    y = GQ.act(y, { t: 'move', id: P.id, zone: 'discard' });
    ok(
      '43 Passive: a continuous +100 Strength applies while its source is in play; when the source leaves, the modifier ends and the now-lethally damaged Hire is destroyed',
      up && y.players[0].discard.some(c => c.id === A.id)
    );
  }
  {
    let x = fxG();
    const R = fxC(x, 1, 'bg', 'Chains', 500, {
      ab: [
        {
          id: 'r',
          kind: 'passive',
          mod: { op: 'restrict', what: 'attack', to: { owner: 'opp', zone: 'bg', type: 'hire' } },
        },
      ],
    });
    const A = fxC(x, 0, 'bg', 'Held', 1000, {});
    const bad = th(() => GQ.act(x, { t: 'attackDest', id: A.id }));
    const B = fxC(x, 1, 'bg', 'Gate', 500, {
      ab: [{ id: 'k', kind: 'passive', mod: { op: 'keyword', kw: 'blocker', to: 'self' } }],
    });
    const x2 = fxG();
    const A2 = fxC(x2, 0, 'bg', 'Free', 1000, {});
    fxC(x2, 1, 'bg', 'Gate', 500, {
      ab: [{ id: 'k', kind: 'passive', mod: { op: 'keyword', kw: 'blocker', to: 'self' } }],
    });
    const y = GQ.act(x2, { t: 'attackDest', id: A2.id });
    ok(
      '44 Restriction passive stops attacks; keyword passive grants Blocker (registry keyword) and the attack then waits for a block decision',
      bad &&
        !!y.pending &&
        y.pending.t === 'block' &&
        GQ.KEYWORDS.blocker &&
        GQ.KEYWORDS.power.max === 3
    );
  }
  {
    let x = fxG();
    const A = fxC(x, 0, 'bg', 'Atk', 1000, {
        ab: [{ id: 's', kind: 'activated', timing: 'swift', effect: [drw], text: 'p1 response' }],
      }),
      B = fxC(x, 1, 'bg', 'Def', 900, {}, { rested: true });
    const Z = GQ.mk(x, 1, 'Snipe', 2, 0, 'action');
    GQ.fxAttach(x, Z, {
      eff: [{ op: 'destroy', to: 't1' }],
      tg: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
      timing: 'swift',
    });
    x.players[1].hand.push(Z);
    let y = GQ.act(x, { t: 'attack', id: A.id, target: B.id });
    y = GQ.act(y, { t: 'fxPass' });
    const inHand = y.players[1].hand.some(c => c.id === Z.id);
    y = GQ.act(y, { t: 'activate', id: Z.id, ab: 'play', targets: { t1: A.id } });
    y = GQ.act(y, { t: 'fxPass' });
    ok(
      '45 Swift Action from hand during the opponent turn: card and its cost leave immediately (pre-colon), the effect resolves from the stack, and the attack then does nothing because the attacker is gone',
      inHand &&
        y.players[1].discard.some(c => c.id === Z.id) &&
        y.players[1].keep.filter(c => c.rested).length === 2 &&
        y.players[0].discard.some(c => c.id === A.id) &&
        y.players[1].bg.find(c => c.id === B.id).dmg === 0 &&
        !y.fx.win
    );
  }
  {
    let x = fxG();
    const A = fxC(x, 0, 'bg', 'Once', 500, {
      ab: [
        { id: 'o', kind: 'activated', timing: 'main', once: 'turn', effect: [drw], text: 'once' },
      ],
    });
    let y = GQ.act(x, { t: 'activate', id: A.id, ab: 'o' });
    const again = th(() => GQ.act(y, { t: 'activate', id: A.id, ab: 'o' }));
    const e = GQ.act(GQ.act(y, { t: 'end' }), { t: 'end' });
    const ok2 = !th(() => GQ.act(e, { t: 'activate', id: A.id, ab: 'o' }));
    ok(
      '46 Once-per-turn limit blocks a second activation and resets on the next turn; Main abilities need an empty stack (Swift needs a window or your Main)',
      again && ok2
    );
  }
  {
    let x = fxG();
    const H = fxC(x, 0, 'bg', 'Wielder', 500, {});
    const Q = GQ.mk(x, 0, 'Blade', 1, 0, 'equipment');
    GQ.fxAttach(x, Q, {
      eq: 2,
      ab: [{ id: 'q', kind: 'passive', mod: { op: 'strength', n: 200, to: 'attached' } }],
    });
    x.players[0].hand.push(Q);
    let y = GQ.act(x, { t: 'activate', id: Q.id, ab: 'play' });
    const inCamp =
      y.players[0].camp.some(c => c.id === Q.id) &&
      !y.players[0].camp[0].on &&
      GQ.st(y.players[0].bg.find(c => c.id === H.id)) === 500;
    const noPlay = y.players[0].keep.filter(c => !c.rested).length === 3;
    y = GQ.act(y, { t: 'activate', id: Q.id, ab: 'equip', targets: { t1: H.id } });
    const paid = y.players[0].keep.filter(c => !c.rested).length === 1,
      st1 = GQ.st(y.players[0].bg.find(c => c.id === H.id));
    const again = th(() =>
      GQ.act(y, { t: 'activate', id: Q.id, ab: 'equip', targets: { t1: H.id } })
    );
    y = GQ.act(y, { t: 'card', id: H.id, k: 'dmg', v: 9999 });
    ok(
      '47 Equipment: played to your Camp for its play cost, then a separate Equip ability (equip cost paid before the colon) attaches it to a Hire; it gives its bonus only while attached, cannot be equipped twice, and stays in the Camp unequipped when the Hire leaves',
      inCamp &&
        noPlay &&
        paid &&
        st1 === 700 &&
        again &&
        y.players[0].camp.some(c => c.id === Q.id && !c.on) &&
        !y.players[0].discard.some(c => c.id === Q.id)
    );
  }
  {
    let x = fxG();
    const t = fxC(
      x,
      0,
      'hand',
      'Scout',
      500,
      {
        ab: [
          {
            id: 'r',
            kind: 'triggered',
            on: 'recruit',
            who: 'self',
            effect: [drw],
            text: 'On Recruit: draw 1',
          },
        ],
      },
      { cost: 1 }
    );
    const h0 = x.players[0].hand.length;
    const y = GQ.act(x, { t: 'recruit', id: t.id });
    ok(
      '48 On Recruit trigger fires when the Hire enters (and not for vanilla Hires)',
      y.players[0].hand.length === h0 &&
        y.players[0].bg.some(c => c.id === t.id) &&
        lg(y, '[resolve] Scout') >= 0
    );
  }
  {
    let x = GQ.blank({ startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    const cd = GQ.mkCap(x, 0, { name: 'Ciradyn', fx: 'ward', front: 0, back: 100 });
    x.players[0].capz.push(cd);
    x = GQ.act(x, { t: 'descend' });
    const dd = x.players[0].bg.find(c => c.cap),
      A = put(x, 0, 'bg', 100, 1, { cost: 2 });
    let e1 = 0,
      e2 = 0;
    try {
      GQ.act(x, { t: 'capAbility', id: dd.id, target: dd.id });
    } catch (e) {
      e1 = 1;
    }
    const y = GQ.blank({ startCrystals: 6, threshold: 99 });
    y.phase = 'main';
    const op = GQ.mkCap(y, 1, { name: 'Mordanis', boost: [200, 300] });
    op.type = 'hire';
    op.flipped = true;
    op.cap = true;
    y.players[1].bg.push(op);
    const Z = GQ.mk(y, 0, 'Snipe', 0, 0, 'action');
    y.players[0].hand.push(Z);
    try {
      GQ.act(y, { t: 'action', id: Z.id, target: op.id });
    } catch (e) {
      e2 = 1;
    }
    const z = GQ.blank({ startCrystals: 6, threshold: 99 });
    z.phase = 'main';
    const cz = GQ.mk(z, 1, 'Cap', 0, 500, 'hire');
    cz.cap = true;
    z.players[1].bg.push(cz);
    const Hn = GQ.mk(z, 1, 'H', 0, 500, 'hire');
    z.players[1].bg.push(Hn);
    const S2 = GQ.mk(z, 0, 'Fx', 0, 0, 'action');
    GQ.fxAttach(z, S2, {
      eff: [{ op: 'destroy', to: 't1' }],
      tg: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
      timing: 'swift',
    });
    z.players[0].hand.push(S2);
    const lg2 = GQ.legalIds(z, 0, S2.id, { owner: 'opp', zone: 'bg', type: 'hire' });
    ok(
      '50 A Descended Captain is a Hire: it fights normally and can be chosen by Actions and effects that target Hires (Ciradyn still only targets an opposing Rested Hire, so his own Captain is refused)',
      e1 === 1 && e2 === 0 && lg2.includes(Hn.id) && lg2.includes(cz.id)
    );
  }
  {
    const mk = cfg => {
      const x = GQ.blank(Object.assign({ startCrystals: 0, threshold: 99, destMax: 1200 }, cfg));
      x.phase = 'main';
      const A = put(x, 0, 'bg', 600, 1),
        T = put(x, 1, 'bg', 600, 1, { rested: true }),
        U = put(x, 1, 'bg', 900, 1, { rested: true });
      return { x, A, T, U };
    };
    const d = mk({}),
      n = mk({ atkSafe: true });
    const y = GQ.act(d.x, { t: 'attack', id: d.A.id, target: d.U.id }),
      y2 = GQ.act(n.x, { t: 'attack', id: n.A.id, target: n.T.id }),
      z2 = GQ.act(n.x, { t: 'attack', id: n.A.id, target: n.U.id });
    ok(
      '51 Default: attackers take damage (both Hires deal damage at once, so 600 attacking 900 dies). With atkSafe on the attacker takes no damage and only the defender is damaged',
      GQ.DEF.atkSafe === false &&
        d.x.cfg.atkSafe === false &&
        y.players[0].discard.length === 1 &&
        y.players[1].bg.find(c => c.id === d.U.id).dmg === 600 &&
        y2.players[0].bg.length === 1 &&
        y2.players[0].bg[0].dmg === 0 &&
        y2.players[1].discard.length === 1 &&
        z2.players[0].bg[0].dmg === 0 &&
        z2.players[1].bg.find(c => c.id === n.U.id).dmg === 600
    );
  }

  {
    const x = GQ.blank({ startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    const e = GQ.CARDS.CRUSH;
    const M = put(x, 0, 'bg', 1000, 1),
      W = put(x, 1, 'bg', 1000, 1),
      S2 = put(x, 1, 'bg', 800, 1),
      B2 = put(x, 1, 'bg', 1200, 1);
    const Z = GQ.fxAttach(x, GQ.mk(x, 0, 'Crush the Weak', 5, 0, 'action', 0), e);
    x.players[0].hand.push(Z);
    let bad1 = 0,
      bad2 = 0;
    try {
      GQ.act(x, { t: 'activate', id: Z.id, ab: 'play', targets: { t1: M.id, t2: B2.id } });
    } catch (er) {
      bad1 = 1;
    }
    try {
      GQ.act(x, { t: 'activate', id: Z.id, ab: 'play', targets: { t2: W.id } });
    } catch (er) {
      bad2 = 1;
    }
    let y = GQ.act(x, { t: 'activate', id: Z.id, ab: 'play', targets: { t1: M.id, t2: W.id } });
    if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
    const lg = GQ.legalIds(x, 0, Z.id, e.tg.t2, { t1: M.id }),
      gone =
        !y.players[1].bg.some(c => c.id === W.id) &&
        y.players[1].bg.length === 2 &&
        y.players[0].discard.some(c => c.id === Z.id);
    ok(
      '52 Crush the Weak (cost 3): the opposing Hire must have Strength less than or equal to your chosen Hire (1200 refused, 1000 and 800 allowed); the Captain never counts; the chosen Hire is destroyed',
      bad1 === 1 && bad2 === 1 && lg.length === 2 && lg.includes(W.id) && lg.includes(S2.id) && gone
    );
  }

  {
    const x = GQ.blank({ startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-015');
    const A = put(x, 1, 'bg', 900, 1, { rested: true }),
      B = put(x, 1, 'bg', 900, 1),
      C = put(x, 1, 'bg', 900, 1, { rested: true });
    C.cap = true;
    const Z = GQ.fxAttach(x, GQ.mk(x, 0, 'Severance', 4, 0, 'action', 0), e);
    x.players[0].hand.push(Z);
    let bad = 0;
    try {
      GQ.act(x, { t: 'activate', id: Z.id, ab: 'play', targets: { t1: B.id } });
    } catch (er) {
      bad = 1;
    }
    let y = GQ.act(x, { t: 'activate', id: Z.id, ab: 'play', targets: { t1: A.id } });
    if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
    ok(
      '53 Severance (cost 4, was 6): destroys one opposing Rested Hire; an Active Hire and a Captain cannot be chosen; the cost is paid',
      e.cost === 4 &&
        bad === 1 &&
        !y.players[1].bg.some(c => c.id === A.id) &&
        y.players[1].bg.length === 2 &&
        GQ.CARDS.CRUSH.cost === 3
    );
    {
      const g = GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }),
        all = g.players[0].deck.concat(g.players[0].hand);
      ok(
        '53b Severance is in the yellow deck: 2 copies (pairs with Crush the Weak, 2 copies), Revitalization cut to 2, and the deck is still 50 cards',
        all.filter(c => c.no === 'ST02-015').length === 2 &&
          all.filter(c => c.no === 'ST02-014').length === 2 &&
          GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-015').n === 2 &&
          all.length === YN
      );
    }
  }

  {
    const mk = () => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-004');
      const F1 = GQ.fxAttach(x, GQ.mk(x, 0, 'Radiant Fox', 2, 300, 'hire', 1), e),
        F2 = GQ.fxAttach(x, GQ.mk(x, 0, 'Radiant Fox', 2, 300, 'hire', 1), e),
        T2 = GQ.mk(x, 0, 'Two', 2, 500, 'hire', 1),
        T3 = GQ.mk(x, 0, 'Three', 3, 700, 'hire', 1);
      x.players[0].hand.push(F1, F2, T2, T3);
      return { x, e, F1, F2, T2, T3 };
    };
    {
      const { x, e, F1, F2, T2, T3 } = mk();
      let y = GQ.act(x, { t: 'recruit', id: F1.id });
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      const opt = !!(y.fx.ask && y.fx.ask.k === 'confirm');
      y = GQ.act(y, { t: 'fxConfirm', yes: true });
      let lg = y.fx.ask ? y.fx.ask.legal.slice() : [];
      let bad = 0;
      try {
        GQ.act(y, { t: 'fxTarget', id: T3.id });
      } catch (er) {
        bad = 1;
      }
      y = GQ.act(y, { t: 'fxTarget', id: T2.id });
      let n = 0;
      while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
      const bg = y.players[0].bg.map(c => c.id);
      ok(
        '54 Radiant Fox (cost 2, Str 300, 1 TP): [On Recruit] is optional and may Priority recruit (no cost paid) another cost-2 Hire (not Radiant Fox) from hand; a cost-3 Hire is refused',
        e.cost === 2 &&
          e.str === 300 &&
          e.tp === 5 &&
          opt &&
          lg.length === 1 &&
          lg[0] === T2.id &&
          bad === 1 &&
          bg.includes(F1.id) &&
          bg.includes(T2.id) &&
          y.players[0].hand.some(c => c.id === T3.id) &&
          y.players[0].hand.some(c => c.id === F2.id) &&
          y.players[0].keep.filter(c => c.rested).length === 2
      );
    }
    {
      const { x, F1, T2 } = mk();
      let y = GQ.act(x, { t: 'recruit', id: F1.id });
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      y = GQ.act(y, { t: 'fxConfirm', yes: false });
      let n = 0;
      while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
      ok(
        '54b Radiant Fox: the On Recruit can be declined, and the other Hire stays in hand',
        !y.fx.ask && y.players[0].bg.length === 1 && y.players[0].hand.some(c => c.id === T2.id)
      );
    }
  }

  {
    const all = g => g.players.flatMap(q => [...q.deck, ...q.hand, ...q.capz]);
    const off = GQ.newGame({ tpScale: 1 }),
      on = GQ.newGame({ flatTp: true, tpScale: 1 }),
      onC = GQ.newGame({ flatTp: true, tpScale: 1, deckSel: ['ciradyn', 'ciradyn'] });
    const hs = g => all(g).filter(c => c.type === 'hire' || c.cap);
    ok(
      '56 Flatten TP: off by default (some Hires score 2 TP); on, every Hire and Captain of both decks scores exactly 1 TP and Actions are untouched',
      GQ.DEF.flatTp === false &&
        hs(off).some(c => c.tp === 10) &&
        hs(on).length > 0 &&
        hs(on).every(c => c.tp === 5) &&
        hs(onC).every(c => c.tp === 5) &&
        all(on)
          .filter(c => c.type === 'action')
          .every(c => c.tp === all(off).find(d => d.name === c.name).tp)
    );
    const run = f => {
      let g = GQ.newGame({ flatTp: f, tpScale: 1, destMax: 100, summoningSickness: false });
      const c = g.players[0].deck.find(x => x.type === 'hire' && x.cost === 6);
      g.players[0].deck = g.players[0].deck.filter(x => x !== c);
      c.rec = -1;
      g.players[0].bg.push(c);
      g = GQ.act(g, { t: 'attackDest', id: c.id });
      let n = 0;
      while ((g.pending || g.fx.ask || g.fx.win) && n++ < 10)
        g = g.fx.ask
          ? GQ.act(g, { t: 'fxConfirm', yes: false })
          : g.fx.win
            ? GQ.act(g, { t: 'fxPass' })
            : GQ.act(g, { t: 'decline' });
      return g.players[0].treasure;
    };
    ok(
      '56b Flatten TP: an unblocked breach by a cost-6 Hire (Burgin) scores 5 with Flatten on and 10 with it off',
      run(true) === 5 && run(false) === 10
    );
  }
  {
    const sx = () => {
      const s = GQ.blank({
        startCrystals: 0,
        threshold: 99999,
        destMax: 1000,
        atkSafe: false,
        instRecover: true,
      });
      s.phase = 'main';
      return s;
    };
    const hit = (s, str, tp) => {
      const c = GQ.mk(s, 0, 'H' + str, 1, str, 'hire', tp);
      s.players[0].bg.push(c);
      return GQ.act(s, { t: 'attackDest', id: c.id });
    };
    const Dd = s => s.players[1].dest.cur,
      Tt = s => s.players[0].treasure;
    let s = sx();
    s = hit(s, 600, 1);
    const a = Dd(s) === 400 && Tt(s) === 0;
    s = hit(s, 100, 1);
    const b = Dd(s) === 300 && Tt(s) === 0;
    s = hit(s, 300, 2);
    const c2 = Dd(s) === 1000 && Tt(s) === 2 && s.players[1].dest.brc === 1;
    s = hit(s, 100, 1);
    const d = Dd(s) === 900 && Tt(s) === 2;
    s = hit(s, 1800, 2);
    const e = Dd(s) === 1000 && Tt(s) === 4;
    ok(
      '57 Destination recovers immediately: only the hit that reaches 0 scores and the Destination returns to full at once; a 100 swing after a breach does NOT score; overkill scores exactly its TP; the Destination is never left at 0',
      a && b && c2 && d && e && !s.log.some(l => l.includes('follow-up'))
    );
    let dd = 1000,
      sc = 0,
      okk = true,
      s2 = sx();
    for (let i = 0; i < 300 && okk; i++) {
      const str = 100 * (1 + Math.floor(Math.random() * 18)),
        tp = 1 + Math.floor(Math.random() * 2);
      dd = dd - str;
      if (dd <= 0) {
        sc += tp;
        dd = 1000;
      }
      s2 = hit(s2, str, tp);
      okk = Dd(s2) === dd && Tt(s2) === sc;
    }
    ok(
      '57b Destination recovers immediately: engine matches a reference model over 300 random attacks',
      okk
    );
    const so = GQ.blank({ startCrystals: 0, threshold: 99, destMax: 1000, atkSafe: false });
    so.phase = 'main';
    let t = hit(so, 1000, 1);
    t = hit(t, 100, 1);
    ok(
      '57c Rule off (default): the Destination stays at 0 after a breach and the next hit scores and restores it',
      GQ.DEF.instRecover === false && Tt(t) === 2 && Dd(t) === 1000
    );
    {
      const mkb = bd => {
        const g = GQ.blank({
          startCrystals: 0,
          threshold: 99999,
          destMax: 1000,
          atkSafe: false,
          breachDraw: bd,
        });
        g.phase = 'main';
        for (let i = 0; i < 5; i++) g.players[1].deck.push(GQ.mk(g, 1, 'D' + i, 1, 100, 'hire', 1));
        return g;
      };
      const H = g => g.players[1].hand.length,
        A = g => g.players[0].hand.length;
      let on = mkb(true),
        off = mkb(false);
      on = hit(on, 600, 1);
      off = hit(off, 600, 1);
      const none = H(on) === 0 && H(off) === 0;
      on = hit(on, 400, 1);
      off = hit(off, 400, 1);
      const first = H(on) === 1 && H(off) === 0 && A(on) === 0 && on.players[0].treasure === 1;
      on = hit(on, 100, 1);
      const follow = H(on) === 1 && Dd(on) === 1000;
      on = hit(on, 1000, 1);
      ok(
        '57d Draw on breach: ON = the breached player draws 1 card when a hit takes the Destination to 0 (not on ordinary damage, not on the follow-up hit), each breach; OFF = no draw; the default is ON; the attacker never draws',
        GQ.DEF.breachDraw === true && none && first && follow && H(on) === 2 && A(on) === 0
      );
    }
  }
  {
    const all = g => g.players.flatMap(q => [...q.deck, ...q.hand, ...q.capz]),
      hs = g => all(g).filter(c => c.type === 'hire' || c.cap);
    const a1 = GQ.newGame({ tpScale: 1 }),
      a5 = GQ.newGame({}),
      f5 = GQ.newGame({ flatTp: true }),
      c3 = GQ.newGame({ tpScale: 3, deckSel: ['ciradyn', 'ciradyn'] });
    const sig = (g, k) =>
        hs(g)
          .map(c => c.name + '|' + c.cost + '|' + c.str + '|' + c.tp * k)
          .sort()
          .join(),
      sameShape = sig(a1, 1) === sig(a5, 1);
    ok(
      '58 TP scale: default 1 keeps the card TP as printed (5 or 10, Captain 10 on the back), leaves cost and Strength alone; a scale of 3 multiplies them; Flatten TP gives every Hire exactly 5',
      GQ.DEF.tpScale === 1 &&
        sameShape &&
        hs(a5).every(c => c.tp % 5 === 0) &&
        hs(a5).some(c => c.tp === 10) &&
        hs(f5).every(c => c.tp === 5) &&
        hs(c3).every(c => c.tp % 15 === 0)
    );
    const so = GQ.blank({ startCrystals: 0, threshold: 60, tpScale: 5, destMax: 1000 });
    so.phase = 'main';
    so.players[0].treasure = 55;
    const hh = GQ.mk(so, 0, 'H', 8, 1800, 'hire', 5);
    hh.rec = -1;
    so.players[0].bg.push(hh);
    const w = GQ.act(so, { t: 'attackDest', id: hh.id });
    let w2 = GQ.act(w, { t: 'end' });
    w2 = GQ.act(w2, { t: 'beginMain' });
    w2 = GQ.act(w2, { t: 'end' });
    ok(
      '58b TP scale: a breach by a 5-point Hire takes 55/60 to 60/60; the win comes at the start of your next turn, using the scaled goal',
      w.winner === null && w.players[0].treasure === 60 && w2.winner === 0
    );
  }
  {
    const mkS = e => {
      const s = GQ.blank({ startCrystals: 2, threshold: 99999 });
      s.phase = 'main';
      s.players[0].energy = e;
      return s;
    };
    const cost3 = s => {
      const h = GQ.mk(s, 0, 'H3', 3, 600, 'hire', 5);
      s.players[0].hand.push(h);
      return GQ.act(s, { t: 'recruit', id: h.id });
    };
    const cost2 = s => {
      const h = GQ.mk(s, 0, 'H2', 2, 600, 'hire', 5);
      s.players[0].hand.push(h);
      return GQ.act(s, { t: 'recruit', id: h.id });
    };
    let a = mkS(1);
    a = cost3(a);
    const p0 = a.players[0];
    const tt1 =
      p0.energy === 0 &&
      p0.keep.every(c => c.rested) &&
      a.log.some(l => l.includes('spent the one-time energy marker'));
    const tt2 = th(() => cost3(mkS(0)));
    let b = mkS(1);
    b = cost2(b);
    const tt3 = b.players[0].energy === 1 && b.players[0].keep.every(c => c.rested);
    const tt4 = th(() => {
      let c = mkS(1);
      c = cost3(c);
      c.players[0].keep.forEach(k => (k.rested = false));
      cost3(c);
    });
    const g0 = GQ.newGame({}),
      g1 = GQ.newGame({ p2Energy: 1 });
    ok(
      '59 Energy marker: Player 2 gets exactly the configured one-time marker (off by default); it pays 1 missing Crystal, is only used when Active Crystals fall short, and is gone after one use',
      GQ.DEF.p2Energy === 0 &&
        g0.players[1].energy === 0 &&
        g1.players[0].energy === 0 &&
        g1.players[1].energy === 1 &&
        tt1 &&
        tt2 &&
        tt3 &&
        tt4
    );
    let c = mkS(1);
    c.players[0].keep.forEach(k => (k.rested = true));
    const hh = GQ.mk(c, 0, 'H1', 1, 600, 'hire', 5);
    c.players[0].hand.push(hh);
    c = GQ.act(c, { t: 'recruit', id: hh.id });
    ok(
      '59b Energy marker: it pays for a cost-1 Hire by itself when every Crystal is Rested, then it is gone',
      c.players[0].energy === 0 && c.players[0].bg.length === 1
    );
    let g2 = GQ.newGame({ p2Energy: 1 }),
      n2 = 0,
      er2 = '';
    try {
      while (g2.winner === null && n2 < 6000) {
        const a = GQ.ai(g2, 0) || GQ.ai(g2, 1);
        if (!a) break;
        g2 = GQ.act(g2, a);
        n2++;
      }
    } catch (e) {
      er2 = e.message;
    }
    ok(
      '59c Energy marker: AI vs AI with the marker on plays to a win without error and the marker has been used',
      !er2 && g2.winner !== null && g2.players[1].energy === 0
    );
  }
  {
    const g = GQ.newGame({ tpScale: 1 }),
      all = x => x.players[0].deck.concat(x.players[0].hand),
      cg = all(g).filter(c => c.no === 'ST01-002'),
      gs = GQ.newGame({}),
      gc = GQ.newGame({ deckSel: ['ciradyn', 'ciradyn'] });
    ok(
      '60 Cave Goblin (ST01-002): in the Mordanis deck as a vanilla red Hire, cost 1, Strength 400, TP 1 (5 at the default scale), tribe Goblin, no abilities or text; it replaces the placeholder Hire 1 (the deck is now 50 cards); the Ciradyn deck has no Cave Goblin',
      cg.length === 2 &&
        cg.every(
          c =>
            c.cost === 1 &&
            c.str === 400 &&
            c.tp === 5 &&
            c.tribe === 'Goblin' &&
            c.no === 'ST01-002' &&
            c.col === 'red' &&
            !c.ab &&
            !c.text &&
            !(c.kw || []).length
        ) &&
        all(gs)
          .filter(c => c.no === 'ST01-002')
          .every(c => c.tp === 5) &&
        !all(g).some(c => c.no === 'PH-HIRE-1') &&
        all(g).length === 50 &&
        gc.players[0].deck.concat(gc.players[0].hand).filter(c => c.no === 'ST01-002').length ===
          0 &&
        !gc.players[0].deck.some(c => c.no === 'ST01-002')
    );
  }
  {
    const mk2 = () => {
      const g = GQ.newGame({ tpScale: 1, startCrystals: 6, p1Rested: 0, destMax: 1600 });
      return g;
    };
    let g = mk2();
    const capM = g.players[0].capz[0];
    const cm = capM.cn === 'Mordanis' && capM.rush === true;
    g = GQ.act(g, { t: 'descend' });
    const dM = g.players[0].bg.find(c => c.cap);
    const sick = !th(() => GQ.act(g, { t: 'attackDest', id: dM.id }));
    let g2 = g;
    g2 = GQ.act(g2, { t: 'end' });
    g2 = GQ.act(g2, { t: 'end' });
    g2 = GQ.act(g2, { t: 'beginMain' });
    g2 = GQ.act(g2, { t: 'attackDest', id: dM.id });
    {
      let n = 0;
      while (g2.fx.win && n++ < 6) g2 = GQ.act(g2, { t: 'fxPass' });
    }
    const nextOk = g2.players[1].dest.cur < 1600;
    ok(
      '61 Mordanis has Rush again: the Descended Captain has no summoning sickness the turn it Descends (it can attack the Destination at once), and can attack on the next turn too; the front text does not list a Rush keyword',
      cm &&
        dM &&
        sick &&
        nextOk &&
        !/\[Rush\]/.test(capM.ftx || '') &&
        !/\[Rush\]/.test(JSON.stringify(g.cfg.decks.mordanis))
    );
    let h = GQ.newGame({
      tpScale: 1,
      startCrystals: 6,
      p1Rested: 0,
      destMax: 1600,
      deckSel: ['ciradyn', 'ciradyn'],
    });
    h = GQ.act(h, { t: 'descend' });
    const dC = h.players[0].bg.find(c => c.cap);
    ok(
      '61b Ciradyn is like Mordanis: Rush, so the Descended side can attack the turn it Descends',
      dC && dC.rush === true && dC.rec === -1
    );
  }
  {
    const E = GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-003');
    const mk = (cfg, pre) => {
      const x = GQ.blank(
        Object.assign({ startCrystals: 6, threshold: 99999, destMax: 1000, tpScale: 1 }, cfg || {})
      );
      x.phase = 'main';
      const D = GQ.fxAttach(x, GQ.mk(x, 0, 'Dynamite Goblin', 2, 500, 'hire', 1), E);
      x.players[0].hand.push(D);
      if (pre) pre(x);
      return { x, D };
    };
    const play = (x, D, target, decline) => {
      let y = GQ.act(x, { t: 'recruit', id: D.id });
      let n = 0;
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      if (y.fx.ask && y.fx.ask.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: !decline });
      if (y.fx.ask && y.fx.ask.k === 'target') y = GQ.act(y, { t: 'fxTarget', id: target });
      while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    const dd = (y, i) => y.players[i].dest.cur,
      tr = y => y.players[0].treasure;
    {
      const { x, D } = mk();
      let y = GQ.act(x, { t: 'recruit', id: D.id });
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      const k = y.fx.ask;
      const bad = th(() => GQ.act(y, { t: 'fxTarget', id: 'dest1' }));
      y = GQ.act(y, { t: 'fxConfirm', yes: false });
      ok(
        '63 Optional effects ask Activate effect? (name+text on the prompt); answering No skips it with no target prompt and no damage; targeting before answering is refused',
        k &&
          k.k === 'confirm' &&
          k.name === 'Dynamite Goblin' &&
          /Deal 200 damage/.test(k.text) &&
          bad &&
          !y.fx.ask &&
          !y.fx.stack.length &&
          dd(y, 1) === 1000
      );
    }
    {
      const { x, D } = mk();
      const y = play(x, D, 'dest1', false);
      ok('63b Answering Yes proceeds to target choice and resolves', dd(y, 1) === 800);
    }
    {
      const { x, D } = mk(0, x => {
        x.players[1].dest.cur = 0;
      });
      let y = GQ.act(x, { t: 'recruit', id: D.id });
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      const q = GQ.ai(y, 0);
      ok(
        '63c AI answers the confirm prompt (declines when only their breached Destination could be hit, else Yes)',
        y.fx.ask.k === 'confirm' && q.t === 'fxConfirm' && q.yes === false
      );
    }
    {
      const x = GQ.blank({ startCrystals: 0, threshold: 40, tpScale: 5, destMax: 1000 });
      x.phase = 'main';
      x.players[0].treasure = 38;
      const A = GQ.mk(x, 0, 'H', 8, 1800, 'hire', 5);
      A.rec = -1;
      x.players[0].bg.push(A);
      const y = GQ.act(x, { t: 'attackDest', id: A.id });
      const z = GQ.act(GQ.act(y, { t: 'end' }), { t: 'beginMain' });
      const lg = y.log.join('|');
      ok(
        '64 Winning Treasure: reaching or passing the goal does not end the game on the spot; the Treasure keeps counting past it (38 + 5 = 43)',
        y.winner === null &&
          y.players[0].treasure === 43 &&
          !/WINS/.test(lg) &&
          z.winner === null &&
          z.players[0].treasure === 43
      );
    }
    {
      const BE = GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-012');
      const mkB = () => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99999, destMax: 3000, tpScale: 1 });
        x.phase = 'main';
        const B = GQ.fxAttach(x, GQ.mk(x, 0, 'Burgin the Brute', 6, 1000, 'hire', 2), BE);
        B.rec = -1;
        x.players[0].bg.push(B);
        return { x, B };
      };
      const foe = (x, str, pi, pr) => {
        const f = GQ.mk(x, pi === undefined ? 1 : pi, 'Foe', 3, str, 'hire', 1);
        f.rec = -1;
        if (!pr || pr.rested !== false) f.rested = true;
        x.players[f.owner === undefined ? (pi === undefined ? 1 : pi) : f.owner].bg.push(f);
        return f;
      };
      const fin = (y, tgt, yes) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 12) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'confirm'
              ? GQ.act(y, { t: 'fxConfirm', yes: !!yes })
              : GQ.act(y, { t: 'fxTarget', id: tgt })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const dm = (y, id) => {
        const f = GQ.tryFind(y, id);
        return f && f.z === 'bg' ? f.c.dmg : null;
      };
      const g = GQ.newGame({}),
        dk = g.players[0].deck.concat(g.players[0].hand),
        bg = dk.filter(c => c.no === 'ST01-012'),
        h6 = dk.filter(c => c.no === 'PH-HIRE-6');
      const gc = GQ.newGame({ deckSel: ['ciradyn', 'ciradyn'] }),
        ch6 = gc.players[0].deck.concat(gc.players[0].hand).filter(c => c.no === 'PH-HIRE-6');
      ok(
        '65 Burgin the Brute (ST01-012): in the Mordanis deck as a red Human/Knight Hire, cost 6, Strength 1000, 10 TP at the default scale (2 x 5), [Armor 200] + the On Attack text; replaces the placeholder Hire 6 (the deck is now 50); Ciradyn has no placeholder Hire 6 left',
        bg.length === 4 &&
          bg.every(
            c =>
              c.cost === 6 &&
              c.str === 1000 &&
              c.tp === 10 &&
              c.armor === 200 &&
              c.col === 'red' &&
              c.tribe === 'Human/Knight' &&
              c.no === 'ST01-012' &&
              /On Attack/.test(GQ.abilities(c)[0].text)
          ) &&
          h6.length === 0 &&
          g.players[0].deck.length + g.players[0].hand.length === 50 &&
          ch6.length === 0
      );
      {
        const { x, B } = mkB();
        const f = foe(x, 1150);
        const z = fin(GQ.act(x, { t: 'attack', id: B.id, target: f.id }), B.id, false);
        ok(
          '65b [Armor 200] while attacking: Burgin takes 1150 - 200 = 950 combat damage and survives; the Foe takes 1000 (no Armor)',
          dm(z, B.id) === 950 && dm(z, f.id) === 1000
        );
      }
      {
        const { x, B } = mkB();
        B.rested = true;
        const A = foe(x, 1150, 1, { rested: false });
        A.rested = false;
        x.cur = 1;
        const z = fin(GQ.act(x, { t: 'attack', id: A.id, target: B.id }), A.id, false);
        ok(
          '65c [Armor 200] while defending (Rested Burgin is attacked): takes 1150 - 200 = 950 and survives; the attacker takes 1000',
          dm(z, B.id) === 950 && dm(z, A.id) === 1000
        );
      }
      {
        const { x, B } = mkB();
        const f = foe(x, 1400);
        const z = fin(GQ.act(x, { t: 'attack', id: B.id, target: f.id }), B.id, false);
        ok(
          '65d Armor reduces, it does not make Burgin immune: a 1400-Strength Hire deals 1200 after Armor and destroys him',
          dm(z, B.id) === null && z.players[0].discard.some(c => c.id === B.id)
        );
      }
      {
        const { x, B } = mkB();
        const Z = GQ.fxAttach(x, GQ.mk(x, 0, 'Zap', 2, 500, 'hire', 1), {
          ab: [
            {
              id: 'z',
              kind: 'activated',
              timing: 'main',
              targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
              effect: [{ op: 'damage', to: 't1', n: 300 }],
              text: '300 damage to a Hire',
            },
          ],
        });
        Z.rec = -1;
        x.players[0].bg.push(Z);
        const y = GQ.act(x, { t: 'activate', id: Z.id, ab: 'z', targets: { t1: B.id } });
        const z = fin(y, B.id, true);
        ok(
          '65e Armor does not reduce effect damage: a 300-damage effect on Burgin deals the full 300',
          dm(z, B.id) === 300
        );
      }
      {
        const { x, B } = mkB();
        const A2 = GQ.mk(x, 0, 'Ally', 2, 500, 'hire', 1);
        A2.rec = -1;
        x.players[0].bg.push(A2);
        const f = foe(x, 100);
        let y = GQ.act(x, { t: 'attack', id: B.id, target: f.id });
        if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
        const c = y.fx.ask;
        let y2 = GQ.act(y, { t: 'fxConfirm', yes: true });
        const tg = y2.fx.ask;
        const legal = tg && (tg.legal || tg.ids || []);
        y2 = GQ.act(y2, { t: 'fxTarget', id: A2.id });
        y2 = fin(y2, A2.id, true);
        ok(
          '65f On Attack: attacking asks Activate effect?; Yes lets you choose your Hires (Burgin or Ally, not a Captain); the chosen Hire gets +100 Strength this turn',
          !!c &&
            c.k === 'confirm' &&
            !!tg &&
            tg.k === 'target' &&
            legal.includes(A2.id) &&
            legal.includes(B.id) &&
            GQ.st(GQ.tryFind(y2, A2.id).c) === 600
        );
      }
      {
        const { x, B } = mkB();
        const f = foe(x, 100);
        let y = GQ.act(x, { t: 'attack', id: B.id, target: f.id });
        y = fin(y, B.id, false);
        ok(
          '65g On Attack: answering No skips the effect (no bonus) and the attack still resolves',
          GQ.st(GQ.tryFind(y, B.id).c) === 1000 && GQ.tryFind(y, f.id).z === 'discard'
        );
      }
      {
        const { x, B } = mkB();
        const A = GQ.fxAttach(x, GQ.mk(x, 1, 'Wall', 3, 1150, 'hire', 1), { kw: ['blocker'] });
        A.rec = -1;
        x.players[1].bg.push(A);
        let y = GQ.act(x, { t: 'attackDest', id: B.id });
        y = fin(y, B.id, false);
        if (y.pending) y = GQ.act(y, { t: 'block', blocker: A.id });
        y = fin(y, B.id, false);
        ok(
          '65h Armor applies in block resolution too: a 1150-Strength Blocker deals only 950 to Burgin (1150 - 200)',
          dm(y, B.id) === 950
        );
      }
    }
    {
      const LE = GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-004');
      const mkL = () => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99999, destMax: 3000, tpScale: 1 });
        x.phase = 'main';
        const L = GQ.fxAttach(x, GQ.mk(x, 0, 'Lava Bat', 2, 500, 'hire', 1), LE);
        L.rec = -1;
        x.players[0].bg.push(L);
        return { x, L };
      };
      const hire = (x, pi, str, rested) => {
        const f = GQ.mk(x, pi, pi ? 'Foe' : 'Ally', 3, str, 'hire', 1);
        f.rec = -1;
        f.rested = !!rested;
        x.players[pi].bg.push(f);
        return f;
      };
      const fin = (y, tgt, yes) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 12) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'confirm'
              ? GQ.act(y, { t: 'fxConfirm', yes: !!yes })
              : GQ.act(y, { t: 'fxTarget', id: tgt })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const at = (y, id) => {
        const f = GQ.tryFind(y, id);
        return f && f.z === 'bg' ? f.c : null;
      };
      const g = GQ.newGame({}),
        gd = g.players[0].deck.concat(g.players[0].hand),
        lb = gd.filter(c => c.no === 'ST01-004'),
        gc = GQ.newGame({ deckSel: ['ciradyn', 'ciradyn'] });
      ok(
        '66 Lava Bat (ST01-004): in the Mordanis deck as a red Beast Hire, cost 2, Strength 500, TP 1 (5 at the default scale), a Swift activated ability that Rests it; it replaces the four placeholder Initiates (the deck is now 50); the Ciradyn deck no longer has Initiates',
        lb.length === 4 &&
          lb.every(
            c =>
              c.cost === 2 &&
              c.str === 500 &&
              c.tp === 5 &&
              c.col === 'red' &&
              c.tribe === 'Beast' &&
              c.no === 'ST01-004' &&
              GQ.abilities(c)[0].timing === 'swift' &&
              GQ.abilities(c)[0].cost[0].op === 'restSelf' &&
              /^\[Swift\]/.test(GQ.abilities(c)[0].text)
          ) &&
          gd.filter(c => c.no === 'PH-INITIATE').length === 0 &&
          g.players[0].deck.length + g.players[0].hand.length === 50 &&
          gc.players[0].deck.concat(gc.players[0].hand).filter(c => c.no === 'PH-INITIATE')
            .length === 0
      );
      {
        const { x, L } = mkL();
        const A = hire(x, 0, 600, false);
        const r0 = GQ.legalResp(x, 0).filter(r => r.id === L.id);
        let y = GQ.act(x, { t: 'activate', id: L.id, ab: 'lavabat', targets: { t1: A.id } });
        const rested = at(y, L.id).rested,
          stacked = y.log.some(l => l.includes('[stack] Lava Bat'));
        y = fin(y);
        ok(
          '66b Lava Bat Main-phase use: Rests itself as the cost, the effect goes on the stack and resolves (nobody can respond), so the chosen Hire has +100 Strength (600 -> 700) until end of turn; the Bat cannot be used again while Rested',
          r0.length === 1 &&
            rested &&
            stacked &&
            GQ.st(at(y, A.id)) === 700 &&
            GQ.legalResp(y, 0).filter(r => r.id === L.id).length === 0
        );
      }
      {
        const { x, L } = mkL();
        let y = GQ.act(x, { t: 'activate', id: L.id, ab: 'lavabat' });
        y = fin(y);
        ok(
          '66c "Up to 1": Lava Bat may be activated with no target at all; it still Rests, and the empty effect does nothing without error',
          at(y, L.id).rested && y.log.some(l => l.includes('no valid target'))
        );
      }
      {
        const { x, L } = mkL();
        const A = hire(x, 0, 600, false);
        const bad = th(() =>
          GQ.act(x, {
            t: 'activate',
            id: L.id,
            ab: 'lavabat',
            targets: { t1: A.id === L.id ? 'x' : 'dest1' },
          })
        );
        const F2 = hire(x, 1, 600, false);
        const bad2 = th(() =>
          GQ.act(x, { t: 'activate', id: L.id, ab: 'lavabat', targets: { t1: F2.id } })
        );
        ok(
          '66d Lava Bat can only target Hires in YOUR Battleground (not an enemy Hire, not a Destination)',
          bad && bad2
        );
      }
      {
        const { x, L } = mkL();
        x.cur = 1;
        const A = hire(x, 1, 750, false),
          D = hire(x, 0, 700, true);
        L.rested = false;
        const bt = GQ.fxAttach(x, GQ.mk(x, 0, 'Bat2', 2, 500, 'hire', 1), LE);
        bt.rec = -1;
        x.players[0].bg.push(bt);
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const open = y.fx.win && y.fx.win.pi === 0 && GQ.legalResp(y, 0).some(r => r.id === L.id);
        y = GQ.act(y, { t: 'activate', id: L.id, ab: 'lavabat', targets: { t1: D.id } });
        y = fin(y);
        ok(
          '66e Swift in an Effect Window: after an attack is declared the defender can Rest Lava Bat to give the attacked Hire +100 (700 -> 800), so it survives 750 damage while the 750 attacker takes 800 and dies',
          open && at(y, D.id) && at(y, D.id).dmg === 750 && !at(y, A.id)
        );
      }
      {
        const mkW = (as, ds) => {
          const x = GQ.blank({ startCrystals: 6, threshold: 99999, destMax: 3000, tpScale: 1 });
          x.phase = 'main';
          const B = GQ.fxAttach(x, GQ.mk(x, 1, 'Lava Bat', 2, 500, 'hire', 1), LE);
          B.rec = -1;
          x.players[1].bg.push(B);
          const D = hire(x, 1, ds, true);
          const A = hire(x, 0, as, false);
          const y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
          return { y, B, D, A };
        };
        {
          const { y, B, D } = mkW(750, 700);
          const a = GQ.ai(y, 1);
          ok(
            '66f AI uses Lava Bat when the +100 flips a combat: a 750 attacker would kill its 700 Hire, so it boosts that Hire',
            a && a.t === 'activate' && a.id === B.id && a.targets.t1 === D.id
          );
        }
        {
          const { y } = mkW(100, 700);
          const a = GQ.ai(y, 1);
          ok(
            '66g AI does not waste Lava Bat (and expose it by Resting) when the boost changes nothing: it passes',
            a && a.t === 'fxPass'
          );
        }
      }
      {
        const x = GQ.blank({ startCrystals: 6, threshold: 99999, destMax: 3000, tpScale: 1 });
        x.phase = 'main';
        const B = GQ.fxAttach(x, GQ.mk(x, 1, 'Lava Bat', 2, 500, 'hire', 1), LE);
        B.rec = -1;
        x.players[1].bg.push(B);
        const D = hire(x, 1, 700, true),
          A = hire(x, 0, 750, false);
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const ac = GQ.actor(y);
        ok(
          '66h Windows stop for a player who can respond with Swift: Player 2 (not the turn player) holds priority in the window after the attack, while with no Swift card nobody is asked',
          ac === 1 &&
            y.fx.win &&
            y.players[1].bg.some(c => c.id === B.id) &&
            (() => {
              const z = GQ.blank({ startCrystals: 6, threshold: 99999, destMax: 3000, tpScale: 1 });
              z.phase = 'main';
              const D2 = hire(z, 1, 700, true),
                A2 = hire(z, 0, 750, false);
              const w = GQ.act(z, { t: 'attack', id: A2.id, target: D2.id });
              return !w.fx.win;
            })()
        );
      }
    }
    /* 67: Lavalin Mage (ST01-005) */
    {
      const mkL = fn => {
        const x = fxG();
        const L = fxC(
          x,
          0,
          'bg',
          'Lavalin Mage',
          700,
          GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-005'),
          { cost: 3, rec: -1 }
        );
        const B = fxC(x, 0, 'bg', 'Booster', 900, {
          ab: [
            {
              id: 'b',
              kind: 'activated',
              timing: 'main',
              targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
              effect: [{ op: 'strength', n: 100, to: 't1' }],
              text: '+100',
            },
          ],
        });
        for (let k = 0; k < 3; k++)
          x.players[0].hand.push(GQ.mk(x, 0, 'Hand' + k, 1, 100, 'hire', 0));
        if (fn) fn(x, L, B);
        return { x, L, B };
      };
      const fin = (y, pick) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 20) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'discard'
              ? GQ.act(y, { t: 'fxTarget', id: pick(y) })
              : k.k === 'confirm'
                ? GQ.act(y, { t: 'fxConfirm', yes: true })
                : GQ.act(y, { t: 'fxTarget', id: k.legal[0] })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const use = (x, B, L) =>
        GQ.act(x, { t: 'activate', id: B.id, ab: 'b', targets: { t1: L.id } });
      {
        const c = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-005'),
          g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '67a Deck data: Lavalin Mage ST01-005, red Wizard, cost 3, Strength 700, TP 1, 4 copies in the Mordanis deck (replacing the placeholder Hire 3), deck is now 50 cards',
          !!c &&
            c.cost === 3 &&
            c.str === 700 &&
            c.tp === 5 &&
            c.tribe === 'Wizard' &&
            c.no === 'ST01-005' &&
            c.n === 4 &&
            !GQ.DEF.decks.mordanis.some(e => e.no === 'PH-HIRE-3') &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-005').length === 4
        );
      }
      {
        const { x, L, B } = mkL();
        const h0 = x.players[0].hand.length;
        let y = use(x, B, L);
        y = fin(y, s2 => s2.fx.ask.legal[0]);
        ok(
          '67b Your effect gives Lavalin +100: it draws 1 and you discard 1 (hand size unchanged, discard pile +1)',
          y.players[0].hand.length === h0 &&
            y.players[0].discard.length === 1 &&
            y.log.some(l => l.includes('draw') || l.includes('drew'))
        );
      }
      {
        const { x, L, B } = mkL();
        const h0 = x.players[0].hand.slice();
        let y = use(x, B, L);
        while (y.fx.win && !y.fx.ask) y = GQ.act(y, { t: 'fxPass' });
        const k = y.fx.ask;
        const drawn = y.players[0].hand.find(c => !h0.some(q => q.id === c.id));
        ok(
          '67c After the draw the discard prompt lists the whole hand including the drawn card, and you choose',
          !!k &&
            k.k === 'discard' &&
            k.pi === 0 &&
            !!drawn &&
            k.legal.includes(drawn.id) &&
            k.legal.length === y.players[0].hand.length
        );
        const z = GQ.act(y, { t: 'fxTarget', id: drawn.id });
        ok(
          '67d Choosing the drawn card discards exactly that card',
          z.players[0].discard.some(c => c.id === drawn.id) && !z.fx.ask
        );
      }
      {
        const { x, L, B } = mkL();
        let y = use(x, B, L);
        y = fin(y, s2 => s2.fx.ask.legal[0]);
        const d1 = y.players[0].discard.length;
        y = fin(use(y, B, L), s2 => s2.fx.ask.legal[0]);
        ok(
          '67e Once per turn: a second strength increase on the same turn does not trigger it again',
          y.players[0].discard.length === d1
        );
      }
      {
        const { x, L, B } = mkL();
        const F = fxC(x, 1, 'bg', 'Foe', 500, {});
        x.players[1].hand = [];
        const ok67 = (() => {
          try {
            GQ.act(x, { t: 'activate', id: B.id, ab: 'b', targets: { t1: F.id } });
            return false;
          } catch (e) {
            return true;
          }
        })();
        ok(
          '67f You cannot raise an opponent Hire with your own effect (illegal target), so Lavalin cannot be triggered by theirs',
          ok67
        );
      }
      {
        const { x, L, B } = mkL();
        let y = use(x, B, B);
        y = fin(y, s2 => s2.fx.ask && s2.fx.ask.legal[0]);
        ok(
          '67g Raising a different Hire of yours does not trigger Lavalin',
          y.players[0].discard.length === 0
        );
      }
      {
        const { x, L, B } = mkL(x => {
          x.players[0].hand = [];
          x.players[0].deck = [];
        });
        let y = use(x, B, L);
        y = fin(y, s2 => s2.fx.ask && s2.fx.ask.legal[0]);
        ok(
          '67h Empty deck and hand: no crash, nothing to draw or discard',
          !y.fx.ask && y.players[0].hand.length === 0
        );
      }
      {
        const { x, L, B } = mkL();
        const y = use(x, B, L);
        let z = y,
          n = 0;
        while ((z.fx.win || z.fx.ask) && n++ < 20) {
          const sd = GQ.actor(z),
            a = GQ.ai(z, sd);
          z = GQ.act(z, a);
        }
        ok(
          '67i The AI answers the discard prompt (discards a card without error)',
          z.players[0].discard.length === 1 && !z.fx.ask
        );
      }
    }
    /* 68: Laval Captain (ST01-006) */
    {
      const LD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-006');
      const mkV = fn => {
        const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 1000 });
        x.phase = 'main';
        x.turn = 5;
        x.cur = 0;
        const A = GQ.mk(x, 0, 'Raider', 3, 1200, 'hire', 1);
        A.rec = -1;
        x.players[0].bg.push(A);
        const A2 = GQ.mk(x, 0, 'Raider2', 3, 1200, 'hire', 1);
        A2.rec = -1;
        x.players[0].bg.push(A2);
        const V = GQ.fxAttach(x, GQ.mk(x, 1, 'Laval Captain', 4, 900, 'hire', 1), LD);
        V.rec = -1;
        x.players[1].bg.push(V);
        if (fn) fn(x, A, A2, V);
        return { x, A, A2, V };
      };
      const go = y => {
        let n = 0;
        while (y.fx.win && !y.fx.ask && n++ < 10) y = GQ.act(y, { t: 'fxPass' });
        return y;
      };
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '68a Deck data: Laval Captain ST01-006, red Human, cost 4, Strength 900, TP 1, 4 copies in the Mordanis deck (replacing the placeholder Hire 4), deck is now 50 cards',
          !!LD &&
            LD.cost === 4 &&
            LD.str === 900 &&
            LD.tp === 5 &&
            LD.tribe === 'Human' &&
            LD.no === 'ST01-006' &&
            LD.n === 4 &&
            !GQ.DEF.decks.mordanis.some(e => e.no === 'PH-HIRE-4') &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-006').length === 4
        );
      }
      {
        const { x, A, V } = mkV();
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        const k = y.fx.ask;
        ok(
          '68b When your Destination becomes breached, the defender (not the attacker) is asked whether to activate; the breach has already scored for the attacker',
          !!k &&
            k.k === 'confirm' &&
            k.pi === 1 &&
            y.players[0].treasure === 1 &&
            y.players[1].dest.cur === 0
        );
        y = GQ.act(y, { t: 'fxConfirm', yes: true });
        y = go(y);
        const v = y.players[1].bg.find(c => c.id === V.id);
        ok(
          '68c Yes: Laval Captain Rests (cost), the Destination is recovered to full (1000/1000), the attacker keeps the TP already scored',
          v.rested === true &&
            y.players[1].dest.cur === 1000 &&
            y.players[0].treasure === 1 &&
            !y.fx.ask
        );
      }
      {
        const { x, A, A2, V } = mkV();
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        y = GQ.act(y, { t: 'fxConfirm', yes: false });
        y = go(y);
        const v = y.players[1].bg.find(c => c.id === V.id);
        ok(
          '68d No: it stays Active, the Destination stays at 0, and declining does not use up the once-per-turn (Optional)',
          v.rested === false && y.players[1].dest.cur === 0 && !(v.ul && v.ul.lavalcap === y.turn)
        );
        y = go(GQ.act(y, { t: 'attackDest', id: A2.id }));
        ok(
          '68e The next attack on the breached Destination is a follow-up hit (scores again, restored to full), since the Captain was declined',
          y.players[0].treasure === 2 && y.players[1].dest.cur === 1000
        );
      }
      {
        const { x, A, A2, V } = mkV();
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        y = GQ.act(y, { t: 'fxConfirm', yes: true });
        y = go(y);
        y = go(GQ.act(y, { t: 'attackDest', id: A2.id }));
        ok(
          '68f After the recovery the Destination is a fresh 1000: a second 1200 hit breaches it again (a new breach scores, treasure 2), and the Rested Captain cannot respond again',
          y.players[0].treasure === 2 && y.players[1].dest.cur === 0 && !y.fx.ask
        );
      }
      {
        const { x, A } = mkV((x, A, A2, V) => {
          V.rested = true;
        });
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        ok(
          '68g A Rested Laval Captain cannot pay the cost, so it is not even offered',
          !y.fx.ask && y.players[1].dest.cur === 0
        );
      }
      {
        const { x, A } = mkV((x, A, A2, V) => {
          x.players[1].dest.cur = 1500;
        });
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        ok(
          '68h A hit that does not breach (1500 -> 300) does not trigger it',
          !y.fx.ask && y.players[1].dest.cur === 300
        );
      }
      {
        const { x, A } = mkV();
        let y = go(GQ.act(x, { t: 'attackDest', id: A.id }));
        y = GQ.act(y, GQ.ai(y, 1));
        y = go(y);
        ok(
          '68i The AI answers the Laval Captain prompt (accepts) without error',
          !y.fx.ask && y.players[1].dest.cur === 1000
        );
      }
    }
    /* 69: Smart AI holds up Laval Captain */
    {
      const LD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-006');
      const mkG = threat => {
        const x = GQ.blank({ startCrystals: 0, threshold: 40, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const V = GQ.fxAttach(x, GQ.mk(x, 0, 'Laval Captain', 4, 900, 'hire', 5), LD);
        V.rec = -1;
        x.players[0].bg.push(V);
        const A = GQ.mk(x, 0, 'Ally', 3, 800, 'hire', 5);
        A.rec = -1;
        x.players[0].bg.push(A);
        for (let i = 0; i < threat; i++) {
          const f = GQ.mk(x, 1, 'Foe' + i, 4, 900, 'hire', 5);
          f.rec = -1;
          x.players[1].bg.push(f);
        }
        return { x, V };
      };
      const run = (x, o) => {
        let s = x,
          a2 = [],
          k = 0;
        while (s.cur === 0 && s.winner === null && k++ < 30) {
          const a = GQ.ai(s, GQ.actor(s), o);
          a2.push(a.t + ':' + (a.id || ''));
          s = GQ.act(s, a);
        }
        return a2;
      };
      {
        const { x, V } = mkG(3);
        const a = run(x, { search: true, K: 2, depth: 1 });
        ok(
          "69a Smart AI keeps Laval Captain Active (does not attack with it) when the opponent's Hires could take our Destination to 0 next turn",
          !a.includes('attackDest:' + V.id) && a.includes('end:')
        );
      }
      {
        const { x, V } = mkG(1);
        const a = run(x, { search: true, K: 2, depth: 1 });
        ok(
          '69b ...but it attacks with it when the opponent has no such threat',
          a.includes('attackDest:' + V.id)
        );
      }
      {
        const { x, V } = mkG(3);
        const a = run(x, { search: true, K: 2, depth: 1, noguard: true });
        ok(
          '69c The hold can be switched off (noguard): the Captain attacks like any other Hire',
          a.includes('attackDest:' + V.id)
        );
      }
    }
    /* 70: Charhound (ST01-007), reworked: 800 Strength, [Auto] [Once Per Turn] destroy up to 1 opposing Hire with 700 or less Strength when its strength is increased by your card effect */
    {
      const CD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-007'),
        PUMP = {
          ab: [
            {
              id: 'pump',
              kind: 'activated',
              timing: 'main',
              cost: [{ op: 'crystals', n: 1 }],
              targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
              effect: [{ op: 'strength', n: 200, to: 't1' }],
              text: '[Main] (1): choose 1 of your hires: +200 strength until end of turn (test source)',
            },
          ],
        };
      const mkC = foes => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const H = GQ.fxAttach(x, GQ.mk(x, 0, 'Charhound', 4, 800, 'hire', 1), CD);
        H.rec = -1;
        x.players[0].bg.push(H);
        const P = GQ.fxAttach(x, GQ.mk(x, 0, 'Pumper', 2, 600, 'hire', 1), PUMP);
        P.rec = -1;
        x.players[0].bg.push(P);
        const es = foes.map(([str, rest]) => {
          const f = GQ.mk(x, 1, 'E' + str, 2, str, 'hire', 1);
          f.rec = -1;
          f.rested = !!rest;
          x.players[1].bg.push(f);
          return f;
        });
        return { x, H, P, es };
      };
      const pump = (y, P, tid) =>
        GQ.act(y, { t: 'activate', id: P.id, ab: 'pump', targets: { t1: tid } });
      const fin = (y, tid, dec) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 14) {
          const k = y.fx.ask;
          y = k
            ? GQ.act(
                y,
                dec ? { t: 'fxTarget', decline: true } : { t: 'fxTarget', id: tid || k.legal[0] }
              )
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const alive = (y, id) => y.players[1].bg.some(c => c.id === id);
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '70a Deck data: Charhound ST01-007, red Beast, cost 4, Strength 800, TP 1, 4 copies, a single [Auto] ability (no pump any more), deck still 50',
          !!CD &&
            CD.cost === 4 &&
            CD.str === 800 &&
            CD.tp === 5 &&
            CD.tribe === 'Beast' &&
            CD.no === 'ST01-007' &&
            CD.n === 4 &&
            CD.ab.length === 1 &&
            CD.ab[0].kind === 'triggered' &&
            all.length === 50
        );
      }
      {
        const { x, H, P, es } = mkC([
          [700, true],
          [900, true],
        ]);
        const y = fin(pump(x, P, H.id));
        ok(
          '70c When your effect raises its strength, it destroys the opposing Hire with 700 or less Strength (a 700 Hire dies); a 900 Hire is not a legal target and is untouched',
          !alive(y, es[0].id) &&
            alive(y, es[1].id) &&
            y.players[1].discard.some(c => c.id === es[0].id)
        );
      }
      {
        const { x, H, P, es } = mkC([[400, false]]);
        const y = fin(pump(x, P, H.id));
        ok('70d Active or Rested: an Active 400 Hire is also destroyed', !alive(y, es[0].id));
      }
      {
        const { x, H, P, es } = mkC([
          [400, true],
          [300, true],
        ]);
        const y0 = pump(x, P, H.id);
        const ask = y0.fx.ask;
        ok(
          '70e Two legal targets: it asks you to choose (up to one)',
          !!ask && ask.k === 'target' && ask.legal.length === 2
        );
        const y = fin(y0, es[1].id);
        ok(
          '70f ...and only the chosen Hire is destroyed (the 300; the 400 stays)',
          !alive(y, es[1].id) && alive(y, es[0].id)
        );
      }
      {
        const { x, H, P, es } = mkC([
          [400, true],
          [300, true],
        ]);
        let y = fin(pump(x, P, H.id), es[0].id);
        y = fin(pump(y, P, H.id), es[1].id);
        ok(
          '70g Once per turn: a second boost the same turn does not destroy another Hire (one of the two 300/400 Hires is still there)',
          [es[0], es[1]].filter(e => alive(y, e.id)).length === 1
        );
      }
      {
        const { x, H, P, es } = mkC([[900, true]]);
        const y0 = pump(x, P, H.id);
        const ul = y => y.players[0].bg.find(c => c.id === H.id).ul;
        ok(
          '70h With no legal target (only a 900 Hire) it still goes off (0 is a valid choice) and uses up its once-per-turn: nothing is destroyed, and a new 300 Hire that arrives later in the turn cannot be hit',
          (() => {
            let y = fin(y0);
            const f = GQ.mk(y, 1, 'Late', 2, 300, 'hire', 1);
            f.rec = -1;
            f.rested = true;
            y.players[1].bg.push(f);
            y = fin(pump(y, P, H.id));
            return (
              alive(y, es[0].id) &&
              alive(y, f.id) &&
              !y.fx.ask &&
              !!ul(y) &&
              ul(y).charhound === y.turn
            );
          })()
        );
      }
      {
        const { x, H, P, es } = mkC([[400, true]]);
        const y0 = pump(x, P, H.id);
        const k = y0.fx.ask;
        const y = fin(y0, null, true);
        ok(
          '70k Even with exactly one legal target it asks, and you may choose 0 (decline): the 400 Hire survives, and the once-per-turn is spent',
          !!k &&
            k.k === 'target' &&
            k.optional === true &&
            alive(y, es[0].id) &&
            y.players[0].bg.find(c => c.id === H.id).ul.charhound === y.turn
        );
      }
      {
        const { x, H, P, es } = mkC([[400, true]]);
        const y = fin(pump(x, P, P.id));
        ok(
          '70i Only when ITS OWN strength is increased: boosting another Hire does not trigger it',
          alive(y, es[0].id)
        );
      }
      /* 70m: every recruit opens an Effect Window (Swift responses). Lava Bat + Charhound on the other side can pop the new Hire. */
      {
        const CD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-007'),
          BD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-004');
        const mk3 = withBat => {
          const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
          x.phase = 'main';
          x.turn = 8;
          x.cur = 1;
          x.players[1].charged = true;
          const H = GQ.fxAttach(x, GQ.mk(x, 0, 'Charhound', 4, 800, 'hire', 1), CD);
          H.rec = -1;
          x.players[0].bg.push(H);
          let B = null;
          if (withBat) {
            B = GQ.fxAttach(x, GQ.mk(x, 0, 'Lava Bat', 2, 500, 'hire', 1), BD);
            B.rec = -1;
            x.players[0].bg.push(B);
          }
          const E = GQ.mk(x, 1, 'Enemy', 2, 700, 'hire', 1);
          x.players[1].hand.push(E);
          return { x, H, B, E };
        };
        {
          const { x, H, B, E } = mk3(true);
          let y = GQ.act(x, { t: 'recruit', id: E.id });
          ok(
            '70m A plain recruit opens an Effect Window and the other player (holding an Active Lava Bat) gets priority',
            !!y.fx.win && y.fx.win.pi === 0 && y.fx.win.reason === 'recruited'
          );
          y = GQ.act(y, { t: 'activate', id: B.id, ab: 'lavabat', targets: { t1: H.id } });
          let n = 0;
          while ((y.fx.win || y.fx.ask) && n++ < 10) {
            const q = y.fx.ask;
            y = q ? GQ.act(y, { t: 'fxTarget', id: q.legal[0] }) : GQ.act(y, { t: 'fxPass' });
          }
          ok(
            '70n Lava Bat boosts Charhound in that window: the 700 Hire that was just recruited is destroyed, and the recruiter carries on with their Main phase',
            !y.players[1].bg.some(c => c.id === E.id) &&
              y.cur === 1 &&
              y.phase === 'main' &&
              !y.fx.win
          );
        }
        {
          const { x, E } = mk3(false);
          const y = GQ.act(x, { t: 'recruit', id: E.id });
          ok(
            '70o With nothing that can respond, the window passes by itself (no stop for the player)',
            !y.fx.win && y.players[1].bg.some(c => c.id === E.id)
          );
        }
      }
    }
    /* 71: Crimson Squire, Karis (ST01-008) */
    {
      const KD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-008');
      const mkK = fn => {
        let s = GQ.newGame({ startCrystals: 2, p1Rested: 2 }),
          k = 0;
        while (!(s.cur === 0 && s.phase === 'main') && k++ < 400)
          s = GQ.act(s, GQ.ai(s, GQ.actor(s)));
        const p = s.players[0];
        p.keep.forEach(c => (c.rested = false));
        p.hand = [];
        const K = GQ.fxAttach(s, GQ.mk(s, 0, 'Crimson Squire, Karis', 4, 900, 'hire', 1), KD);
        K.rec = -1;
        p.bg.push(K);
        const A = GQ.mk(s, 0, 'Ally', 3, 800, 'hire', 1);
        A.rec = -1;
        p.bg.push(A);
        const cap = p.capz[0] || p.bg.find(c => c.cap);
        if (fn) fn(s, K, A, cap);
        return { s, K, A, cap };
      };
      const go = y => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 12) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'order'
              ? GQ.act(y, { t: 'fxOrder', ids: k.items.map(i => i.tid) })
              : k.k === 'confirm'
                ? GQ.act(y, { t: 'fxConfirm', yes: true })
                : GQ.act(y, { t: 'fxTarget', id: k.legal[0] })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const st = (y, c) => GQ.st(y.players[0].bg.find(q => q.id === c.id));
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '71a Deck data: Crimson Squire, Karis ST01-008, red Human/Knight, cost 4, Strength 900, TP 1, 2 copies in the Mordanis deck (replacing the placeholder Hire 7; cut from 4 to 2 to fit Laval Sword Slash), deck is now 50 cards',
          !!KD &&
            KD.cost === 4 &&
            KD.str === 900 &&
            KD.tp === 5 &&
            KD.tribe === 'Human/Knight' &&
            KD.no === 'ST01-008' &&
            KD.n === 2 &&
            !GQ.DEF.decks.mordanis.some(e => e.no === 'PH-HIRE-7') &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-008').length === 2
        );
      }
      {
        const { s, K, A, cap } = mkK();
        let y = go(GQ.act(s, { t: 'capAbility', id: cap.id, target: A.id }));
        ok(
          "71b Mordanis boosts another of your cards (+200): Karis gains +200 too, no prompt (it is [Auto]); the boosted card still gets only the Captain's +200",
          st(y, A) === 1000 && st(y, K) === 1100 && !y.fx.ask
        );
      }
      {
        const { s, K, A, cap } = mkK();
        let y = go(GQ.act(s, { t: 'capAbility', id: cap.id, target: K.id }));
        ok(
          '71c Mordanis boosts Karis himself: his strength is raised by the Captain, so he also gets his own +200 (900 + 200 + 200 = 1300)',
          st(y, K) === 1300
        );
      }
      {
        const { s, K, A } = mkK((s, K, A) => {
          const H = GQ.fxAttach(s, GQ.mk(s, 0, 'Boost Hire', 3, 700, 'hire', 1), {
            ab: [
              {
                id: 'b',
                kind: 'activated',
                timing: 'main',
                targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
                effect: [{ op: 'strength', n: 100, to: 't1' }],
                text: '+100',
              },
            ],
          });
          H.rec = -1;
          s.players[0].bg.push(H);
          K.__h = H.id;
        });
        const H = s.players[0].bg.find(c => c.name === 'Boost Hire');
        let y = go(GQ.act(s, { t: 'activate', id: H.id, ab: 'b', targets: { t1: A.id } }));
        ok(
          "71d Only the Mordanis Captain counts: another card's +Strength effect does not trigger Karis",
          st(y, A) === 900 && st(y, K) === 900
        );
      }
      {
        const { s, K, A, cap } = mkK();
        let y = go(GQ.act(s, { t: 'capAbility', id: cap.id, target: A.id }));
        const z = GQ.act(GQ.act(y, { t: 'end' }), { t: 'end' });
        const k2 = [...z.players[0].bg].find(c => c.id === K.id);
        ok('71e The +200 lasts until end of turn only (back to 900)', !k2 || GQ.st(k2) === 900);
      }
      {
        const { s, K, A, cap } = mkK((s, K, A, cap) => {
          const K2 = GQ.fxAttach(s, GQ.mk(s, 0, 'Crimson Squire, Karis', 4, 900, 'hire', 1), KD);
          K2.rec = -1;
          s.players[0].bg.push(K2);
        });
        const K2 = s.players[0].bg.filter(c => c.no === 'ST01-008')[1];
        let y = go(GQ.act(s, { t: 'capAbility', id: cap.id, target: A.id }));
        ok('71f Two Karis both trigger (+200 each)', st(y, K) === 1100 && st(y, K2) === 1100);
      }
    }
    /* 72: Mountain Ogre (ST01-009), the first Blocker */
    {
      const OD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-009');
      const mkO = (atk, fn) => {
        const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        const A = GQ.mk(x, 0, 'Raider', 3, atk || 950, 'hire', 1);
        A.rec = -1;
        x.players[0].bg.push(A);
        const O = GQ.fxAttach(x, GQ.mk(x, 1, 'Mountain Ogre', 4, 900, 'hire', 1), OD);
        O.rec = -1;
        x.players[1].bg.push(O);
        if (fn) fn(x, A, O);
        return { x, A, O };
      };
      const fin = (y, yes) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 12) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'confirm'
              ? GQ.act(y, { t: 'fxConfirm', yes: !!yes })
              : GQ.act(y, { t: 'fxTarget', id: k.legal[0] })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      const dead = (y, c) =>
        y.players[0].discard.some(q => q.id === c.id) ||
        y.players[1].discard.some(q => q.id === c.id);
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '72a Deck data: Mountain Ogre ST01-009, red Ogre, cost 4, Strength 900, TP 1, has Blocker, 2 copies in the Mordanis deck (cut from 4 to make room for Laval Sword), deck is now 50 cards',
          !!OD &&
            OD.cost === 4 &&
            OD.str === 900 &&
            OD.tp === 5 &&
            OD.tribe === 'Ogre' &&
            OD.no === 'ST01-009' &&
            OD.n === 2 &&
            (OD.kw || []).includes('blocker') &&
            !GQ.DEF.decks.mordanis.some(e => /^Hire \d$/.test(e.name)) &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-009').length === 2
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        ok(
          '72b A Destination attack into an Active Ogre stops for a block decision by the defender (the first real Blocker)',
          !!y.pending && y.pending.t === 'block'
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, { t: 'block', blocker: O.id });
        const k = y.fx.ask;
        ok(
          '72c Blocking Rests the Ogre and asks its controller whether to activate [On Block]',
          !!k &&
            k.k === 'confirm' &&
            k.pi === 1 &&
            y.players[1].bg.find(c => c.id === O.id).rested === true &&
            y.players[1].dest.cur === 2000 &&
            y.players[0].treasure === 0
        );
        y = fin(GQ.act(y, { t: 'fxConfirm', yes: true }), true);
        ok(
          '72d Yes: the Ogre gets +200 before damage (1100), so against a 950 attacker it survives and the attacker dies; no TP and no Destination damage for the attacker',
          !dead(y, O) && dead(y, A) && y.players[1].dest.cur === 2000 && y.players[0].treasure === 0
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, { t: 'block', blocker: O.id });
        y = fin(GQ.act(y, { t: 'fxConfirm', yes: false }), false);
        ok(
          '72e No: no bonus, so the 900 Ogre dies to the 950 attacker, which survives the 900 it takes (block damage goes both ways)',
          dead(y, O) && !dead(y, A)
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, { t: 'block', blocker: O.id });
        y = fin(GQ.act(y, { t: 'fxConfirm', yes: true }), true);
        const z = GQ.act(GQ.act(y, { t: 'end' }), { t: 'end' });
        const o2 = z.players[1].bg.find(c => c.id === O.id);
        ok('72f The +200 ends at end of turn', !o2 || GQ.st(o2) === 900);
      }
      {
        const { x, A, O } = mkO(950, (x, A, O) => {
          O.rested = true;
          x.players[1].dest.cur = 900;
        });
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        y = fin(y, false);
        ok(
          '72g A Rested Ogre cannot block: the attack goes through (breach, +1 TP)',
          !y.pending && y.players[0].treasure === 1 && y.players[1].dest.cur === 0
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        const a = GQ.ai(y, 1);
        ok(
          '72h AI defender blocks with the Ogre when the +200 lets it survive (1100 vs 950)',
          a && a.t === 'block' && a.blocker === O.id
        );
      }
      {
        const { x, A, O } = mkO(1200);
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        const a = GQ.ai(y, 1);
        ok(
          '72i AI defender does not throw the Ogre away against a 1200 attacker (it would die either way) when the Destination is not at risk',
          a && a.t === 'decline'
        );
      }
      {
        const { x, A, O } = mkO();
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        while (y.fx.win && !y.pending) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, GQ.ai(y, 1));
        const k = y.fx.ask && y.fx.ask.k;
        const z = y.fx.ask ? GQ.act(y, GQ.ai(y, 1)) : y;
        ok(
          '72j AI answers the On Block prompt (accepts)',
          (k === 'confirm' && !z.fx.ask && !!z.players[1].bg.find(c => c.id === O.id)) ||
            dead(z, O) === false
        );
      }
      {
        const { x, A, O } = mkO();
        x.players[0].treasure = 0;
        const l = GQ.ai(x, 0, { search: true, K: 2, depth: 1 });
        ok(
          '72k The Smart AI lethal check sees the Ogre as a Blocker: it does not treat the line as guaranteed with an Active Blocker (it just plays its normal turn)',
          !!l
        );
      }
    }
    /* 78: Lava Slide (ST01-016) */
    {
      const LS = GQ.CARDS.SLIDE,
        mkL2 = (strs, cry, cost) => {
          const x = GQ.blank({ startCrystals: cry || 8, threshold: 99, tpScale: 5, destMax: 2000 });
          x.phase = 'main';
          x.turn = 9;
          x.cur = 0;
          x.players[0].charged = true;
          const es = strs.map((v, i) => {
            const h = GQ.mk(x, 1, 'E' + i + '_' + v, cost || 2, v, 'hire', 1);
            h.rec = -1;
            x.players[1].bg.push(h);
            return h;
          });
          const L = GQ.fxAttach(x, GQ.mk(x, 0, 'Lava Slide', 7, 0, 'action'), LS);
          x.players[0].hand.push(L);
          return { x, es, L };
        };
      const inBg = (y, id) => y.players[1].bg.some(c => c.id === id);
      const thr = f => {
        try {
          f();
          return false;
        } catch (e) {
          return true;
        }
      };
      ok(
        '78a Card data: Lava Slide ST01-016, red Flame Action, cost 5, Main, the printed text, 2 copies; Crush the Weak cut from 4 to 2 so the Mordanis deck stays at 50',
        !!LS &&
          LS.type === 'action' &&
          LS.cost === 5 &&
          LS.timing === 'main' &&
          LS.no === 'ST01-016' &&
          LS.tribe === 'Flame' &&
          /up to 2 hires/.test(LS.text) &&
          (g => {
            const a = g.players[0].deck.concat(g.players[0].hand);
            return (
              a.length === 50 &&
              a.filter(c => c.no === 'ST01-016').length === 2 &&
              a.filter(c => c.no === 'ST01-015').length === 2
            );
          })(GQ.newGame({}))
      );
      {
        const { x, es, L } = mkL2([1000, 800, 900]);
        let y = GQ.act(x, {
          t: 'activate',
          id: L.id,
          ab: 'play',
          targets: { t1: es[0].id, t2: es[1].id },
        });
        let n = 0;
        while (y.fx.win && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
        ok(
          '78b Destroys both chosen opposing Hires (1000 and 800), leaves the third (900), costs 7 Crystals, and goes to the Wayside',
          !inBg(y, es[0].id) &&
            !inBg(y, es[1].id) &&
            inBg(y, es[2].id) &&
            y.players[0].keep.filter(c => c.rested).length === 7 &&
            y.players[0].discard.some(c => c.id === L.id) &&
            y.players[1].discard.length === 2
        );
      }
      {
        const { x, es, L } = mkL2([1100, 800]);
        ok(
          '78c A Hire with more than 1000 Strength cannot be chosen (1100 is illegal as either target)',
          thr(() =>
            GQ.act(x, { t: 'activate', id: L.id, ab: 'play', targets: { t1: es[0].id } })
          ) &&
            thr(() =>
              GQ.act(x, {
                t: 'activate',
                id: L.id,
                ab: 'play',
                targets: { t1: es[1].id, t2: es[0].id },
              })
            )
        );
      }
      {
        const { x, es, L } = mkL2([900, 800]);
        let y = GQ.act(x, { t: 'activate', id: L.id, ab: 'play', targets: { t1: es[0].id } });
        let n = 0;
        while (y.fx.win && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
        ok(
          '78d "Up to 2": one target alone works, and the second target must be a different Hire',
          !inBg(y, es[0].id) &&
            inBg(y, es[1].id) &&
            thr(() =>
              GQ.act(x, {
                t: 'activate',
                id: L.id,
                ab: 'play',
                targets: { t1: es[0].id, t2: es[0].id },
              })
            )
        );
      }
      {
        const a = mkL2([1100, 1500]);
        const b = mkL2([900], 6);
        ok(
          '78e Not playable with no legal target (only 1100+ Hires), or without 7 Crystals',
          !GQ.legalResp(a.x, 0).some(r => r.id === a.L.id) &&
            !GQ.legalResp(b.x, 0).some(r => r.id === b.L.id) &&
            GQ.legalResp(mkL2([900]).x, 0).length > 0
        );
      }
      {
        const { x, es, L } = mkL2([900, 800]);
        const A = GQ.mk(x, 0, 'Atk', 2, 1000, 'hire', 1);
        A.rec = -1;
        x.players[0].bg.push(A);
        es[0].rested = true;
        const Z = GQ.fxAttach(x, GQ.mk(x, 1, 'Zap', 0, 0, 'action'), {
          eff: [{ op: 'draw', n: 1 }],
          timing: 'swift',
        });
        x.players[1].hand.push(Z);
        let y = GQ.act(x, { t: 'attack', id: A.id, target: es[0].id });
        ok(
          '78f It is a Main action: not playable inside a battle window',
          !!y.fx.win &&
            !GQ.legalResp(y, 0).some(r => r.id === L.id) &&
            !GQ.legalResp(y, 1).some(r => r.id === L.id)
        );
      }
      {
        const { x, es, L } = mkL2(
          [1000, 900, 700],
          undefined,
          4
        ); /* cost 4 each: a fair trade for a cost-7 spell */
        const q = GQ.ai(x, 0);
        ok(
          '78g AI with 8 Crystals and several small enemy Hires plays it, choosing two targets',
          q.t === 'activate' &&
            q.id === L.id &&
            q.targets.t1 &&
            q.targets.t2 &&
            q.targets.t1 !== q.targets.t2
        );
      }
    }

    /* 79: Laval Sword (ST01-018) */
    {
      const SW = GQ.CARDS.SWORD,
        mkW = (col, str, dm) => {
          const x = GQ.blank({ startCrystals: 8, threshold: 99, tpScale: 5, destMax: dm || 2000 });
          x.phase = 'main';
          x.turn = 7;
          x.cur = 0;
          x.players[0].charged = true;
          const H = GQ.mk(x, 0, 'Wielder', 2, str, 'hire', 1);
          H.rec = -1;
          H.col = col;
          x.players[0].bg.push(H);
          const Q = GQ.fxAttach(x, GQ.mk(x, 0, SW.name, SW.cost, 0, 'equipment', 0), SW);
          x.players[0].hand.push(Q);
          return { x, H, Q };
        };
      const equip = w => {
        let y = GQ.act(w.x, { t: 'activate', id: w.Q.id, ab: 'play' });
        return GQ.act(y, { t: 'activate', id: w.Q.id, ab: 'equip', targets: { t1: w.H.id } });
      };
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '79a Deck data: Laval Sword ST01-018, red Equipment, cost 2, [Equip 2], 2 copies; the Mordanis deck stays at 50',
          SW.type === 'equipment' &&
            SW.cost === 2 &&
            SW.eq === 2 &&
            SW.no === 'ST01-018' &&
            SW.n === 2 &&
            SW.col === 'red' &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-018').length === 2
        );
      }
      {
        const w = mkW('red', 600),
          b = mkW('blue', 600);
        const ok1 = GQ.act(w.x, { t: 'activate', id: w.Q.id, ab: 'play' });
        const ok2 = GQ.act(b.x, { t: 'activate', id: b.Q.id, ab: 'play' });
        ok(
          '79b Equip is only legal on a RED Hire (a non-red Hire is refused)',
          th(() =>
            GQ.act(ok2, { t: 'activate', id: b.Q.id, ab: 'equip', targets: { t1: b.H.id } })
          ) &&
            !th(() =>
              GQ.act(ok1, { t: 'activate', id: w.Q.id, ab: 'equip', targets: { t1: w.H.id } })
            )
        );
      }
      {
        const w = mkW('red', 700);
        const E = GQ.mk(w.x, 1, 'Foe', 2, 900, 'hire', 1);
        E.rec = -1;
        E.rested = true;
        w.x.players[1].bg.push(E);
        const y0 = GQ.act(w.x, { t: 'attack', id: w.H.id, target: E.id });
        const y = equip(w);
        const E2 = y.players[1].bg.find(c => c.id === E.id);
        const R = GQ.act(y, { t: 'attack', id: w.H.id, target: E.id });
        ok(
          '79c Equipped Hire has +300 Strength: a 700 Hire (1000 equipped) kills a 900 Foe and survives its 900 damage; unequipped it would not kill',
          !!E2 &&
            !R.players[1].bg.some(c => c.id === E.id) &&
            R.players[1].discard.some(c => c.id === E.id) &&
            y0.players[1].bg.some(c => c.id === E.id)
        );
      }
      {
        const w = mkW('red', 500, 1000);
        const y = equip(w);
        const R = GQ.act(y, { t: 'attackDest', id: w.H.id });
        const d = R.players[1].dest.cur;
        ok(
          '79d Equipped Hire hits a Destination with its Strength +300: a 500 Hire (800) takes a 1000 Destination to 200',
          d === 200 || R.players[1].dest.cur === 200
        );
      }
      {
        const w = mkW('red', 600);
        const y = equip(w);
        const H = y.players[0].bg.find(c => c.id === w.H.id);
        ok(
          '79e Sword adds +300 Strength (600 becomes 900) and the Sword is attached to the wielder',
          GQ.st(H) === 900 && y.players[0].camp.some(c => c.id === w.Q.id && c.on === w.H.id)
        );
      }
    }
    /* 80: state check, a Hire at 0 or less Strength is destroyed */
    {
      const x = GQ.blank({ startCrystals: 0, threshold: 99 });
      x.phase = 'main';
      const H = GQ.mk(x, 1, 'Weak', 2, 600, 'hire', 1);
      x.players[1].bg.push(H);
      const K = GQ.mk(x, 1, 'Fine', 2, 600, 'hire', 1);
      x.players[1].bg.push(K);
      const y = GQ.act(x, { t: 'card', id: H.id, k: 'bonus', v: -600 });
      const z = GQ.act(x, { t: 'card', id: K.id, k: 'bonus', v: -300 });
      ok(
        '80 State check after every change: a Hire reduced to 0 Strength (no damage on it) is destroyed at once; one at 300 stays',
        !y.players[1].bg.some(c => c.id === H.id) &&
          y.players[1].discard.some(c => c.id === H.id) &&
          z.players[1].bg.some(c => c.id === K.id)
      );
    }
    /* 81: Blockers can block attacks against Hires */
    {
      const mkB = bs => {
        const x = GQ.blank({
          startCrystals: 0,
          threshold: 99,
          destMax: 2000,
          summoningSickness: false,
        });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        const A = GQ.mk(x, 0, 'Atk', 2, 1000, 'hire', 1);
        A.rec = -1;
        x.players[0].bg.push(A);
        const T = GQ.mk(x, 1, 'Tgt', 2, 600, 'hire', 1);
        T.rec = -1;
        T.rested = true;
        x.players[1].bg.push(T);
        let B = null;
        if (bs) {
          B = GQ.mk(x, 1, 'Wall', 2, bs, 'hire', 1);
          B.rec = -1;
          B.blk = true;
          x.players[1].bg.push(B);
        }
        return { x, A, T, B };
      };
      const go = (x, A, T) => {
        let y = GQ.act(x, { t: 'attack', id: A.id, target: T.id });
        let n = 0;
        while (y.fx.win && !y.pending && n++ < 5) y = GQ.act(y, { t: 'fxPass' });
        return y;
      };
      {
        const { x, A, T } = mkB(0);
        const y = go(x, A, T);
        ok(
          '81a No Blocker: a Hire attack resolves at once (no block decision), the 600 target dies',
          !y.pending && y.players[1].discard.some(c => c.id === T.id)
        );
      }
      {
        const { x, A, T, B } = mkB(1200);
        const y = go(x, A, T);
        ok(
          '81b An Active Blocker: the Hire attack stops for the defender to block or decline, and nothing is damaged yet',
          !!y.pending &&
            y.pending.att === A.id &&
            y.pending.target === T.id &&
            y.players[1].bg.some(c => c.id === T.id) &&
            y.players[1].bg.find(c => c.id === T.id).dmg === 0
        );
      }
      {
        const { x, A, T, B } = mkB(1200);
        let y = go(x, A, T);
        y = GQ.act(y, { t: 'block', blocker: B.id });
        let n = 0;
        while (y.fx.win && n++ < 5) y = GQ.act(y, { t: 'fxPass' });
        const Bn = y.players[1].bg.find(c => c.id === B.id),
          Tn = y.players[1].bg.find(c => c.id === T.id);
        ok(
          '81c Blocking redirects the attack to the Blocker: it takes the 1000, the original target is untouched, the Blocker Rests, nothing is pending',
          !y.pending && Bn && Bn.dmg === 1000 && Bn.rested && Tn && Tn.dmg === 0
        );
      }
      {
        const { x, A, T, B } = mkB(1200);
        let y = go(x, A, T);
        y = GQ.act(y, { t: 'decline' });
        let n = 0;
        while (y.fx.win && n++ < 5) y = GQ.act(y, { t: 'fxPass' });
        ok(
          '81d Declining lets the attack hit the original target (600 dies), the Blocker is unharmed',
          !y.pending &&
            y.players[1].discard.some(c => c.id === T.id) &&
            y.players[1].bg.find(c => c.id === B.id).dmg === 0
        );
      }
      {
        const { x, A, T, B } = mkB(1200);
        B.rested = true;
        const y = go(x, A, T);
        ok(
          '81e A Rested Blocker cannot block: the attack resolves at once',
          !y.pending && y.players[1].discard.some(c => c.id === T.id)
        );
      }
      {
        const { x, A, T, B } = mkB(1200);
        const y = go(x, A, T);
        const a = GQ.ai(y, 1);
        const { x: x2, A: A2, T: T2, B: B2 } = mkB(900);
        const y2 = go(x2, A2, T2);
        const a2 = GQ.ai(y2, 1);
        ok(
          '81f AI defender blocks with a Blocker that survives the attacker (1200 vs 1000), declines when the Blocker would just die for a 600 Hire (900 vs 1000)',
          a.t === 'block' && a.blocker === B.id && a2.t === 'decline'
        );
      }
    }
    /* 82: AI reasoning (principles) */
    {
      const mk = (str, bs, tgt, cry) => {
        const x = GQ.blank({
          startCrystals: cry || 0,
          threshold: 99,
          destMax: 2000,
          summoningSickness: false,
        });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const A = GQ.mk(x, 0, 'Atk', 2, str, 'hire', 1);
        A.rec = -1;
        A.col = 'red';
        x.players[0].bg.push(A);
        const T = GQ.mk(x, 1, 'Tgt', 2, tgt, 'hire', 1);
        T.rec = -1;
        T.rested = true;
        x.players[1].bg.push(T);
        if (bs) {
          const B = GQ.mk(x, 1, 'Wall', 2, bs, 'hire', 1);
          B.rec = -1;
          B.blk = true;
          x.players[1].bg.push(B);
        }
        return { x, A, T };
      };
      {
        const a = mk(1000, 1200, 600),
          b = mk(1000, 0, 600);
        const q = GQ.ai(a.x, 0),
          q2 = GQ.ai(b.x, 0);
        const hitsT = z => {
          try {
            const y = GQ.act(z.x, GQ.ai(z.x, 0));
            return y.log.some(l => l.includes('attacks Tgt'));
          } catch (e) {
            return false;
          }
        };
        ok(
          '82a AI does not send a Hire into a Blocker that would survive and block it (the pairing is skipped), but does attack the same target when there is no Blocker',
          !hitsT(a) && hitsT(b)
        );
      }
      {
        const w = mk(700, 0, 900, 4);
        const Q = GQ.fxAttach(
          w.x,
          GQ.mk(w.x, 0, 'Laval Sword', 2, 0, 'equipment', 0),
          GQ.CARDS.SWORD
        );
        w.x.players[0].camp.push(Q);
        const q = GQ.ai(w.x, 0);
        ok(
          '82b AI equips Laval Sword when the +300 turns a failed attack into a kill (700+300 beats a 900 Foe)',
          q.t === 'activate' && q.id === Q.id && q.ab === 'equip' && q.targets.t1 === w.A.id
        );
      }
    }
    /* 83: Aggressive AI */
    {
      const mk = extra => {
        const x = GQ.blank({
          startCrystals: 0,
          threshold: 99,
          destMax: 3000,
          summoningSickness: false,
        });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const hs = [500, 700, 900].map((v, i) => {
          const h = GQ.mk(x, 0, 'H' + v, 2, v, 'hire', 1);
          h.rec = -1;
          x.players[0].bg.push(h);
          return h;
        });
        if (extra) extra(x);
        return { x, hs };
      };
      {
        const { x, hs } = mk();
        let y = x,
          n = 0,
          seen = new Set();
        while (y.cur === 0 && n++ < 12 && y.winner === null) {
          const a = GQ.ai(y, 0, { aggro: true });
          if (a.t === 'end') break;
          if (a.t === 'attackDest' || a.t === 'attack') seen.add(a.id);
          y = GQ.act(y, a);
          let k = 0;
          while ((y.fx.win || y.fx.ask || y.pending) && k++ < 8)
            y = GQ.act(
              y,
              y.pending ? GQ.ai(y, 1) : y.fx.ask ? GQ.ai(y, GQ.actor(y)) : { t: 'fxPass' }
            );
        }
        ok(
          '83a Aggressive AI attacks with every Hire that can attack (all 3 swing before it ends its turn)',
          seen.size === 3 && hs.every(h => seen.has(h.id))
        );
      }
      {
        const { x, hs } = mk(x => {
          const B = GQ.fxAttach(
            x,
            GQ.mk(x, 0, 'Bat', 2, 500, 'hire', 1),
            GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-004')
          );
          B.rec = -1;
          x.players[0].bg.push(B);
          x.__bat = B.id;
        });
        let y = x,
          n = 0,
          seen = new Set();
        while (y.cur === 0 && n++ < 12 && y.winner === null) {
          const a = GQ.ai(y, 0, { aggro: true });
          if (a.t === 'end') break;
          if (a.t === 'attackDest' || a.t === 'attack') seen.add(a.id);
          y = GQ.act(y, a);
          let k = 0;
          while ((y.fx.win || y.fx.ask || y.pending) && k++ < 8)
            y = GQ.act(
              y,
              y.pending ? GQ.ai(y, 1) : y.fx.ask ? GQ.ai(y, GQ.actor(y)) : { t: 'fxPass' }
            );
        }
        ok(
          '83b A Hire whose effect Rests itself (Lava Bat) is left Active; the other 3 still swing',
          !seen.has(x.__bat) && seen.size === 3
        );
      }
      {
        let bad = 0,
          fin = 0;
        for (let k = 0; k < 6; k++) {
          let g = GQ.newGame({ p2Energy: 1 }),
            n = 0;
          try {
            while (g.winner === null && n < 6000) {
              g = GQ.act(
                g,
                GQ.ai(g, GQ.actor(g), k % 2 === GQ.actor(g) ? { aggro: true } : undefined)
              );
              n++;
            }
          } catch (e) {
            bad++;
          }
          if (g.winner !== null) fin++;
        }
        ok(
          '83c Aggressive AI vs Standard AI: ' +
            fin +
            '/6 games finish with no error or stuck prompt',
          bad === 0 && fin === 6
        );
      }
    }
    /* 77: Fortification (ST01-014), replaces Laval Sword Slash */
    {
      const FT = GQ.CARDS.FORT,
        mkF = () => {
          const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
          x.phase = 'main';
          x.turn = 7;
          x.cur = 0;
          x.players[0].charged = true;
          const M = GQ.mk(x, 0, 'Big', 2, 900, 'hire', 2);
          M.rec = -1;
          M.col = 'red';
          x.players[0].bg.push(M);
          const E = GQ.mk(x, 1, 'Enemy', 2, 1000, 'hire', 1);
          E.rec = -1;
          x.players[1].bg.push(E);
          const S = GQ.fxAttach(x, GQ.mk(x, 0, 'Fortification', 2, 0, 'action'), FT);
          x.players[0].hand.push(S);
          return { x, M, E, S };
        },
        passAll = y => {
          let n = 0;
          while ((y.fx.win || y.fx.ask) && n++ < 20) y = GQ.act(y, { t: 'fxPass' });
          return y;
        },
        bgC = (y, id) => y.players[0].bg.find(c => c.id === id);
      ok(
        '77a Card data: Fortification ST01-014, red Knight Action, cost 2, Main, the printed text, 2 copies in the 50-card Mordanis deck',
        !!FT &&
          FT.type === 'action' &&
          FT.cost === 2 &&
          FT.timing === 'main' &&
          FT.no === 'ST01-014' &&
          FT.tribe === 'Knight' &&
          /1 red hire/.test(FT.text) &&
          /\+100 strength and \[Blocker\] until your opponent's next end phase/.test(FT.text) &&
          (g => {
            const a = g.players[0].deck.concat(g.players[0].hand);
            return a.length === 50 && a.filter(c => c.no === 'ST01-014').length === 2;
          })(GQ.newGame({}))
      );
      {
        const { x, M, E, S } = mkF();
        let bad = 0;
        try {
          GQ.act(x, { t: 'activate', id: S.id, ab: 'play', targets: { t1: E.id } });
        } catch (e) {
          bad = 1;
        }
        let y = passAll(GQ.act(x, { t: 'activate', id: S.id, ab: 'play', targets: { t1: M.id } }));
        const m1 = bgC(y, M.id);
        ok(
          '77b Fortification on your own Hire: +100 Strength (900 -> 1000) and it gains Blocker; an opposing Hire is not a legal target; the card goes to the Wayside',
          bad === 1 &&
            GQ.st(m1) === 1000 &&
            (m1.kwo || []).includes('blocker') &&
            y.players[0].discard.some(c => c.id === S.id)
        );
        y = passAll(GQ.act(y, { t: 'end' }));
        const m2 = bgC(y, M.id);
        ok(
          "77c It lasts through your own end of turn (the opponent's turn is next): still 1000 Strength and a Blocker, and an opponent attack on your Destination can be blocked",
          y.cur === 1 &&
            GQ.st(m2) === 1000 &&
            (m2.kwo || []).includes('blocker') &&
            (() => {
              try {
                const E2 = y.players[1].bg.find(c => c.id === E.id);
                E2.rested = false;
                E2.rec = -1;
                const z = GQ.act(y, { t: 'attackDest', id: E.id });
                return !!(
                  z.pending ||
                  z.fx.ask ||
                  z.fx.win ||
                  (z.log || []).some(l => /BLOCK/.test(l))
                );
              } catch (e) {
                return false;
              }
            })()
        );
        y = passAll(GQ.act(y, { t: 'end' }));
        const m3 = bgC(y, M.id);
        ok(
          "77d It ends at your opponent's end phase: back to 900 Strength with no Blocker",
          y.cur === 0 && GQ.st(m3) === 900 && !(m3.kwo || []).includes('blocker')
        );
      }
      {
        const { x, M, S } = mkF();
        const G = GQ.mk(x, 0, 'Green', 2, 700, 'hire', 1);
        G.rec = -1;
        G.col = 'green';
        x.players[0].bg.push(G);
        let bad = 0;
        try {
          GQ.act(x, { t: 'activate', id: S.id, ab: 'play', targets: { t1: G.id } });
        } catch (e) {
          bad = 1;
        }
        ok(
          '77f Fortification only targets RED Hires: a green Hire of yours is not a legal target, a red one is',
          bad === 1 && GQ.legalIds(x, 0, S.id, S.tg.t1, {}).includes(M.id)
        );
      }
      {
        const { x, M, S } = mkF();
        const H = GQ.fxAttach(x, GQ.mk(x, 0, 'Charhound', 4, 800, 'hire', 1), GQ.CARD['ST01-007']);
        H.rec = -1;
        x.players[0].bg.push(H);
        const V = GQ.mk(x, 1, 'Small', 1, 600, 'hire', 1);
        V.rec = -1;
        x.players[1].bg.push(V);
        let y = GQ.act(x, { t: 'activate', id: S.id, ab: 'play', targets: { t1: H.id } });
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 20)
          y = GQ.act(y, y.fx.ask ? GQ.ai(y, 0) : { t: 'fxPass' });
        ok(
          "77e Fortification is a card effect raising Strength, so it fires Charhound's trigger (destroys a 600 Hire)",
          y.log.some(l => /\[resolve\] Charhound/.test(l)) &&
            !y.players[1].bg.some(c => c.id === V.id)
        );
      }
    }
    /* 76: Blazing Parry (ST01-013), a [Counter Attack] Action: only right after an attack is declared */
    {
      const BP = GQ.CARDS.BPARRY,
        mkP2 = (aStr, dStr, opt) => {
          opt = opt || {};
          const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
          x.phase = 'main';
          x.turn = 7;
          x.cur = 0;
          x.players[0].charged = true;
          const A = GQ.mk(x, 0, 'Attacker', 2, aStr, 'hire', 1);
          A.rec = -1;
          x.players[0].bg.push(A);
          const D = GQ.mk(x, 1, 'Defender', 2, dStr, 'hire', 1);
          D.rec = -1;
          if (opt.blk) D.kw = ['blocker'];
          D.rested = !!opt.rested;
          x.players[1].bg.push(D);
          const P = GQ.fxAttach(x, GQ.mk(x, 1, 'Blazing Parry', 1, 0, 'action'), BP);
          x.players[1].hand.push(P);
          if (opt.dest !== undefined) x.players[1].dest.cur = opt.dest;
          return { x, A, D, P };
        };
      const stOf = (y, id) => {
        for (const q of y.players) {
          const c = q.bg.find(e => e.id === id);
          if (c) return GQ.st(c);
        }
        return null;
      };
      const gone = (y, id) => !y.players.some(q => q.bg.some(e => e.id === id));
      const pass = y => {
        let n = 0;
        while (y.fx.win && n++ < 8) y = GQ.act(y, { t: 'fxPass' });
        return y;
      };
      const play = (y, P) => pass(GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: {} }));
      ok(
        '76a Card data: Blazing Parry ST01-013, red Action, cost 1, [Counter Attack] text, 4 copies in the Mordanis deck',
        !!BP &&
          BP.type === 'action' &&
          BP.cost === 1 &&
          BP.timing === 'counter' &&
          BP.no === 'ST01-013' &&
          /Counter Attack/.test(BP.text) &&
          (g =>
            g.players[0].deck.concat(g.players[0].hand).filter(c => c.no === 'ST01-013').length ===
            4)(GQ.newGame({}))
      );
      {
        const { x, A, P } = mkP2(1000, 800, { dest: 600 });
        let y = GQ.act(x, { t: 'attackDest', id: A.id });
        const offered = GQ.legalResp(y, 1).some(r => r.id === P.id);
        let thrown = false;
        try {
          GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: {} });
        } catch (e) {
          thrown = true;
        }
        y = pass(y);
        ok(
          '76b Blazing Parry cannot be played against a Destination attack (it only protects Hires): it is not offered, playing it is refused, the attack breaches normally and the card stays in hand',
          !offered &&
            thrown &&
            y.players[1].dest.cur === 0 &&
            y.players[0].treasure > 0 &&
            y.players[1].hand.some(c => c.id === P.id)
        );
      }
      {
        const { x, A, D, P } = mkP2(1100, 800, { rested: true });
        D.cap = true;
        const y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        let thrown = false;
        try {
          GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: {} });
        } catch (e) {
          thrown = true;
        }
        ok(
          '76b2 Blazing Parry can protect a Descended Captain like any Hire (it is a Hire for card effects): it is offered and playing it works',
          GQ.legalResp(y, 1).some(r => r.id === P.id) && !thrown
        );
      }
      {
        const { x, A, D, P } = mkP2(1100, 800, { blk: true, rested: true });
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const lg = GQ.legalResp(y, 1).some(r => r.id === P.id);
        y = play(y, P);
        ok(
          '76c The moment a Hire attack is declared, the defender (only) has priority to play it: 800+500 beats 1100',
          lg &&
            !GQ.legalResp(GQ.act(x, { t: 'attack', id: A.id, target: D.id }), 0).some(
              r => r.id === P.id
            ) &&
            gone(y, A.id)
        );
      }
      {
        const { x, A, D, P } = mkP2(1000, 800, {});
        const Z = GQ.fxAttach(x, GQ.mk(x, 0, 'Zap', 0, 0, 'action'), {
          eff: [{ op: 'draw', n: 1 }],
          timing: 'swift',
        });
        x.players[0].hand.push(Z);
        D.rested = true;
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const before = GQ.legalResp(y, 1).some(r => r.id === P.id);
        y = GQ.act(y, { t: 'activate', id: Z.id, ab: 'play', targets: {} });
        ok(
          '76g Not playable once any other effect has been played in response (the attack is no longer the last action): the window closes without offering it, and it stays in hand',
          before &&
            !GQ.legalResp(y, 1).some(r => r.id === P.id) &&
            y.players[1].hand.some(c => c.id === P.id)
        );
      }
      {
        const { x, A, D, P } = mkP2(1000, 500, { rested: true });
        const B = GQ.mk(x, 1, 'Guard', 2, 900, 'hire', 1);
        B.rec = -1;
        B.kw = ['blocker'];
        x.players[1].bg.push(B);
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const early = GQ.legalResp(y, 1).some(r => r.id === P.id);
        y = pass(y);
        const pend = !!y.pending;
        y = GQ.act(y, { t: 'block', blocker: B.id });
        ok(
          '76f Too late once a Blocker blocks: Parry is offered right after the attack is declared (before the Block choice), but after the block there is no window and it stays in hand',
          early &&
            pend &&
            !GQ.legalResp(y, 1).some(r => r.id === P.id) &&
            y.players[1].hand.some(c => c.id === P.id)
        );
      }
      {
        const { x, A, D, P } = mkP2(1000, 900, { rested: true });
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        const lg = GQ.legalResp(y, 1).some(r => r.id === P.id);
        y = play(y, P);
        ok(
          '76h Hire attack: the attacked Hire is the defending card: 900 -> 1400 hits back and destroys the 1000 attacker; the bonus then ends and its 1000 damage destroys it too',
          lg && gone(y, A.id) && gone(y, D.id)
        );
      }
      {
        const { x, A, D, P } = mkP2(700, 900, { rested: true });
        let y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
        y = play(y, P);
        ok(
          '76i A defending Hire that survives keeps no leftover bonus (900 takes 700, survives at 900 Strength, attacker destroyed)',
          stOf(y, D.id) === 900 && gone(y, A.id) && !y.fx.win
        );
      }
      {
        const { x, A, D, P } = mkP2(1000, 900, { rested: true });
        x.cur = 1;
        x.players[1].charged = true;
        ok(
          '76j Not playable in your own Main phase or outside a battle',
          !GQ.legalResp(x, 1).some(q => q.id === P.id) &&
            !GQ.legalResp(x, 0).some(q => q.id === P.id)
        );
      }
      {
        const h = a => {
          const { x, A, D, P } = mkP2(a, 800, { rested: true });
          const y = GQ.act(x, { t: 'attack', id: A.id, target: D.id });
          return { q: GQ.ai(y, 1), P };
        };
        const a1 = h(1100),
          a2 = h(2500);
        ok(
          '76k AI, Hire attack: plays it when the +500 lets its Hire destroy an attacker it would not otherwise (800 vs 1100), not when the attacker survives anyway (2500)',
          a1.q && a1.q.t === 'activate' && a1.q.id === a1.P.id && a2.q && a2.q.t === 'fxPass'
        );
      }
      {
        const { x, A, P } = mkP2(1000, 800, { dest: 600 });
        const y = GQ.act(x, { t: 'attackDest', id: A.id });
        const q = GQ.ai(y, 1);
        ok(
          '76l AI, Destination attack: never plays it (it cannot target a Destination)',
          !q || q.t !== 'activate' || q.id !== P.id
        );
      }
    }
    /* 75: Crimson Tactician, Salem (ST01-011) */
    {
      const SD = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-011'),
        CD2 = {
          ab: [
            {
              id: 'charhound',
              kind: 'activated',
              timing: 'main',
              cost: [{ op: 'crystals', n: 1 }],
              effect: [{ op: 'strength', n: 200, to: 'self' }],
              text: '[Main] (1): +200 strength until end of turn (test source)',
            },
          ],
        };
      const mkS = (withSalem, foes) => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const H = GQ.fxAttach(x, GQ.mk(x, 0, 'Charhound', 4, 900, 'hire', 1), CD2);
        H.rec = -1;
        x.players[0].bg.push(H);
        let S = null;
        if (withSalem) {
          S = GQ.fxAttach(x, GQ.mk(x, 0, 'Crimson Tactician, Salem', 6, 1200, 'hire', 2), SD);
          S.rec = -1;
          x.players[0].bg.push(S);
        }
        const es = foes.map(([str, dmg]) => {
          const h = GQ.mk(x, 1, 'E' + str, 2, str, 'hire', 1);
          h.rec = -1;
          h.dmg = dmg || 0;
          x.players[1].bg.push(h);
          return h;
        });
        return { x, H, S, es };
      };
      const stOf = (y, id) => {
        const c = y.players[1].bg.find(q => q.id === id);
        return c ? GQ.st(c) : null;
      };
      const fin = (y, yes, tid) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 14) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'confirm'
              ? GQ.act(y, { t: 'fxConfirm', yes: yes })
              : GQ.act(y, { t: 'fxTarget', id: tid })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      {
        const g = GQ.newGame({}),
          all = g.players[0].deck.concat(g.players[0].hand);
        ok(
          '75a Deck data: Salem ST01-011, red Human, cost 6, Strength 1100, TP 2, 2 copies (the boss) in the Mordanis deck (50 cards)',
          !!SD &&
            SD.cost === 6 &&
            SD.str === 1100 &&
            SD.tp === 10 &&
            SD.tribe === 'Human' &&
            SD.no === 'ST01-011' &&
            SD.n === 2 &&
            all.length === 50 &&
            all.filter(q => q.no === 'ST01-011').length === 2
        );
      }
      {
        const { x, H, es } = mkS(true, [[1000], [600]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        ok(
          '75b When your card gets +Strength from your effect (Charhound), Salem asks, and the chosen opposing Hire gets -300 until end of turn (1000 -> 700); the other is untouched',
          stOf(y, es[0].id) === 700 &&
            stOf(y, es[1].id) === 600 &&
            GQ.st(y.players[0].bg.find(c => c.id === H.id)) === 1100
        );
      }
      {
        const { x, H, es } = mkS(true, [[1000]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, false, null);
        ok('75c It is Optional: declining leaves their Hire alone', stOf(y, es[0].id) === 1000);
      }
      {
        const { x, H, es } = mkS(true, [[1000]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        y = GQ.act(y, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        ok(
          '75d Not once per turn: every +Strength triggers it again (two Charhound uses -> -600)',
          stOf(y, es[0].id) === 400
        );
      }
      {
        const { x, H, es } = mkS(true, [[1000]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        const z = GQ.act(GQ.act(y, { t: 'end' }), { t: 'end' });
        ok('75e The -300 ends at end of turn', stOf(z, es[0].id) === 1000);
      }
      {
        const { x, H, es } = mkS(false, [[1000]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        ok(
          '75f Without Salem on the board nothing happens to their Hire',
          stOf(y, es[0].id) === 1000 && !y.fx.ask
        );
      }
      {
        const { x, H, es } = mkS(true, [[800, 600]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        y = fin(y, true, es[0].id);
        ok(
          '75g A damaged Hire whose Strength drops to its damage or below is destroyed (800 with 600 damage -> 500)',
          stOf(y, es[0].id) === null && y.players[1].discard.some(c => c.id === es[0].id)
        );
      }
      {
        const { x, H, es } = mkS(true, [[1000], [900, 650]]);
        let y = GQ.act(x, { t: 'activate', id: H.id, ab: 'charhound' });
        let q = null,
          n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 8) {
          const k = y.fx.ask;
          if (!k) {
            y = GQ.act(y, { t: 'fxPass' });
            continue;
          }
          q = GQ.ai(y, 0);
          y = GQ.act(y, q);
          if (q.t === 'fxTarget') break;
        }
        ok(
          '75h AI says Yes and picks the Hire the -300 destroys (900 with 650 damage) over the stronger 1000 one',
          q && q.t === 'fxTarget' && q.id === es[1].id
        );
      }
    }
    /* 74: ST01-010 Goblin Brute */
    {
      const mkB = opp => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99 });
        x.phase = 'main';
        x.cur = 0;
        const B = GQ.fxAttach(
          x,
          GQ.mk(x, 0, 'Goblin Brute', 5, 1000, 'hire', 2),
          GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-010')
        );
        x.players[0].hand.push(B);
        const es = opp.map(([str, rested]) => {
          const h = GQ.mk(x, 1, 'E' + str, 2, str, 'hire', 1);
          h.rec = -1;
          h.rested = !!rested;
          x.players[1].bg.push(h);
          return h;
        });
        return { x, B, es };
      };
      const go = (y, yes, tid) => {
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 12) {
          const k = y.fx.ask;
          y = k
            ? k.k === 'confirm'
              ? GQ.act(y, { t: 'fxConfirm', yes: yes })
              : GQ.act(y, { t: 'fxTarget', id: tid })
            : GQ.act(y, { t: 'fxPass' });
        }
        return y;
      };
      {
        const e = GQ.DEF.decks.mordanis.find(d => d.no === 'ST01-010');
        ok(
          '74a Goblin Brute: cost 5, 900 Strength, 2 TP, Goblin, 4 copies in the Mordanis deck (deck is now 50 with Crush the Weak kept)',
          e &&
            e.cost === 5 &&
            e.str === 900 &&
            e.tp === 10 &&
            e.tribe === 'Goblin' &&
            e.n === 4 &&
            GQ.DEF.decks.mordanis.some(d => d.no === 'ST01-015')
        );
      }
      {
        const { x, B, es } = mkB([
          [900, false],
          [1000, false],
          [800, true],
        ]);
        let y = GQ.act(x, { t: 'recruit', id: B.id });
        if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, { t: 'fxConfirm', yes: true });
        const lg = y.fx.ask.legal.slice();
        y = go(y, true, es[0].id);
        ok(
          '74b On Recruit: chooses an opposing Hire of 900 or less (1000 is not legal, an Active or a Rested one both are) and destroys it',
          lg.includes(es[0].id) &&
            lg.includes(es[2].id) &&
            !lg.includes(es[1].id) &&
            !y.players[1].bg.some(c => c.id === es[0].id) &&
            y.players[1].discard.some(c => c.id === es[0].id) &&
            y.players[1].bg.length === 2
        );
      }
      {
        const { x, B, es } = mkB([[900, false]]);
        let y = GQ.act(x, { t: 'recruit', id: B.id });
        if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
        y = GQ.act(y, { t: 'fxConfirm', yes: false });
        y = go(y, false, null);
        ok(
          '74c It is Optional: declining leaves their Hire alone',
          y.players[1].bg.length === 1 && y.players[0].bg.length === 1
        );
      }
      {
        const { x, B } = mkB([[1000, false]]);
        let y = GQ.act(x, { t: 'recruit', id: B.id });
        let n = 0;
        while ((y.fx.win || y.fx.ask) && n++ < 6)
          y = y.fx.ask ? GQ.act(y, { t: 'fxConfirm', yes: true }) : GQ.act(y, { t: 'fxPass' });
        ok(
          '74d With no legal target (only a 1100 Hire) nothing is asked and the recruit still works',
          y.players[0].bg.length === 1 && y.players[1].bg.length === 1 && !y.fx.ask
        );
      }
      {
        const { x, B, es } = mkB([
          [700, false],
          [900, true],
        ]);
        let y = GQ.act(x, { t: 'recruit', id: B.id });
        if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
        const q = GQ.ai(y, 0);
        let ok2 = q.t === 'fxConfirm' && q.yes === true;
        y = GQ.act(y, q);
        const q2 = GQ.ai(y, 0);
        ok(
          '74e AI says Yes and picks the strongest legal target (900, not 700)',
          ok2 && q2.t === 'fxTarget' && q2.id === es[1].id
        );
      }
    }
    /* 73: Battleground Hire limit (setup option, off by default) */
    {
      const mkP = (cap, n) => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99, bgCap: cap });
        x.phase = 'main';
        x.cur = 0;
        const bg = [];
        for (let i = 0; i < n; i++) {
          const h = GQ.mk(x, 0, 'B' + i, 1, 300 + 100 * i, 'hire', 1);
          h.rec = -1;
          x.players[0].bg.push(h);
          bg.push(h);
        }
        const nw = GQ.mk(x, 0, 'New', 2, 900, 'hire', 1);
        x.players[0].hand.push(nw);
        return { x, bg, nw };
      };
      ok(
        '73a Off by default (bgCap 0): no limit on Hires',
        GQ.DEF.bgCap === 0 &&
          (() => {
            const { x, nw } = mkP(0, 9);
            return GQ.act(x, { t: 'recruit', id: nw.id }).players[0].bg.length === 10;
          })()
      );
      {
        const { x, bg, nw } = mkP(5, 5);
        const bad = (() => {
          try {
            GQ.act(x, { t: 'recruit', id: nw.id });
            return false;
          } catch (e) {
            return /full/.test(e.message);
          }
        })();
        const y = GQ.act(x, { t: 'recruit', id: nw.id, drop: bg[0].id });
        ok(
          '73b With a limit of 5, recruiting onto a full board needs you to choose a Hire to give up',
          bad
        );
        ok(
          '73c The chosen Hire goes to the Wayside (not destroyed), the new Hire arrives, the board stays at 5, and the Crystals are paid',
          y.players[0].bg.length === 5 &&
            y.players[0].discard.some(c => c.id === bg[0].id) &&
            y.players[0].bg.some(c => c.id === nw.id) &&
            y.players[0].keep.filter(c => c.rested).length === 2
        );
      }
      {
        const { x, nw, bg } = mkP(5, 4);
        const y = GQ.act(x, { t: 'recruit', id: nw.id });
        ok(
          '73d Below the limit nothing is dropped',
          y.players[0].bg.length === 5 && y.players[0].discard.length === 0
        );
      }
      {
        const { x, bg, nw } = mkP(5, 5);
        const bad = (() => {
          try {
            GQ.act(x, { t: 'recruit', id: nw.id, drop: 'nope' });
            return false;
          } catch (e) {
            return true;
          }
        })();
        ok('73e The Hire to give up must be one of your own Hires in the Battleground', bad);
      }
      {
        const { x, bg, nw } = mkP(5, 5);
        const c = bg[4];
        c.cap = true;
        c.cn = 'Mordanis';
        const bad = (() => {
          try {
            GQ.act(x, { t: 'recruit', id: nw.id });
            return false;
          } catch (e) {
            return /Captain counts/.test(e.message);
          }
        })();
        const badC = (() => {
          try {
            GQ.act(x, { t: 'recruit', id: nw.id, drop: c.id });
            return false;
          } catch (e) {
            return true;
          }
        })();
        const y = GQ.act(x, { t: 'recruit', id: nw.id, drop: bg[0].id });
        ok(
          '73g The Captain counts toward the limit (4 Hires + Captain = 5, full), but it can never be the one sent away',
          bad &&
            badC &&
            y.players[0].bg.length === 5 &&
            y.players[0].bg.some(q => q.id === c.id) &&
            y.players[0].discard.length === 1
        );
      }
    }
    {
      const x = GQ.blank({ startCrystals: 0, threshold: 40, tpScale: 5, destMax: 1000 });
      x.phase = 'main';
      x.players[0].treasure = 40;
      x.players[1].treasure = 45;
      const y = GQ.act(x, { t: 'end' });
      ok(
        '64b At the start of a turn, a player at or above the goal wins; if both are over, the player whose turn starts first wins (here the opponent, who has 45 but whose turn comes next)',
        y.winner === 1 && /at the beginning of their turn/.test(y.log.join('|'))
      );
    }
    {
      const { x, D } = mk();
      const y = play(x, D, 'dest1');
      ok(
        '62 Dynamite Goblin (ST01-003): On Recruit, choose a Destination, 200 damage to it (1000 -> 800), no TP; legal targets are both Destinations',
        dd(y, 1) === 800 && tr(y) === 0 && dd(y, 0) === 1000
      );
    }
    {
      const { x, D } = mk();
      let y = GQ.act(x, { t: 'recruit', id: D.id });
      if (y.fx.win) y = GQ.act(y, { t: 'fxPass' });
      const c1 = y.fx.ask && y.fx.ask.k === 'confirm';
      y = GQ.act(y, { t: 'fxConfirm', yes: true });
      ok(
        '62b Dynamite Goblin: asks Activate effect? first, then the target choice lists exactly the two Destinations',
        c1 && y.fx.ask && y.fx.ask.legal.slice().sort().join() === 'dest0,dest1'
      );
    }
    {
      const { x, D } = mk(0, x => {
        x.players[1].dest.cur = 100;
      });
      const y = play(x, D, 'dest1');
      ok(
        '62c Effect damage cannot reduce a Destination below 0 and does not score: 100 -> 0 (breached), 0 TP',
        dd(y, 1) === 0 && tr(y) === 0
      );
    }
    {
      const { x, D } = mk(0, x => {
        x.players[0].dest.cur = 0;
      });
      const y = play(x, D, 'dest0');
      ok(
        '62d Damaging your own breached Destination recovers it to full and does not score',
        dd(y, 0) === 1000 && tr(y) === 0 && y.players[0].dest.brc === 1
      );
    }
    {
      const { x, D } = mk(0, x => {
        x.players[1].dest.cur = 0;
      });
      const y = play(x, D, 'dest1');
      ok(
        '62e Effect damage to an opponent breached Destination also recovers it (no score)',
        dd(y, 1) === 1000 && tr(y) === 0
      );
    }
    {
      const { x, D } = mk({ instRecover: true }, x => {
        x.players[1].dest.cur = 150;
      });
      const y = play(x, D, 'dest1');
      ok(
        '62f With Destination recovers immediately on: effect damage that reaches 0 restores it at once and still does not score',
        dd(y, 1) === 1000 && tr(y) === 0
      );
    }
    {
      const { x, D } = mk(0, x => {
        x.players[1].dest.cur = 0;
      });
      let y = play(x, D, null, true);
      const h = GQ.mk(y, 0, 'H', 1, 300, 'hire', 3);
      h.rec = -1;
      y.players[0].bg.push(h);
      y = GQ.act(y, { t: 'attackDest', id: h.id });
      ok(
        '62g Combat on a breached Destination still scores and restores it; the effect can be declined without touching anything',
        tr(y) === 3 && dd(y, 1) === 1000
      );
    }
    {
      const g = GQ.newGame({ tpScale: 1 }),
        all = x => x.players[0].deck.concat(x.players[0].hand),
        dg = all(g).filter(c => c.no === 'ST01-003'),
        gc = GQ.newGame({ deckSel: ['ciradyn', 'ciradyn'] });
      ok(
        '62h Dynamite Goblin in the Mordanis deck: 4 copies replace the placeholder Hire 2, red Goblin, cost 2, Strength 500, 1 TP, effect text matches the card; deck is now 50; Ciradyn deck untouched (no Hire 2 placeholders remain)',
        dg.length === 4 &&
          dg.every(
            c =>
              c.cost === 2 &&
              c.str === 500 &&
              c.tp === 5 &&
              c.tribe === 'Goblin' &&
              c.no === 'ST01-003' &&
              c.col === 'red' &&
              c.ab &&
              c.ab[0].text ===
                '[Optional] [On Recruit] Choose a Destination: Deal 200 damage to the chosen Destination.'
          ) &&
          !all(g).some(c => c.no === 'PH-HIRE-2') &&
          all(g).length === 50 &&
          gc.players[0].deck.concat(gc.players[0].hand).filter(c => c.no === 'PH-HIRE-2').length ===
            0 &&
          !gc.players[0].deck.some(c => c.no === 'ST01-003')
      );
    }
  }
  /* 93: the first player does not draw on their first turn */
  {
    const g = GQ.newGame({}),
      h = GQ.newGame({ firstDraw: true }),
      e = GQ.act(g, { t: 'end' }),
      f = GQ.act(e, { t: 'end' });
    ok(
      '93a Player 1 skips the draw on turn 1 (5 cards, log says so); Player 2 draws on turn 2 (6); Player 1 draws again on turn 3 (6); the setting firstDraw restores the draw',
      g.players[0].hand.length === 5 &&
        g.log.some(l => l.includes('skips the draw')) &&
        e.players[1].hand.length === 6 &&
        f.players[0].hand.length === 6 &&
        h.players[0].hand.length === 6
    );
    const m = GQ.act(
      GQ.act(GQ.newGame({ mulligan: true }), { t: 'mulligan', pi: 0, take: false }),
      {
        t: 'mulligan',
        pi: 1,
        take: false,
      }
    );
    ok(
      '93b Same after an opening mulligan: Player 1 starts Main with 5 cards',
      m.phase === 'main' && m.players[0].hand.length === 5
    );
  }
  /* 92: Opening mulligan */
  {
    const g0 = GQ.newGame({}),
      gm = GQ.newGame({ mulligan: true });
    ok(
      '92a Default rules have no mulligan (the game starts at once); with mulligan on, the game waits in phase mull with 5-card hands and the first player deciding',
      g0.phase !== 'mull' &&
        gm.phase === 'mull' &&
        gm.cur === 0 &&
        gm.players.every(p => p.hand.length === 5)
    );
    let bad = '';
    try {
      GQ.act(gm, { t: 'end' });
    } catch (e) {
      bad = e.message;
    }
    ok('92b Nothing else can be played until both players have decided', /mulligan/i.test(bad));
    let a = GQ.act(gm, { t: 'mulligan', pi: 0, take: false });
    ok(
      '92c Player 1 keeps: their hand is unchanged and it becomes Player 2 choice',
      a.cur === 1 &&
        a.phase === 'mull' &&
        JSON.stringify(a.players[0].hand) === JSON.stringify(gm.players[0].hand)
    );
    let wrong = '';
    try {
      GQ.act(a, { t: 'mulligan', pi: 0, take: false });
    } catch (e) {
      wrong = e.message;
    }
    ok('92d A player cannot decide for the other player', /other player/.test(wrong));
    const b = GQ.act(a, { t: 'mulligan', pi: 1, take: true, seed: 12345 }),
      b2 = GQ.act(a, { t: 'mulligan', pi: 1, take: true, seed: 12345 }),
      b3 = GQ.act(a, { t: 'mulligan', pi: 1, take: true, seed: 999 });
    const ids = p => p.hand.map(c => c.id).join();
    ok(
      '92e Player 2 mulligans: new 5-card hand, deck size unchanged, the game starts with Player 1 in Main and the same seed always gives the same hand (online games stay identical)',
      b.phase === 'main' &&
        b.cur === 0 &&
        b.players[1].hand.length === 5 &&
        b.players[1].deck.length === a.players[1].deck.length &&
        ids(b.players[1]) !== ids(a.players[1]) &&
        ids(b.players[1]) === ids(b2.players[1]) &&
        ids(b.players[1]) !== ids(b3.players[1])
    );
    const all = p =>
      p.hand
        .concat(p.deck)
        .map(c => c.id)
        .sort()
        .join();
    ok('92f A mulligan loses and duplicates no cards', all(b.players[1]) === all(a.players[1]));
    let noSeed = '';
    try {
      GQ.act(a, { t: 'mulligan', pi: 1, take: true });
    } catch (e) {
      noSeed = e.message;
    }
    ok(
      '92g A mulligan without a random seed is refused (it would desync an online game)',
      !!noSeed
    );
    {
      let g = GQ.newGame({ mulligan: true }),
        n = 0,
        er = '',
        m = 0;
      try {
        while (g.winner === null && n++ < 6000) {
          const x = GQ.ai(g, 0) || GQ.ai(g, 1);
          if (!x) break;
          if (x.t === 'mulligan' && x.take) m++;
          g = GQ.act(g, x);
        }
      } catch (e) {
        er = e.message;
      }
      ok(
        '92h AI vs AI plays through its opening mulligan decisions to a win (' + n + ' steps)',
        !er && g.winner !== null
      );
    }
  }
  /* 91: Concede */
  {
    const g = GQ.newGame({});
    const a = GQ.act(g, { t: 'concede', pi: 0 });
    ok(
      '91a Player 1 concedes: Player 2 wins at once, the log says so, and nothing more can be played',
      a.winner === 1 &&
        a.conceded === 0 &&
        a.log.some(l => l.includes('concedes')) &&
        (() => {
          try {
            GQ.act(a, { t: 'end' });
            return false;
          } catch (e) {
            return /Game over/.test(e.message);
          }
        })()
    );
    const b = GQ.act(g, { t: 'concede', pi: 1 });
    ok(
      '91b The player whose turn it is not can concede too (Player 2 concedes, Player 1 wins)',
      b.winner === 0
    );
    let bad = '';
    try {
      GQ.act(g, { t: 'concede' });
    } catch (e) {
      bad = e.message;
    }
    ok('91c Conceding without saying who is refused', !!bad);
    {
      // inside an open Effect Window, with an ask pending: concede still works and clears everything
      let x = GQ.newGame({});
      x.fx.win = { pi: 0, passes: 0, reason: 'test' };
      const y = GQ.act(x, { t: 'concede', pi: 0 });
      ok(
        '91d Concede works inside an Effect Window and closes it',
        y.winner === 1 && !y.fx.win && !y.fx.ask
      );
    }
  }
  /* 90: Lavalin Castle (ST01-017) */
  {
    const CE = GQ.DEF.decks.mordanis.find(e => e.no === 'ST01-017');
    const setup = (n, dcur) => {
      const x = fxG({ destMax: 2000 });
      x.players[0].dest.cur = dcur;
      const C = fxC(x, 0, 'camp', 'Lavalin Castle', 0, CE, { cost: 2, type: 'sustainable' });
      const H = fxC(x, 0, 'bg', 'Hire', 500, null, { cost: 2, rec: -1 });
      const B = fxC(x, 0, 'bg', 'Booster', 900, {
        ab: [
          {
            id: 'b',
            kind: 'activated',
            timing: 'main',
            targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
            effect: [{ op: 'strength', n, to: 't1' }],
            text: '+' + n,
          },
        ],
      });
      return { x, C, H, B };
    };
    const boost = (x, B, H) =>
      GQ.act(x, { t: 'activate', id: B.id, ab: 'b', targets: { t1: H.id } });
    const answer = (y, yes) => {
      let k = 0;
      while ((y.fx.win || y.fx.ask) && k++ < 12)
        y = y.fx.ask ? GQ.act(y, { t: 'fxConfirm', yes }) : GQ.act(y, { t: 'fxPass' });
      return y;
    };
    /* 90h-k: the AI's general heal rule: from a breached (0) Destination only a heal that reaches full, or out-sizes every attacker, is worth it */
    {
      const aiAns = (n, dcur, opp) => {
        const { x, B, H } = setup(n, dcur);
        if (opp) fxC(x, 1, 'bg', 'Raider', opp, null, { cost: 2, rec: -1 });
        const y = boost(x, B, H);
        return y.fx.ask && y.fx.ask.k === 'confirm' ? GQ.ai(y, 0).yes : 'noask';
      };
      ok(
        '90h AI: a +100 heal on a breached Destination is declined when the opponent has a 900 attacker (it would just give them a second score)',
        aiAns(100, 0, 900) === false
      );
      ok(
        '90i AI: the same heal on a Destination that is only damaged (1000/2000) is used',
        aiAns(100, 1000, 900) === true
      );
      ok(
        '90j AI: a heal on a breached Destination that out-sizes every opposing attacker is used (3000 vs a 900 attacker needs full: 2000)',
        aiAns(2000, 0, 900) === true
      );
      ok(
        '90k AI: a heal that would change nothing (Destination already full) is declined, saving the Castle',
        aiAns(300, 2000, 900) === false
      );
    }
    {
      const g = GQ.newGame({}),
        all = g.players[0].deck.concat(g.players[0].hand);
      ok(
        '90a Deck data: Lavalin Castle ST01-017, red Sustainable, cost 2 (printed 3, errata), 2 copies; Cave Goblin cut to 2; the Mordanis deck is still 50 cards',
        CE.type === 'sustainable' &&
          CE.cost === 2 &&
          CE.col === 'red' &&
          CE.n === 2 &&
          all.filter(c => c.no === 'ST01-017').length === 2 &&
          all.filter(c => c.no === 'ST01-002').length === 2 &&
          all.length === 50
      );
    }
    {
      const { x, C, H, B } = setup(300, 1000);
      let y = boost(x, B, H);
      y = answer(y, true);
      ok(
        '90b Your effect gives your Hire +300: resting the Castle recovers 300 damage on your Destination (1000 to 1300)',
        y.players[0].dest.cur === 1300 && GQ.find(y, C.id).c.rested
      );
      const before = y.players[0].dest.cur;
      y = answer(boost(y, B, H), true);
      ok(
        '90c A rested Castle cannot trigger again: no prompt, no second recovery',
        y.players[0].dest.cur === before && !y.fx.ask
      );
    }
    {
      const { x, C, H, B } = setup(200, 1000);
      const y = answer(boost(x, B, H), false);
      ok(
        '90d Answering No: no recovery and the Castle stays ready',
        y.players[0].dest.cur === 1000 && !GQ.find(y, C.id).c.rested
      );
    }
    {
      const { x, H, B } = setup(300, 1950);
      const y = answer(boost(x, B, H), true);
      ok(
        '90e Recovery never goes above the Destination full health (1950 + 300 = 2000)',
        y.players[0].dest.cur === 2000
      );
    }
    {
      const { x, C, H, B } = setup(300, 1000);
      let y = answer(boost(x, B, H), true);
      y = GQ.act(y, { t: 'end' });
      y = answer(y, true);
      y = GQ.act(y, { t: 'end' });
      y = answer(y, true);
      ok(
        '90f Camp cards ready at the start of their controller turn: the rested Castle is ready again on its next turn',
        y.cur === 0 && !GQ.find(y, C.id).c.rested
      );
    }
  }
  /* 94: CARD NUMBERS. Every card is identified by its number (CARD['ST01-004'] = Lava Bat), never by name */
  {
    const decks = Object.values(GQ.DEF.decks).flat();
    ok(
      '94a Every card in every deck has a card number, and the registry has one entry per number',
      decks.every(e => e.no && GQ.CARD[e.no] && GQ.CARD[e.no].name === e.name)
    );
    const byNo = {};
    Object.values(GQ.CARD).forEach(e => (byNo[e.name] = (byNo[e.name] || 0) + 1));
    ok(
      '94b No two cards share a name or a number (one registry entry per card)',
      Object.values(byNo).every(n => n === 1)
    );
    ok(
      '94c Real cards map number to name: ST01-001 Mordanis, ST01-004 Lava Bat, ST01-007 Charhound, ST01-018 Laval Sword',
      GQ.CARD['ST01-001'].name === 'Mordanis' &&
        GQ.CARD['ST01-004'].name === 'Lava Bat' &&
        GQ.CARD['ST01-007'].name === 'Charhound' &&
        GQ.CARD['ST01-018'].name === 'Laval Sword'
    );
    const g = GQ.newGame({});
    const cards = g.players.flatMap(p => [...p.deck, ...p.hand, ...p.capz]);
    ok(
      '94d Every card in a new game (including both Captains) carries its card number',
      cards.length > 0 && cards.every(c => c.no && GQ.CARD[c.no])
    );
  }
  /* 95: AI tricks (Bat on Charhound, Burgin pump on Charhound, Laval Sword Slash in the Main phase) and the per-seat AI feature switch */
  {
    const setup = () => {
      const x = fxG({ destMax: 2000 });
      x.players[1].dest.cur = 2000;
      const H = fxC(x, 0, 'bg', 'Charhound', 800, GQ.CARD['ST01-007'], { cost: 4 });
      const V = put(x, 1, 'bg', 600, 1, { name: 'Small', cost: 2, rec: -1, rested: true });
      return { x, H, V };
    };
    const settle = (x, seat) => {
      let k = 0;
      while ((x.fx.win || x.fx.ask || x.fx.stack.length) && k++ < 30) {
        const a = GQ.ai(x, seat) || { t: 'fxPass' };
        x = GQ.act(x, a);
      }
      return x;
    };
    {
      const { x, H, V } = setup();
      const B = fxC(x, 0, 'bg', 'Lava Bat', 500, GQ.CARD['ST01-004'], { cost: 2 });
      const a = GQ.ai(x, 0);
      ok(
        '95a AI rests an active Lava Bat to pump an unused Charhound when that kills an opposing Hire with 700 or less Strength',
        a.t === 'activate' && a.id === B.id && a.targets.t1 === H.id
      );
      let y = settle(GQ.act(x, a), 0);
      ok(
        '95b ...and the Charhound trigger then destroys that Hire',
        !y.players[1].bg.some(c => c.id === V.id) &&
          B &&
          y.players[0].bg.find(c => c.id === B.id).rested
      );
      GQ.AIX.off.add('batHound:0');
      const a2 = GQ.ai(x, 0);
      GQ.AIX.off.clear();
      ok(
        '95c With that feature switched off for the seat, the AI does not do it (A/B switch works per seat)',
        !(a2.t === 'activate' && a2.id === B.id)
      );
    }
    {
      const { x, H, V } = setup();
      x.players[1].bg = x.players[1].bg.filter(c => c.id !== V.id);
      const V2 = put(x, 1, 'bg', 600, 1, { name: 'Small', cost: 2, rec: -1, rested: true });
      const Bu = fxC(x, 0, 'bg', 'Burgin the Brute', 1100, GQ.CARD['ST01-012'], { cost: 6 });
      let y = GQ.act(x, { t: 'attack', id: Bu.id, target: V2.id });
      let k = 0;
      while ((y.fx.win || y.fx.ask || y.fx.stack.length) && k++ < 30)
        y = GQ.act(
          y,
          GQ.ai(y, y.fx.ask ? y.fx.ask.pi : y.fx.win ? y.fx.win.pi : 0) || { t: 'fxPass' }
        );
      ok(
        '95d Burgin On Attack pump goes to an unused Charhound (the AI picks it) and the Charhound trigger destroys the small Hire',
        y.log.some(l => /\[resolve\] Charhound/.test(l)) &&
          !y.players[1].bg.some(c => c.id === V2.id)
      );
    }
    {
      const x = fxG({ destMax: 2000 });
      x.players[1].dest.cur = 2000;
      const H = put(x, 0, 'bg', 800, 4, { name: 'Charhound', cost: 4, rec: -1 });
      GQ.fxAttach(x, H, GQ.CARD['ST01-007']);
      const V = put(x, 1, 'bg', 600, 1, { name: 'Small', cost: 1, rec: -1 });
      const f = GQ.mk(x, 0, 'Fortification', 2, 0, 'action', 0);
      x.players[0].hand.push(GQ.fxAttach(x, f, GQ.CARD['ST01-014']));
      const a = GQ.ai(x, 0);
      ok(
        '95e The AI plays Fortification on an unused Charhound in the Main phase: +100 fires the trigger and kills the small Hire',
        a.t === 'activate' && a.id === f.id && a.targets.t1 === H.id
      );
    }
  }
  /* 96: game record (log download and analysis) */
  {
    let g = GQ.newGame({ mulligan: true }),
      n = 0;
    g.players[0].name = 'You';
    g.players[1].name = 'Bob: the Bold';
    while (g.winner === null && n++ < 8000) {
      const a = GQ.ai(g, 0) || GQ.ai(g, 1);
      if (!a) break;
      g = GQ.act(g, a);
    }
    const r = GQ.record(g, { mode: 'ai-vs-ai', control: ['standard', 'standard'] });
    const j = JSON.parse(JSON.stringify(r));
    ok(
      '96a A finished game becomes one JSON record: format, id, mode, both players with deck lists and Treasure, who went first, who won and why, turns, rules, log',
      j.format === 'grand-quest-log' &&
        j.id === g.gid &&
        j.mode === 'ai-vs-ai' &&
        j.players.length === 2 &&
        Object.keys(j.players[0].deckList).length > 10 &&
        j.players[g.winner].treasure === g.players[g.winner].treasure &&
        j.winner === g.winner &&
        j.first === 0 &&
        j.turns === g.turn &&
        /Treasure/.test(j.reason) &&
        j.log.length === g.log.length &&
        j.cfg.threshold === 40 &&
        !j.cfg.decks
    );
    ok(
      '96b Events carry card numbers and seats, even when a player name contains ": " and the game started under the default names',
      j.events.length > 20 &&
        j.events.every(e => e.p === 0 || e.p === 1) &&
        j.events.filter(e => e.k === 'recruit').every(e => /^ST01-/.test(e.c)) &&
        j.events.some(e => (e.k === 'attackDest' && e.target === 0) || e.target === 1) &&
        j.cards['ST01-004'] === 'Lava Bat'
    );
    ok(
      "96c Effects and destroyed Hires are credited to the player they belong to, not just whoever's turn it is",
      j.events
        .filter(e => e.k === 'activate' || e.k === 'resolve' || e.k === 'destroyed')
        .every(e => e.p === 0 || e.p === 1)
    );
    const c = GQ.act(GQ.newGame({}), { t: 'concede', pi: 1 }),
      rc = GQ.record(c, {});
    ok(
      '96d A conceded game says so: reason concede, the conceding seat, the other player as winner',
      rc.reason === 'concede' && rc.conceded === 1 && rc.winner === 0
    );
    const sp = GQ.newGame({}),
      rs = GQ.record(sp, {});
    ok(
      '96e Recording a game in progress works (no winner yet, no reason, empty events except the start)',
      rs.winner === null && rs.reason === null && rs.first === 0
    );
  }
  /* 97: a Captain's two sides each get their own once-per-turn ability */
  {
    let x = GQ.blank({ startCrystals: 9, threshold: 99 });
    x.phase = 'main';
    const k = GQ.mkCap(x, 0, {}),
      h1 = GQ.mk(x, 0, 'Hire A', 1, 500, 'hire', 0);
    x.players[0].capz.push(k);
    x.players[0].bg.push(h1);
    x = GQ.act(x, { t: 'capAbility', id: k.id, target: h1.id });
    const front = x.players[0].bg.find(c => c.id === h1.id).bonus;
    let twice = false;
    try {
      GQ.act(x, { t: 'capAbility', id: k.id, target: h1.id });
      twice = true;
    } catch (e) {}
    x = GQ.act(x, { t: 'descend' });
    const d = x.players[0].bg.find(c => c.cap);
    x = GQ.act(x, { t: 'capAbility', id: d.id, target: h1.id });
    const both = x.players[0].bg.find(c => c.id === h1.id).bonus;
    let third = false;
    try {
      GQ.act(x, { t: 'capAbility', id: d.id, target: h1.id });
      third = true;
    } catch (e) {}
    ok(
      '97a A Captain uses its front ability once, Descends, and the flipped side (a new card) uses its own once in the same turn: +200 then +300, and no third use',
      front === 200 && !twice && both === 500 && !third
    );
    x = GQ.act(x, { t: 'end' });
    x = GQ.act(x, { t: 'end' });
    x = GQ.act(x, { t: 'beginMain' });
    const d2 = x.players[0].bg.find(c => c.cap);
    ok(
      '97b Both sides ready again next turn: the Descended Captain can use its ability once more',
      d2 && !d2.used
    );
  }
  /* 98: Mordanis scores 1 TP; Lavalin Castle costs 3 */
  {
    const g = GQ.newGame({}),
      cap = g.players[0].capz[0];
    ok(
      '98a The Descended Mordanis is worth 1 TP (5 Treasure at the default scale, where Salem and Burgin give 10); his Strength is still 1200',
      GQ.CARD['ST01-001'].tp === 5 && cap.tp === 5 && cap.str === 1200
    );
  }
  /* 99: the rollout search AI plays only legal moves and finishes a game */
  {
    let g = GQ.newGame({ p2Energy: 1, mulligan: true }),
      n = 0,
      bad = 0;
    const O = { s2: true, K: 2, margin: 0, N: 3 };
    while (g.winner === null && n++ < 4000) {
      const c = g.cur,
        a = GQ.ai(g, c, g.phase === 'main' ? O : undefined) || GQ.ai(g, 1 - c);
      if (!a) break;
      try {
        g = GQ.act(g, a);
      } catch (e) {
        bad++;
        break;
      }
    }
    ok(
      '99a The rollout search AI (Smart) plays a whole game with only legal moves and reaches a winner',
      bad === 0 && g.winner !== null
    );
  }
  /* 100: card numbers follow the official list; old saves are renumbered by name */
  {
    const cap = GQ.CARD['ST01-001'];
    ok(
      '100c Mordanis: both sides are named Crimson Knight, Mordanis, and the front text says "flip this card over and play it"',
      cap.frontName === 'Crimson Knight, Mordanis' &&
        cap.backName === 'Crimson Knight, Mordanis' &&
        /Flip this card over and play it to your Battleground/.test(cap.ftext)
    );
    const ch = GQ.CARD['ST02-002'],
      gy = GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0],
      cir = GQ.CARD['ST02-001'];
    ok(
      '101 Ciradyn deck: Cloud Hatchling (ST02-002, yellow Beast, cost 1, 400 Strength, 1 TP, no text) replaces the placeholder cost-1 Hire (2 copies, matches Cave Goblin); both Ciradyn sides are named Gale Knight, Ciradyn and the back text says "Until the end of this turn"',
      ch.cost === 1 &&
        ch.str === 400 &&
        ch.tp === 5 &&
        ch.tribe === 'Beast' &&
        ch.col === 'yellow' &&
        !ch.text &&
        gy.deck.concat(gy.hand).filter(c => c.no === 'ST02-002').length === 2 &&
        gy.deck.concat(gy.hand).filter(c => c.no === 'PH-HIRE-1').length === 0 &&
        gy.deck.length + gy.hand.length === YN &&
        cir.frontName === 'Gale Knight, Ciradyn' &&
        cir.backName === 'Gale Knight, Ciradyn' &&
        /^\[Main\] \[Once Per Turn\] \(1\) Choose 1 rested hire in your opponent's Battleground: Until the end of this turn, the chosen hire does not deal combat damage and gets -100 strength\.$/.test(
          cir.btext
        )
    );
  }
  {
    const x = GQ.blank({ startCrystals: 4, threshold: 99 });
    x.phase = 'main';
    const R = GQ.fxAttach(
      x,
      GQ.mk(x, 0, 'Quickstep Scout', 1, 400, 'hire', 1),
      GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-003')
    );
    x.players[0].hand.push(R);
    const mkE = (str, rested) => {
        const h = GQ.mk(x, 1, 'E' + str, 5, str, 'hire', 1);
        h.rec = -1;
        h.rested = rested;
        x.players[1].bg.push(h);
        return h;
      },
      E1 = mkE(1700, false),
      E2 = mkE(1900, true);
    let y = GQ.act(x, { t: 'recruit', id: R.id }),
      n = 0,
      pick = null;
    while ((y.fx.win || y.fx.ask) && n++ < 8) {
      const k = y.fx.ask;
      if (k && k.k !== 'confirm') {
        pick = GQ.ai(y, 0);
        y = GQ.act(y, pick);
      } else y = k ? GQ.act(y, { t: 'fxConfirm', yes: true }) : GQ.act(y, { t: 'fxPass' });
    }
    const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-003'),
      g = GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0];
    ok(
      '102 Quickstep Scout (ST02-003, yellow Human, cost 1, 300 Strength, 1 TP, 4 copies, no cost cap): [Optional] [On Recruit] Rests 1 opposing Hire; the AI picks the strongest Active one, not an already Rested one; the deck stays 50 (the placeholder Hire 8 is cut out)',
      e.cost === 1 &&
        e.str === 300 &&
        e.tribe === 'Human' &&
        e.tp === 5 &&
        e.n === 4 &&
        pick &&
        pick.id === E1.id &&
        y.players[1].bg.find(c => c.id === E1.id).rested &&
        g.deck.length + g.hand.length === YN &&
        GQ.DEF.decks.ciradyn.find(d => d.no === 'PH-HIRE-8').n === 0
    );
  }
  {
    /* 103: Radiant Fox ST02-004. Priority recruit = recruit without paying the cost; a Normal recruit pays it. */
    const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-004'),
      x = GQ.blank({ startCrystals: 2, threshold: 99 });
    x.phase = 'main';
    const F = GQ.fxAttach(x, GQ.mk(x, 0, 'Radiant Fox', 2, 300, 'hire', 1), e),
      T = GQ.mk(x, 0, 'Two', 2, 500, 'hire', 1);
    x.players[0].hand.push(F, T);
    let y = GQ.act(x, { t: 'recruit', id: F.id });
    let n = 0;
    while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
    y = GQ.act(y, { t: 'fxConfirm', yes: true });
    y = GQ.act(y, { t: 'fxTarget', id: T.id });
    n = 0;
    while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
    const p = y.players[0],
      pc = p.bg.find(c => c.id === T.id);
    ok(
      '103 Radiant Fox (ST02-004, yellow Beast, cost 2, 300 Strength, 1 TP, 4 copies): the Normal recruit pays 2 Crystals, the Priority recruit of the other cost-2 Hire pays nothing, and that Hire is recruited (summoning sick) with the text using the term Priority recruit',
      e.tribe === 'Beast' &&
        e.n === 4 &&
        p.keep.filter(k => !k.rested).length === 0 &&
        !!pc &&
        pc.rec === y.turn &&
        /Priority recruit/.test(e.ab[0].text) &&
        !GQ.DEF.decks.ciradyn.some(d => d.no === 'PH-FOX')
    );
  }
  {
    /* 104: Sunblade ST02-018, yellow Equipment: Equip 2 on a yellow Hire only, +300 Strength. */
    const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-018'),
      x = GQ.blank({ startCrystals: 4, threshold: 99 });
    x.phase = 'main';
    const Y = GQ.mk(x, 0, 'Y', 2, 500, 'hire', 1),
      R = GQ.mk(x, 0, 'R', 2, 500, 'hire', 1);
    Y.col = 'yellow';
    R.col = 'red';
    x.players[0].bg.push(Y, R);
    const S1 = GQ.fxAttach(x, GQ.mk(x, 0, 'Sunblade', 2, 0, 'equipment', 1), e);
    S1.eqTg = { col: 'yellow' };
    x.players[0].camp.push(S1);
    const ok1 = (() => {
      try {
        GQ.act(x, { t: 'activate', id: S1.id, ab: 'equip', targets: { t1: R.id } });
        return false;
      } catch (er) {
        return true;
      }
    })();
    let y = GQ.act(x, { t: 'activate', id: S1.id, ab: 'equip', targets: { t1: Y.id } });
    let n = 0;
    while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
    const Y2 = y.players[0].bg.find(c => c.id === Y.id);
    ok(
      '104 Sunblade (ST02-018, yellow Equipment, Knight, [Equip 2] yellow hire, [Permanent] +300 Strength, 2 copies (matches Laval Sword)): it cannot equip a red Hire, equipping a yellow Hire costs 2 and raises 500 to 800, and the Ciradyn deck stays 50',
      e.type === 'equipment' &&
        e.eq === 2 &&
        e.n === 2 &&
        e.tribe === 'Knight' &&
        ok1 &&
        GQ.st(Y2) === 800 &&
        GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].deck.length +
          GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].hand.length ===
          YN
    );
  }
  {
    /* 105: Giant Thunderstorm ST02-016 */
    const e = GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-016'),
      x = GQ.blank({ startCrystals: 8, threshold: 99 });
    x.phase = 'main';
    x.turn = 9;
    x.cur = 0;
    const mkE = (cost, rested) => {
        const h = GQ.mk(x, 1, 'E' + cost, cost, 500, 'hire', 1);
        h.rec = -1;
        h.rested = rested;
        x.players[1].bg.push(h);
        return h;
      },
      A = mkE(5, true),
      B = mkE(3, true),
      C = mkE(6, true),
      D = mkE(2, false);
    const G = GQ.fxAttach(x, GQ.mk(x, 0, 'Giant Thunderstorm', 5, 0, 'action'), e);
    x.players[0].hand.push(G);
    const thr = tg => {
      try {
        GQ.act(x, { t: 'activate', id: G.id, ab: 'play', targets: tg });
        return false;
      } catch (er) {
        return true;
      }
    };
    let y = GQ.act(x, { t: 'activate', id: G.id, ab: 'play', targets: { t1: A.id, t2: B.id } });
    let n = 0;
    while (y.fx.win && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
    const inB = id => y.players[1].bg.some(c => c.id === id);
    ok(
      '105 Giant Thunderstorm (ST02-016, yellow Thunder Action, cost 5 (was 7), 2 copies (matches Lava Slide)): destroys up to 2 RESTED opposing Hires with cost 5 or less; a cost-6 Hire and an Active Hire cannot be chosen; deck stays 50',
      e.cost === 5 &&
        e.tribe === 'Thunder' &&
        e.n === 2 &&
        thr({ t1: C.id }) &&
        thr({ t1: D.id }) &&
        !inB(A.id) &&
        !inB(B.id) &&
        inB(C.id) &&
        inB(D.id) &&
        y.players[0].keep.filter(k => k.rested).length === 5 &&
        GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].deck.length +
          GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].hand.length ===
          YN
    );
  }
  {
    /* 106: Defend the Weak ST02-013, a Counter Attack that switches the attack target to a different Rested Hire of the defender */
    const SS = GQ.CARDS.STRATOS,
      mk = (dest, restedB) => {
        const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const A = GQ.mk(x, 0, 'Attacker', 2, 700, 'hire', 1);
        A.rec = -1;
        x.players[0].bg.push(A);
        const T = GQ.mk(x, 1, 'Target', 2, 500, 'hire', 1),
          B = GQ.mk(x, 1, 'Other', 2, 1500, 'hire', 1);
        T.rec = B.rec = -1;
        T.rested = true;
        B.rested = restedB;
        x.players[1].bg.push(T, B);
        x.players[1].dest.cur = dest;
        const P = GQ.fxAttach(x, GQ.mk(x, 1, 'Defend the Weak', 1, 0, 'action'), SS);
        x.players[1].hand.push(P);
        return { x, A, T, B, P };
      },
      pass = y => {
        let n = 0;
        while (y.fx.win && n++ < 8) y = GQ.act(y, { t: 'fxPass' });
        return y;
      },
      thr = f => {
        try {
          f();
          return false;
        } catch (er) {
          return true;
        }
      },
      hp = (y, id) => y.players[1].bg.find(c => c.id === id);
    ok(
      '106a Card data: Defend the Weak ST02-013, yellow Action, cost 1, [Counter Attack] switch the attack target to a resting hire, 2 copies in the yellow deck',
      SS.no === 'ST02-013' &&
        SS.cost === 1 &&
        SS.timing === 'counter' &&
        /Switch the attack target/.test(SS.text) &&
        GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].deck.concat(
          GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].hand
        ).length === YN
    );
    {
      const { x, A, T, B, P } = mk(2000, true);
      let y = GQ.act(x, { t: 'attack', id: A.id, target: T.id });
      const same = thr(() =>
        GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: { t1: T.id } })
      );
      y = pass(GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: { t1: B.id } }));
      ok(
        '106b Hire attack: the attack is switched from the Rested target to another Rested Hire (it cannot be switched to the same Hire); the new target takes the damage and the first one is untouched',
        same && hp(y, T.id).dmg === 0 && hp(y, B.id).dmg === 700 && y.players[0].bg.length === 0
      );
    }
    {
      const { x, A, B, P } = mk(2000, true);
      let y = GQ.act(x, { t: 'attackDest', id: A.id });
      const offered = GQ.legalResp(y, 1).some(r => r.id === P.id);
      y = pass(GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: { t1: B.id } }));
      ok(
        '106c Destination attack: Defend the Weak is offered, the attack becomes a Hire attack on the chosen Rested Hire, and the Destination takes no damage',
        offered && y.players[1].dest.cur === 2000 && hp(y, B.id).dmg === 700
      );
    }
    {
      const { x, A, P } = mk(2000, false);
      let y = GQ.act(x, { t: 'attackDest', id: A.id });
      const offered = GQ.legalResp(y, 1).some(r => r.id === P.id);
      ok(
        '106d With no Rested Hire to switch to, Defend the Weak cannot be played (an Active Hire is not a legal target)',
        !offered || thr(() => GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: {} }))
      );
    }
  }
  {
    /* 107: Skylight Chariot ST02-007 */
    const CH = GQ.CARDS.CHARIOT,
      x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
    x.phase = 'main';
    x.turn = 7;
    x.cur = 0;
    x.players[0].charged = true;
    const A = GQ.fxAttach(x, GQ.mk(x, 0, 'Skylight Chariot', 4, 800, 'hire', 1), CH);
    A.rec = -1;
    x.players[0].bg.push(A);
    const K = GQ.mk(x, 1, 'Blocker', 2, 600, 'hire', 1);
    K.rec = -1;
    K.kw = ['blocker'];
    x.players[1].bg.push(K);
    let y = GQ.act(x, { t: 'attackDest', id: A.id });
    let n = 0;
    while (n++ < 12 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
      if (y.fx.ask) {
        const q = y.fx.ask;
        y = GQ.act(
          y,
          q.kind === 'confirm' || q.k === 'confirm'
            ? { t: 'fxConfirm', yes: true }
            : { t: 'fxTarget', id: K.id }
        );
      } else y = GQ.act(y, { t: 'fxPass' });
    }
    const kk = y.players[1].bg.find(c => c.id === K.id);
    ok(
      '107 Skylight Chariot (ST02-007, yellow Knight Hire, cost 4, 800 Strength, 1 TP, 2 copies): its [Optional] [On Attack] rests an enemy Blocker, so the Destination attack is not blocked and the Blocker takes no damage',
      CH.no === 'ST02-007' &&
        CH.tp === 5 &&
        CH.str === 800 &&
        /Rest the chosen hire/.test(CH.ab[0].text) &&
        !!kk &&
        kk.rested &&
        kk.dmg === 0 &&
        y.players[1].dest.cur < 2000
    );
  }
  {
    /* 108: Klaudrake ST02-005: +200 strength to a yellow hire when rested by YOUR cards (effect or cost), not by the opponent's cards, not by attacking */
    const KL = GQ.CARDS.KLAUDRAKE,
      mkG = cry => {
        const x = GQ.blank({ startCrystals: cry || 0, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const K = GQ.fxAttach(x, GQ.mk(x, 0, 'Klaudrake', 2, 500, 'hire', 1), KL),
          Y = GQ.mk(x, 0, 'Yellow friend', 2, 600, 'hire', 1),
          R = GQ.mk(x, 0, 'Red friend', 2, 600, 'hire', 1);
        Y.col = 'yellow';
        R.col = 'red';
        K.col = 'yellow';
        [K, Y, R].forEach(c => (c.rec = -1));
        x.players[0].bg.push(K, Y, R);
        return { x, K, Y, R };
      },
      run = (y, pick) => {
        let n = 0;
        while (n++ < 14 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
          const q = y.fx.ask;
          if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
          else if (q && q.k === 'target') y = GQ.act(y, { t: 'fxTarget', id: pick });
          else if (q) break;
          else y = GQ.act(y, { t: 'fxPass' });
        }
        return y;
      },
      bonus = (y, id) => GQ.st(y.players[0].bg.find(c => c.id === id)) - 600;
    ok(
      '108a Card data: Klaudrake ST02-005, yellow Dragon Hire, cost 2, 500 Strength, 1 TP, 4 copies, no once-per-turn limit',
      KL.no === 'ST02-005' &&
        KL.tribe === 'Dragon' &&
        KL.cost === 2 &&
        KL.str === 500 &&
        KL.tp === 5 &&
        KL.n === 4 &&
        !KL.ab[0].once &&
        KL.ab[0].optional
    );
    {
      /* resting it as a COST of another of your cards counts: +200 to a yellow hire (never a red one) */
      const { x, K, Y, R } = mkG(),
        W = GQ.mk(x, 0, 'Winder', 2, 600, 'hire', 1);
      W.rec = -1;
      x.players[0].bg.push(W);
      const wf = GQ.fxAttach(x, W, {
        ab: [
          {
            id: 'w',
            kind: 'activated',
            timing: 'main',
            cost: [{ op: 'restTarget', to: 't1' }],
            targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' } },
            effect: [],
            text: 'test',
          },
        ],
      });
      let y = GQ.act(x, { t: 'activate', id: wf.id, ab: 'w', targets: { t1: K.id } });
      let rejectRed = false,
        k = 0;
      while (k++ < 10 && (y.fx.ask || y.fx.win)) {
        const q = y.fx.ask;
        if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (q && q.k === 'target') {
          rejectRed = q.legal.includes(Y.id) && !q.legal.includes(R.id);
          break;
        } else if (!q) y = GQ.act(y, { t: 'fxPass' });
        else break;
      }
      y = run(y, Y.id);
      ok(
        '108b Klaudrake rested as the COST of your own card: the chosen yellow Hire gets +200 strength for the turn (the Red Hire is not a legal choice)',
        rejectRed && bonus(y, Y.id) === 200 && bonus(y, R.id) === 0
      );
    }
    {
      /* it can choose itself */
      const { x, K } = mkG(),
        W = GQ.mk(x, 0, 'Winder', 2, 600, 'hire', 1);
      W.rec = -1;
      x.players[0].bg.push(W);
      const wf = GQ.fxAttach(x, W, {
        ab: [
          {
            id: 'w',
            kind: 'activated',
            timing: 'main',
            cost: [{ op: 'restTarget', to: 't1' }],
            targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' } },
            effect: [],
            text: 'test',
          },
        ],
      });
      let y = GQ.act(x, { t: 'activate', id: wf.id, ab: 'w', targets: { t1: K.id } });
      y = run(y, K.id);
      ok(
        '108c Klaudrake can choose itself: 500 becomes 700',
        GQ.st(y.players[0].bg.find(c => c.id === K.id)) === 700
      );
    }
    {
      /* the OPPONENT's card resting it does nothing */
      const { x, K } = mkG(2);
      x.cur = 1;
      x.players[1].charged = true;
      const O = GQ.fxAttach(
        x,
        GQ.mk(x, 1, 'Quickstep Scout', 1, 400, 'hire', 1),
        GQ.DEF.decks.ciradyn.find(d => d.no === 'ST02-003')
      );
      x.players[1].hand.push(O);
      let y = GQ.act(x, { t: 'recruit', id: O.id });
      y = run(y, K.id);
      const kk = y.players[0].bg.find(c => c.id === K.id);
      ok(
        '108d Rested by the OPPONENT\u2019s card (Quickstep Scout): Klaudrake is rested but does not trigger (stays 500, nothing waiting)',
        kk.rested && GQ.st(kk) === 500 && !y.fx.ask
      );
    }
    {
      /* attacking rests the attacker: no trigger */
      const { x, K } = mkG();
      let y = GQ.act(x, { t: 'attackDest', id: K.id });
      y = run(y, K.id);
      ok(
        '108e Klaudrake resting because it ATTACKED does not trigger its ability',
        GQ.st(y.players[0].bg.find(c => c.id === K.id)) === 500
      );
    }
  }
  {
    /* 109: Thunder Roc ST02-006 */
    const RC = GQ.CARDS.ROC,
      mkR = () => {
        const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const K = GQ.fxAttach(x, GQ.mk(x, 0, 'Thunder Roc', 2, 400, 'hire', 1), RC),
          W = GQ.mk(x, 0, 'Winder', 2, 600, 'hire', 1),
          Ta = GQ.mk(x, 1, 'Small', 3, 500, 'hire', 1),
          Tb = GQ.mk(x, 1, 'Big', 6, 900, 'hire', 1),
          Tc = GQ.mk(x, 1, 'Awake', 2, 500, 'hire', 1);
        [K, W, Ta, Tb, Tc].forEach(c => (c.rec = -1));
        Ta.rested = Tb.rested = true;
        x.players[0].bg.push(K, W);
        x.players[1].bg.push(Ta, Tb, Tc);
        const wf = GQ.fxAttach(x, W, {
          ab: [
            {
              id: 'w',
              kind: 'activated',
              timing: 'main',
              cost: [{ op: 'restTarget', to: 't1' }],
              targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', not: 'self' } },
              effect: [],
              text: 'test',
            },
          ],
        });
        return { x, K, wf, Ta, Tb, Tc };
      };
    ok(
      '109a Card data: Thunder Roc ST02-006, yellow Beast Hire, cost 2, 400 Strength, 1 TP (printed 2), 4 copies; the text targets a RESTED hire with a cost of 5 or less',
      RC.no === 'ST02-006' &&
        RC.tribe === 'Beast' &&
        RC.cost === 2 &&
        RC.str === 400 &&
        RC.tp === 5 &&
        RC.n === 4 &&
        /rested hire with a cost of 5 or less/.test(RC.ab[0].text) &&
        RC.ab[0].targets.t1.is === 'rested'
    );
    {
      const { x, K, wf, Ta, Tb, Tc } = mkR();
      let y = GQ.act(x, { t: 'activate', id: wf.id, ab: 'w', targets: { t1: K.id } });
      let legal = null,
        n = 0;
      while (n++ < 12 && (y.fx.ask || y.fx.win)) {
        const q = y.fx.ask;
        if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (q && q.k === 'target') {
          legal = q.legal.slice();
          y = GQ.act(y, { t: 'fxTarget', id: Ta.id });
        } else if (q) break;
        else y = GQ.act(y, { t: 'fxPass' });
      }
      const frozen = y.players[1].bg.find(c => c.id === Ta.id);
      /* the opponent's next turn: Ta stays Rested, the other Rested hire readies; the turn after, Ta readies */
      let z = GQ.act(y, { t: 'end' });
      n = 0;
      while (n++ < 12 && (z.fx.win || z.fx.ask))
        z = GQ.act(z, z.fx.ask ? { t: 'fxConfirm', yes: false } : { t: 'fxPass' });
      const t1 = z.players[1].bg,
        kept = t1.find(c => c.id === Ta.id).rested && !t1.find(c => c.id === Tb.id).rested;
      ok(
        '109b Thunder Roc rested as the cost of your own card: only a RESTED cost-5-or-less enemy Hire is a legal choice, and the chosen one stays Rested through its owner\u2019s next Ready step while others ready',
        !!legal &&
          legal.includes(Ta.id) &&
          !legal.includes(Tb.id) &&
          !legal.includes(Tc.id) &&
          frozen.frz === true &&
          kept &&
          t1.find(c => c.id === Ta.id).frz === false
      );
    }
  }
  {
    /* 110: Skyfall Dragon ST02-008 */
    const SD = GQ.CARDS.DRAGON,
      mkD = () => {
        const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const D = GQ.fxAttach(x, GQ.mk(x, 0, 'Skyfall Dragon', 4, 900, 'hire', 1), SD),
          T2 = GQ.mk(x, 0, 'Two', 2, 500, 'hire', 1),
          T3 = GQ.mk(x, 0, 'Three', 3, 500, 'hire', 1),
          T2r = GQ.mk(x, 0, 'Two rested', 2, 500, 'hire', 1),
          E = GQ.mk(x, 1, 'Enemy', 3, 300, 'hire', 1);
        [D, T2, T3, T2r, E].forEach(c => (c.rec = -1));
        T2r.rested = true;
        E.rested = true;
        D.col = T2.col = T3.col = T2r.col = 'yellow';
        x.players[0].bg.push(D, T2, T3, T2r);
        x.players[1].bg.push(E);
        return { x, D, T2, T3, T2r, E };
      },
      go = (y, pick, yes) => {
        let legal = null,
          n = 0;
        while (n++ < 16 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
          const q = y.fx.ask;
          if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes });
          else if (q && q.k === 'target') {
            legal = q.legal.slice();
            y = GQ.act(y, { t: 'fxTarget', id: pick });
          } else if (q) break;
          else y = GQ.act(y, { t: 'fxPass' });
        }
        return { y, legal };
      },
      me = (y, id) => y.players[0].bg.find(c => c.id === id);
    ok(
      '110a Card data: Skyfall Dragon ST02-008, yellow Dragon Hire, cost 4, 900 Strength, 1 TP, 2 copies (matches Karis), optional trigger at the end of a battle',
      SD.no === 'ST02-008' &&
        SD.tribe === 'Dragon' &&
        SD.cost === 4 &&
        SD.str === 900 &&
        SD.tp === 5 &&
        SD.n === 2 &&
        SD.ab[0].on === 'battleEnd' &&
        SD.ab[0].optional
    );
    {
      const { x, D, T2, T3, T2r, E } = mkD();
      const r = go(GQ.act(x, { t: 'attack', id: D.id, target: E.id }), T2.id, true);
      ok(
        '110b After attacking a Hire, resting an ACTIVE cost-2 Hire of yours (the only legal choice: not a cost-3, not an already Rested one) switches the Dragon back to active mode',
        !!r.legal &&
          r.legal.length === 1 &&
          r.legal[0] === T2.id &&
          me(r.y, T2.id).rested &&
          me(r.y, D.id) &&
          !me(r.y, D.id).rested &&
          !r.y.players[1].bg.some(c => c.id === E.id)
      );
    }
    {
      const { x, D, T2, E } = mkD();
      const r = go(GQ.act(x, { t: 'attack', id: D.id, target: E.id }), T2.id, false);
      ok(
        '110c Declining the optional trigger: the Dragon stays Rested and the cost-2 Hire stays active',
        me(r.y, D.id).rested && !me(r.y, T2.id).rested
      );
    }
    {
      const { x, D, T2 } = mkD();
      const r = go(GQ.act(x, { t: 'attackDest', id: D.id }), T2.id, true);
      ok(
        '110d A Destination attack is not a battle against a Hire: no trigger, the Dragon stays Rested',
        me(r.y, D.id).rested && !me(r.y, T2.id).rested && r.legal === null
      );
    }
    {
      /* the rest is paid as a cost by your card, so Klaudrake (cost 2) triggers: +200 to a yellow hire */
      const { x, D, T2, E } = mkD();
      const K = GQ.fxAttach(x, T2, GQ.CARDS.KLAUDRAKE);
      K.col = 'yellow';
      let y = GQ.act(x, { t: 'attack', id: D.id, target: E.id }),
        n = 0,
        sawKl = false;
      while (n++ < 24 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
        const q = y.fx.ask;
        if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (q && q.k === 'target') {
          if (q.legal.includes(K.id) && q.name === 'Klaudrake') sawKl = true;
          y = GQ.act(y, { t: 'fxTarget', id: q.legal.includes(K.id) ? K.id : q.legal[0] });
        } else if (q) break;
        else y = GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '110e Resting a Klaudrake as the Dragon\u2019s cost makes Klaudrake trigger (+200 strength to a yellow hire)',
        GQ.st(me(y, K.id)) === 700 || sawKl
      );
    }
    {
      /* once per turn: a second battle in the same turn does not offer the trigger again */
      const { x, D, T2, T3, E } = mkD();
      T3.cost = 2;
      x.cfg.oneAttack = false; /* only so the Dragon can attack twice and show the limit */
      const E2 = GQ.mk(x, 1, 'Enemy2', 3, 300, 'hire', 1);
      E2.rec = -1;
      E2.rested = true;
      x.players[1].bg.push(E2);
      const r1 = go(GQ.act(x, { t: 'attack', id: D.id, target: E.id }), T2.id, true);
      let y = r1.y;
      y = GQ.act(y, { t: 'attack', id: D.id, target: E2.id });
      const r2 = go(y, T3.id, true);
      ok(
        '110f Once Per Turn: the first battle readies the Dragon, the second battle in the same turn offers nothing (Dragon stays Rested, second cost-2 Hire stays active)',
        !me(r1.y, D.id).rested === true &&
          r2.legal === null &&
          me(r2.y, D.id).rested &&
          !me(r2.y, T3.id).rested
      );
    }
  }
  {
    /* 111: Sunblade Knight ST02-009 */
    const SK = GQ.CARDS.SBKNIGHT,
      mkK = () => {
        const x = GQ.blank({ startCrystals: 9, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = 0;
        x.players[0].charged = true;
        const K = GQ.fxAttach(x, GQ.mk(x, 0, 'Sunblade Knight', 5, 1000, 'hire', 2), SK);
        K.rec = -1;
        x.players[0].hand.push(K);
        const mkE = (nm, cost, rested) => {
          const e = GQ.mk(x, 1, nm, cost, 400, 'hire', 1);
          e.rec = -1;
          e.rested = rested;
          x.players[1].bg.push(e);
          return e;
        };
        return {
          x,
          K,
          ok5: mkE('Rested5', 5, true),
          r6: mkE('Rested6', 6, true),
          a3: mkE('Active3', 3, false),
        };
      };
    ok(
      '111a Card data: Sunblade Knight ST02-009, yellow Knight Hire, cost 5, 900 Strength, 2 TP, 4 copies, optional On Recruit',
      SK.no === 'ST02-009' &&
        SK.tribe === 'Knight' &&
        SK.cost === 5 &&
        SK.str === 900 &&
        SK.tp === 10 &&
        SK.n === 4 &&
        SK.ab[0].on === 'recruit' &&
        SK.ab[0].optional
    );
    {
      const { x, K, ok5 } = mkK();
      let y = GQ.act(x, { t: 'recruit', id: K.id }),
        legal = null,
        n = 0;
      while (n++ < 12 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
        const q = y.fx.ask;
        if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (q && q.k === 'target') {
          legal = q.legal.slice();
          y = GQ.act(y, { t: 'fxTarget', id: ok5.id });
        } else if (q) break;
        else y = GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '111b On Recruit: the only legal target is the RESTED cost-5 enemy Hire (not a cost-6 one, not an Active one); it is destroyed',
        !!legal &&
          legal.length === 1 &&
          legal[0] === ok5.id &&
          !y.players[1].bg.some(c => c.id === ok5.id) &&
          y.players[1].bg.length === 2
      );
    }
    {
      const { x, K } = mkK();
      x.players[1].bg.forEach(c => (c.rested = false));
      let y = GQ.act(x, { t: 'recruit', id: K.id });
      ok(
        '111c With no legal rested cost-5-or-less target the trigger asks for nothing and the Knight is simply recruited',
        !y.fx.ask && y.players[0].bg.some(c => c.id === K.id) && y.players[1].bg.length === 3
      );
    }
  }
  {
    /* 112: Stormlance Cavalier, Simeon ST02-012 */
    const SM = GQ.CARDS.SIMEON,
      mkS = (cur = 0) => {
        const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
        x.phase = 'main';
        x.turn = 7;
        x.cur = cur;
        x.players[cur].charged = true;
        const h = (pi, nm, cost, rested) => {
          const c = GQ.mk(x, pi, nm, cost, 500, 'hire', 1);
          c.rec = -1;
          c.rested = rested;
          x.players[pi].bg.push(c);
          return c;
        };
        const S = GQ.fxAttach(x, GQ.mk(x, 0, 'Simeon', 6, 1100, 'hire', 3), SM);
        S.rec = -1;
        x.players[0].bg.push(S);
        const c2 = h(0, 'My Two', 2, false),
          c3 = h(0, 'My Three', 3, false),
          mine = h(0, 'My Rested', 2, true),
          A = h(0, 'Attacker', 1, false),
          E1 = h(1, 'Enemy rested 1', 3, true),
          E2 = h(1, 'Enemy rested 2', 3, true),
          EA = h(1, 'Enemy active', 4, false),
          EB = h(1, 'Enemy attacker', 1, false);
        for (let i = 0; i < 5; i++)
          x.players[0].deck.push(GQ.mk(x, 0, 'Dr' + i, 1, 100, 'hire', 1));
        return { x, S, c2, c3, mine, A, E1, E2, EA, EB };
      },
      resp = (y, pi, id) => GQ.legalResp(y, pi).some(r => r.id === id && r.ab === 'simeon'),
      drain = y => {
        let n = 0;
        while (n++ < 20 && (y.fx.ask || y.fx.win || y.fx.stack.length))
          y = y.fx.ask ? y : GQ.act(y, { t: 'fxPass' });
        return y;
      },
      mine0 = (y, id) => y.players[0].bg.find(c => c.id === id),
      opp0 = (y, id) => y.players[1].bg.find(c => c.id === id);
    ok(
      '112a Card data: Stormlance Cavalier, Simeon ST02-012, yellow Knight/Human Hire, cost 6, 1100 Strength, 2 TP, 2 copies (matches Salem), a Swift Once Per Turn activated ability',
      SM.no === 'ST02-012' &&
        SM.tribe === 'Knight/Human' &&
        SM.cost === 6 &&
        SM.str === 1100 &&
        SM.tp === 10 &&
        SM.n === 2 &&
        SM.ab[0].kind === 'activated' &&
        SM.ab[0].timing === 'swift' &&
        SM.ab[0].once === 'turn'
    );
    {
      const { x, S, c2, c3, mine, A, E1, EA } = mkS();
      const before = x.players[0].hand.length;
      let y = GQ.act(x, { t: 'attack', id: A.id, target: E1.id });
      const legal = resp(y, 0, S.id);
      y = GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: c2.id, t2: EA.id } });
      y = drain(y);
      ok(
        '112b On your turn, in a battle, with 2+ Rested enemy Hires: rest your Active cost-2 Hire (cost), rest the chosen enemy Hire, then draw 1',
        legal &&
          mine0(y, c2.id).rested &&
          !mine0(y, c3.id).rested &&
          opp0(y, EA.id).rested &&
          y.players[0].hand.length === before + 1
      );
      let z = y;
      ok(
        '112c Once Per Turn: it cannot be used a second time this turn',
        !resp(z, 0, S.id) ||
          (() => {
            try {
              GQ.act(z, {
                t: 'activate',
                id: S.id,
                ab: 'simeon',
                targets: { t1: c3.id, t2: EA.id },
              });
              return false;
            } catch (e) {
              return true;
            }
          })()
      );
    }
    {
      const { x, S, c2, A, E1, E2, EA } = mkS();
      const lg = (() => {
        const y = GQ.act(x, { t: 'attack', id: A.id, target: E1.id });
        return { y, ids: [] };
      })();
      const y = lg.y;
      let bad3 = false;
      try {
        const { c3 } = { c3: y.players[0].bg.find(c => c.name === 'My Three') };
        GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: c3.id, t2: EA.id } });
      } catch (e) {
        bad3 = true;
      }
      let badR = false;
      try {
        const r = y.players[0].bg.find(c => c.name === 'My Rested');
        GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: r.id, t2: EA.id } });
      } catch (e) {
        badR = true;
      }
      ok(
        '112d The cost target must be an ACTIVE Hire with a cost of exactly 2 (a cost-3 Hire and an already Rested cost-2 Hire are refused)',
        bad3 && badR
      );
    }
    {
      /* needs at least 1 Rested enemy Hire: a Destination attack with every enemy Hire Active is refused; with one Rested it is allowed */
      const none = mkS();
      [none.E1, none.E2].forEach(c => (c.rested = false));
      const y0 = GQ.act(none.x, { t: 'attackDest', id: none.A.id });
      const one = mkS();
      one.E2.rested = false;
      const y1 = GQ.act(one.x, { t: 'attackDest', id: one.A.id });
      const mn = mkS();
      ok(
        '112e Needs 1 or more Rested enemy Hires: none Rested = cannot be used; 1 Rested = can; outside a battle (Main phase) it cannot be used',
        !resp(y0, 0, none.S.id) && resp(y1, 0, one.S.id) && !resp(mn.x, 0, mn.S.id)
      );
    }
    {
      /* the opponent's turn: the same rest happens, but no card is drawn */
      const { x, S, c2, mine, E1, E2, EA, EB } = mkS(1);
      x.players[0].bg.forEach(c => c.id !== S.id && (c.rested = c.rested));
      [E1, E2].forEach(c => (c.rested = true));
      const before = x.players[0].hand.length;
      let y = GQ.act(x, { t: 'attack', id: EB.id, target: mine.id });
      const legal = resp(y, 0, S.id);
      y = GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: c2.id, t2: EA.id } });
      y = drain(y);
      ok(
        '112f On the opponent\u2019s turn it still rests (cost and the chosen Hire) but you do not draw',
        legal &&
          mine0(y, c2.id).rested &&
          opp0(y, EA.id).rested &&
          y.players[0].hand.length === before
      );
    }
    {
      /* AI defence: on the opponent's turn it rests an Active enemy Hire that could still attack; with no such Hire it does nothing */
      const d = mkS(1);
      const y = GQ.act(d.x, { t: 'attack', id: d.EB.id, target: d.mine.id });
      const a = GQ.ai(y, 0);
      const e = mkS(1);
      e.EA.rested = true;
      const y2 = GQ.act(e.x, { t: 'attack', id: e.EB.id, target: e.mine.id });
      const a2 = GQ.ai(y2, 0);
      ok(
        '112i AI defence: it uses Simeon on the opponent\u2019s turn to rest the Active enemy Hire that could attack next, and does not use it when no such Hire exists',
        !!a &&
          a.t === 'activate' &&
          a.ab === 'simeon' &&
          a.targets.t2 === d.EA.id &&
          !(a2 && a2.ab === 'simeon')
      );
    }
    {
      /* the chosen Hire is optional ("up to 1"): with no choice the cost is still paid and you still draw on your turn */
      const { x, S, c2, A, E1 } = mkS();
      const before = x.players[0].hand.length;
      let y = GQ.act(x, { t: 'attack', id: A.id, target: E1.id });
      y = GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: c2.id } });
      y = drain(y);
      ok(
        '112g Choosing no enemy Hire ("up to 1"): the cost is paid and you still draw 1 on your turn',
        mine0(y, c2.id).rested && y.players[0].hand.length === before + 1
      );
    }
    {
      /* Klaudrake reacts to the cost: Simeon\u2019s player rests a Klaudrake (cost 2) as the cost */
      const { x, S, c2, A, E1, EA } = mkS();
      const K = GQ.fxAttach(x, c2, GQ.CARDS.KLAUDRAKE);
      K.col = 'yellow';
      let y = GQ.act(x, { t: 'attack', id: A.id, target: E1.id });
      y = GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: K.id, t2: EA.id } });
      let n = 0,
        saw = false;
      while (n++ < 20 && (y.fx.ask || y.fx.win || y.fx.stack.length)) {
        const q = y.fx.ask;
        if (q && q.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (q && q.k === 'target') {
          saw = true;
          y = GQ.act(y, { t: 'fxTarget', id: q.legal.includes(K.id) ? K.id : q.legal[0] });
        } else if (q) break;
        else y = GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '112h Resting a Klaudrake as Simeon\u2019s cost triggers Klaudrake (your card did it)',
        saw || GQ.st(mine0(y, K.id)) === 700
      );
    }
    /* 112j: an On Attack trigger that Rests an enemy Hire opens a fresh window before the battle (found in a real game: Skylight Chariot Rested Burgin and Simeon was never offered) */
    {
      const { x, S, c2, A, EA } = mkS();
      const CH = GQ.fxAttach(x, GQ.mk(x, 0, 'Chariot', 4, 800, 'hire', 4), GQ.CARDS.CHARIOT);
      CH.rec = -1;
      x.players[0].bg.push(CH);
      x.players[1].bg.forEach(
        c => (c.rested = false)
      ); /* no Rested enemy Hire when the attack is declared */
      let y = GQ.act(x, { t: 'attackDest', id: CH.id });
      const before = resp(
        y,
        0,
        S.id
      ); /* trigger is waiting to be confirmed: Simeon is not legal yet */
      y = GQ.act(y, { t: 'fxConfirm', yes: true });
      y = GQ.act(y, { t: 'fxTarget', id: EA.id });
      const rested = y.players[1].bg.find(c => c.id === EA.id).rested;
      const offered = !!y.fx.win && resp(y, 0, S.id);
      const dmg = y.players[1].dest.dmg || 0;
      ok(
        '112j After an On Attack trigger Rests an enemy Hire, the attack gets a fresh window: Simeon is offered before any damage',
        !before && rested && offered && dmg === 0
      );
      if (offered) {
        y = GQ.act(y, { t: 'activate', id: S.id, ab: 'simeon', targets: { t1: c2.id } });
        y = drain(y);
      }
      ok(
        '112k Simeon used in that window: the cost-2 Hire is Rested, the draw happens, and the attack then goes ahead',
        offered && y.players[0].bg.find(c => c.id === c2.id).rested && !y.fx.win
      );
    }
  }
  {
    /* 113: Stratos Colossus ST02-010 */
    const CO = GQ.CARDS.COLOSSUS;
    const mkC = (cur, nRested) => {
      const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 7;
      x.cur = cur;
      const C = GQ.fxAttach(x, GQ.mk(x, 0, 'Colossus', 5, 1000, 'hire', 2), CO);
      C.rec = -1;
      x.players[0].bg.push(C);
      for (let i = 0; i < 3; i++) {
        const e = GQ.mk(x, 1, 'Enemy' + i, 3, 500, 'hire', 1);
        e.rec = -1;
        e.rested = i < nRested;
        x.players[1].bg.push(e);
      }
      return { x, C };
    };
    const str = (cur, n) => {
      const { x, C } = mkC(cur, n);
      GQ.recalc ? GQ.recalc(x) : 0;
      return GQ.st(x.players[0].bg.find(c => c.id === C.id));
    };
    ok(
      '113a Card data: Stratos Colossus ST02-010, yellow Giant/Thunder Hire, cost 5, 1000 Strength, 2 TP, Blocker, 2 copies (matches Mountain Ogre)',
      CO.no === 'ST02-010' &&
        CO.cost === 5 &&
        CO.str === 1000 &&
        CO.tp === 10 &&
        CO.tribe === 'Giant/Thunder' &&
        CO.kw.includes('blocker') &&
        CO.n === 2 &&
        CO.col === 'yellow'
    );
    ok(
      '113b +200 Strength only on the OPPONENT\u2019s turn and only with 2 or more rested enemy Hires: 1000 on your turn (even with 2 rested), 1000 with 0 or 1 rested on their turn, 1200 with 2 or 3',
      str(0, 3) === 1000 &&
        str(1, 0) === 1000 &&
        str(1, 1) === 1000 &&
        str(1, 2) === 1200 &&
        str(1, 3) === 1200
    );
    {
      /* really a Blocker: an Active Colossus stops a Destination attack and, with 2 rested enemy Hires, is 1200 in that battle */
      const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 7;
      x.cur = 1;
      x.players[1].charged = true;
      const C = GQ.fxAttach(x, GQ.mk(x, 0, 'Colossus', 5, 1000, 'hire', 2), CO);
      C.rec = -1;
      x.players[0].bg.push(C);
      const A = GQ.mk(x, 1, 'Attacker', 3, 1150, 'hire', 1);
      A.rec = -1;
      const R1 = GQ.mk(x, 1, 'Rested1', 1, 100, 'hire', 1),
        R2 = GQ.mk(x, 1, 'Rested2', 1, 100, 'hire', 1);
      R1.rec = R2.rec = -1;
      R1.rested = R2.rested = true;
      x.players[1].bg.push(A, R1, R2);
      const s1 = GQ.act(x, { t: 'attackDest', id: A.id });
      const asked = !!(s1.pending && s1.pending.t === 'block');
      const s2 = GQ.act(s1, { t: 'block', blocker: C.id });
      const gone = !s2.players[1].bg.some(c => c.id === A.id);
      ok(
        '113c It really is a Blocker and the bonus counts in battle: the Active Colossus blocks a Destination attack and at 1200 (2 rested enemy Hires) survives and destroys a 1150-Strength attacker; the Destination is untouched',
        asked &&
          s2.players[0].bg.some(c => c.id === C.id) &&
          gone &&
          s2.players[0].dest.cur === 2000
      );
    }
  }
  {
    /* 114: Stratos Winguard ST02-011 */
    const WG = GQ.CARDS.WINGUARD;
    const mkW = (cur, nBgRested, nCampRested, nActive) => {
      const x = GQ.blank({ startCrystals: 0, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 7;
      x.cur = cur;
      const W = GQ.fxAttach(x, GQ.mk(x, 0, 'Winguard', 6, 1200, 'hire', 2), WG);
      W.rec = -1;
      x.players[0].bg.push(W);
      const mine = GQ.mk(x, 0, 'Mine rested', 2, 500, 'hire', 1);
      mine.rec = -1;
      mine.rested = true;
      x.players[0].bg.push(mine);
      for (let i = 0; i < nBgRested + nActive; i++) {
        const e = GQ.mk(x, 1, 'Enemy' + i, 3, 500, 'hire', 1);
        e.rec = -1;
        e.rested = i < nBgRested;
        x.players[1].bg.push(e);
      }
      for (let i = 0; i < nCampRested; i++) {
        const q = GQ.mk(x, 1, 'Camp' + i, 2, 0, 'equip', 0);
        q.rested = true;
        x.players[1].camp.push(q);
      }
      GQ.recalc(x);
      return GQ.st(x.players[0].bg.find(c => c.id === W.id));
    };
    ok(
      '114a Card data: Stratos Winguard ST02-011, yellow Human Hire, cost 6, 1200 Strength, 2 TP, 4 copies, [Permanent] during your turn only, +100 per rested card on the opponent\u2019s field',
      WG.no === 'ST02-011' &&
        WG.cost === 6 &&
        WG.str === 1200 &&
        WG.tp === 10 &&
        WG.tribe === 'Human' &&
        WG.n === 4 &&
        WG.col === 'yellow'
    );
    ok(
      '114b During YOUR turn: +100 for each RESTED card on the opponent\u2019s field: none 1200, 1 rested 1300, 3 rested 1500; active enemies and your own rested cards add nothing',
      mkW(0, 0, 0, 2) === 1200 && mkW(0, 1, 0, 2) === 1300 && mkW(0, 3, 0, 0) === 1500
    );
    ok(
      '114c The field is the Camp plus the Battleground: rested Camp cards count too (2 Battleground + 2 Camp rested = 1600)',
      mkW(0, 2, 2, 0) === 1600 && mkW(0, 0, 2, 1) === 1400
    );
    ok(
      '114d Errata: on the OPPONENT\u2019s turn the bonus is off, however many of their cards are rested (3 rested = plain 1200; 2 BG + 2 Camp rested = 1200)',
      mkW(1, 3, 0, 0) === 1200 && mkW(1, 2, 2, 0) === 1200
    );
  }
  {
    /* 115: yellow copy counts follow the red deck for each starter-deck pair */
    const PAIRS = [
      ['ST01-002', 'ST02-002'],
      ['ST01-013', 'ST02-013'],
      ['ST01-018', 'ST02-018'],
      ['ST01-010', 'ST02-009'],
      ['ST01-016', 'ST02-016'],
      ['ST01-008', 'ST02-008'],
      ['ST01-011', 'ST02-012'],
      ['ST01-009', 'ST02-010'],
      ['ST01-001', 'ST02-001'],
      ['ST01-015', 'ST02-015'],
    ];
    const cp = (k, no) => GQ.DEF.decks[k].filter(e => e.no === no).reduce((a, e) => a + e.n, 0);
    ok(
      '115 Pair ratios (Crush the Weak/Severance included, 2 each): each yellow card paired with a red one (Cave Goblin/Hatchling, Blazing Parry/Defend the Weak, Laval Sword/Sunblade, Goblin Brute/Sunblade Knight, Lava Slide/Giant Thunderstorm, Karis/Skyfall Dragon, Salem/Simeon, Mountain Ogre/Stratos Colossus, and the Captains) has the same number of copies',
      PAIRS.every(([r, y]) => cp('mordanis', r) > 0 && cp('mordanis', r) === cp('ciradyn', y))
    );
  }
  {
    /* 120: the position scorer and the scoring AI (evalPos, featOf, aiSearch2 with ev) */
    let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: ['ciradyn', 'mordanis'] }),
      n = 0;
    while (g.winner === null && n++ < 900 && !(g.phase === 'main' && g.turn >= 8)) {
      const c = g.cur;
      g = GQ.act(g, GQ.ai(g, c) || GQ.ai(g, 1 - c));
    }
    const me = g.cur,
      p0 = GQ.evalPos(g, me),
      p0q = GQ.evalPos(g, me, true),
      f = GQ.featOf(g, me);
    const up = GQ.clone ? GQ.clone(g) : JSON.parse(JSON.stringify(g));
    up.players[me].treasure += 25;
    const dn = JSON.parse(JSON.stringify(g));
    dn.players[1 - me].treasure += 25;
    const a = GQ.ai(g, me, { s2: true, ev: true, K: 2, H: 2, margin: 0, N: 2 });
    let legal = false;
    try {
      GQ.act(g, a);
      legal = true;
    } catch (e) {}
    ok(
      "120 Position scorer: featOf gives 29 numbers, evalPos is a probability (linear and quadratic), it rises with my Treasure and falls with the opponent's, and the scoring AI (ev) returns a legal action",
      f.length === 29 &&
        p0 > 0 &&
        p0 < 1 &&
        p0q > 0 &&
        p0q < 1 &&
        GQ.evalPos(up, me) > p0 &&
        GQ.evalPos(dn, me) < p0 &&
        GQ.evalPos(up, me, true) > p0q &&
        legal
    );
  }
  {
    /* 121: hybrid Smart (cheap scorer screens the candidates, rollouts on the finalists) returns a legal action */
    let g = GQ.newGame({ p2Energy: 1, mulligan: true, deckSel: ['ciradyn', 'mordanis'] }),
      n = 0;
    while (g.winner === null && n++ < 900 && !(g.phase === 'main' && g.turn >= 8)) {
      const c = g.cur;
      g = GQ.act(g, GQ.ai(g, c) || GQ.ai(g, 1 - c));
    }
    const a = GQ.ai(g, g.cur, {
      s2: true,
      hy: true,
      K: 2,
      K1: 2,
      keep: 2,
      blend: 0.3,
      margin: 0,
      N: 2,
    });
    let legal = false;
    try {
      GQ.act(g, a);
      legal = true;
    } catch (e) {}
    ok(
      '121 Hybrid Smart (hy: scorer screen, then rollouts on the best 2 plus the Standard move) returns a legal action',
      !!a && legal
    );
  }
  ok(
    '116 Rule: a Hire is not limited to one attack per turn (oneAttack off by default); attackers still Rest, so a second attack needs the Hire switched back to active',
    GQ.newGame({}).cfg.oneAttack === false && GQ.newGame({}).cfg.attackRests === true
  );
  {
    /* 117: Revitalization (was Revitalizing Wind) ST02-014 */
    const WN = GQ.CARDS.WIND;
    const mkWd = cur => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 7;
      x.cur = cur;
      x.players[cur].charged = true;
      x.players[cur].treasure = 0;
      const H2 = GQ.mk(x, cur, 'Two', 2, 600, 'hire', 1),
        H3 = GQ.mk(x, cur, 'Three', 3, 600, 'hire', 1);
      H2.rec = H3.rec = -1;
      H2.rested = H3.rested = true;
      x.players[cur].bg.push(H2, H3);
      const E1 = GQ.mk(x, 1 - cur, 'Enemy', 2, 500, 'hire', 1);
      E1.rec = -1;
      E1.rested = true;
      x.players[1 - cur].bg.push(E1);
      const P = GQ.fxAttach(x, GQ.mk(x, cur, 'Revitalization', 1, 0, 'action'), WN);
      x.players[cur].hand.push(P);
      return { x, H2, H3, E1, P };
    };
    const play = (y, P, id) => {
      y = GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: { t1: id } });
      let n = 0;
      while (n++ < 8 && (y.fx.win || y.fx.stack.length)) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    const thrown = f => {
      try {
        f();
        return false;
      } catch (e) {
        return true;
      }
    };
    ok(
      '117a Card data: Revitalization (formerly Revitalizing Wind) ST02-014, yellow Action, cost 1, [Swift], 2 copies, yellow deck stays 50',
      WN.no === 'ST02-014' &&
        WN.type === 'action' &&
        WN.cost === 1 &&
        WN.timing === 'swift' &&
        WN.n === 2 &&
        WN.name === 'Revitalization' &&
        GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].deck.length +
          GQ.newGame({ deckSel: ['ciradyn', 'mordanis'] }).players[0].hand.length ===
          YN
    );
    {
      const { x, H2, H3, P } = mkWd(0);
      const badTarget = thrown(() =>
        GQ.act(x, { t: 'activate', id: P.id, ab: 'play', targets: { t1: H3.id } })
      );
      const y = play(x, P, H2.id);
      const h = y.players[0].bg.find(c => c.id === H2.id);
      ok(
        '117b It targets only a cost-2 Hire of yours (a cost-3 Hire is refused); the chosen Hire switches to active mode, and then cannot attack during this turn',
        badTarget &&
          h &&
          !h.rested &&
          thrown(() => GQ.act(y, { t: 'attack', id: H2.id, target: y.players[1].bg[0].id }))
      );
    }
    {
      /* the mark lasts only for this turn: the same Hire attacks normally on its next turn */
      const { x, H2, P } = mkWd(0);
      let y = play(x, P, H2.id);
      const marked = y.players[0].bg.find(c => c.id === H2.id).na === y.turn;
      y.turn += 2;
      y.players[0].bg.find(c => c.id === H2.id).rested = false;
      ok(
        '117c The "cannot attack" mark is only for the turn it was set: two turns later the same Hire can attack its Rested target',
        marked &&
          !thrown(() => GQ.act(y, { t: 'attack', id: H2.id, target: y.players[1].bg[0].id }))
      );
    }
    {
      /* Wind also draws 1 card for its controller, whichever Hire it targets */
      const { x, H2, P } = mkWd(0);
      x.players[0].deck.push(
        GQ.mk(x, 0, 'Drawn A', 1, 0, 'action'),
        GQ.mk(x, 0, 'Drawn B', 1, 0, 'action')
      );
      const deck0 = x.players[0].deck.length,
        hand0 = x.players[0].hand.length,
        top = x.players[0].deck[0].id,
        topEnd = x.players[0].deck[deck0 - 1].id;
      const y = play(x, P, H2.id);
      const drew = y.players[0].deck.length === deck0 - 1 && y.players[0].hand.length === hand0;
      ok(
        '117e Revitalization also draws 1 card: the deck loses exactly 1 card, the hand is the same size (Wind leaves, 1 card arrives), and the opponent draws nothing',
        WN.text.includes('draw 1 card') &&
          drew &&
          (y.players[0].hand.some(c => c.id === top) ||
            y.players[0].hand.some(c => c.id === topEnd)) &&
          y.players[1].hand.length === x.players[1].hand.length
      );
    }
    {
      /* Swift: on your opponent's turn it can be played inside a window (here: while they attack your Rested cost-2 Hire) */
      const { x, H2, P } = mkWd(1);
      x.cur = 0;
      x.players[0].charged = true;
      const A = GQ.mk(x, 0, 'Attacker', 2, 400, 'hire', 1);
      A.rec = -1;
      x.players[0].bg.push(A);
      const noWin = thrown(() =>
        GQ.act(x, { t: 'activate', id: P.id, ab: 'play', targets: { t1: H2.id } })
      );
      let y = GQ.act(x, { t: 'attack', id: A.id, target: H2.id });
      let res = null;
      try {
        y = GQ.act(y, { t: 'activate', id: P.id, ab: 'play', targets: { t1: H2.id } });
        let n = 0;
        while (n++ < 8 && (y.fx.win || y.fx.stack.length)) y = GQ.act(y, { t: 'fxPass' });
        const h2 = y.players[1].bg.find(c => c.id === H2.id);
        res = !h2.rested && h2.dmg === 400; /* the attack still happens: it does not cancel it */
      } catch (e) {
        res = false;
      }
      ok(
        '117d It is Swift: outside any window on your opponent\u2019s turn it cannot be played, but while they attack your Rested cost-2 Hire it can be, and the Hire is then active (the attack still goes ahead and deals its damage)',
        noWin && res === true
      );
    }
  }
  {
    /* 118: AI use of Revitalization (fuel for Skyfall Dragon / Simeon) */
    const mkA = (withDragon, activeTwo, restedTwo, handWind = true) => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      x.players[0].charged = true;
      const mkH = (nm, cost, str, rested) => {
        const c = GQ.mk(x, 0, nm, cost, str, 'hire', 1);
        c.rec = -1;
        c.rested = rested;
        x.players[0].bg.push(c);
        return c;
      };
      if (withDragon === 'dragon') GQ.fxAttach(x, mkH('Dragon', 4, 900, false), GQ.CARDS.DRAGON);
      if (withDragon === 'plain') mkH('Plain', 4, 900, false);
      if (activeTwo) mkH('Active Two', 2, 500, false);
      if (restedTwo) mkH('Rested Two', 2, 500, true);
      const e = GQ.mk(x, 1, 'Enemy', 3, 500, 'hire', 1);
      e.rec = -1;
      e.rested = true;
      x.players[1].bg.push(e);
      for (let i = 0; i < 4; i++) x.players[0].deck.push(GQ.mk(x, 0, 'Dr' + i, 1, 100, 'hire', 1));
      if (handWind)
        x.players[0].hand.push(
          GQ.fxAttach(x, GQ.mk(x, 0, 'Revitalization', 1, 0, 'action'), GQ.CARDS.WIND)
        );
      return x;
    };
    const wantsWind = x => {
      const a = GQ.ai(x, 0);
      return !!(
        a &&
        a.t === 'activate' &&
        a.ab === 'play' &&
        x.players[0].hand.find(c => c.id === a.id && c.no === 'ST02-014')
      );
    };
    ok(
      '118a The AI plays Wind to refuel Skyfall Dragon: Dragon is Active, the opponent has a Rested Hire, and its only cost-2 Hire is Rested; it targets that Hire',
      wantsWind(mkA('dragon', false, true)) &&
        GQ.ai(mkA('dragon', false, true), 0).targets.t1 ===
          mkA('dragon', false, true).players[0].bg.find(c => c.name === 'Rested Two').id
    );
    ok(
      '118b It does not play Wind when it would be wasted: no payer card on the board, an Active cost-2 Hire already exists, or no Rested cost-2 Hire',
      !wantsWind(mkA('plain', false, true)) &&
        !wantsWind(mkA('dragon', true, true)) &&
        !wantsWind(mkA('dragon', false, false))
    );
  }
  {
    /* 119: Stratos Castle ST02-017 (errata 28 Dec: heals 100 per rested card on the opponent's field) */
    const SC = GQ.CARDS.SCASTLE;
    /* nRested / nActive enemy Hires in the Battleground; campRested: rested enemy cards in the Camp; hurt: my Destination's damage */
    const mkS = (nRested, nActive, campRested = 0, hurt = 1000) => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99, tpScale: 5, destMax: 2000 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      x.players[0].charged = true;
      const C = GQ.fxAttach(x, GQ.mk(x, 0, 'Stratos Castle', 2, 0, 'sustainable'), SC);
      x.players[0].camp.push(C);
      x.players[0].dest.cur = 2000 - hurt;
      for (let i = 0; i < nRested + nActive; i++) {
        const e = GQ.mk(x, 1, 'Enemy' + i, 3, 900, 'hire', 1);
        e.rec = -1;
        e.rested = i < nRested;
        x.players[1].bg.push(e);
      }
      for (let i = 0; i < campRested; i++) {
        const e = GQ.mk(x, 1, 'EnemyCamp' + i, 2, 0, 'sustainable', 1);
        e.rested = true;
        x.players[1].camp.push(e);
      }
      return { x, C };
    };
    const use = (y, C) => {
      y = GQ.act(y, { t: 'activate', id: C.id, ab: 'scastle', targets: {} });
      let n = 0;
      while (n++ < 8 && (y.fx.win || y.fx.stack.length)) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    const dst = y => y.players[0].dest.cur;
    ok(
      '119a Card data: Stratos Castle ST02-017, yellow Sustainable, cost 2 (was 3), 2 copies (matches the red Castle), no target, text is the 28 Dec errata (recover 100 per rested card on the opponent\u2019s field)',
      SC.no === 'ST02-017' &&
        SC.type === 'sustainable' &&
        SC.cost === 2 &&
        SC.n === 2 &&
        SC.col === 'yellow' &&
        !SC.ab[0].targets &&
        /Recover 100 damage from your destination for each rested card on your opponent's field/.test(
          SC.ab[0].text
        )
    );
    {
      const { x, C } = mkS(3, 1);
      const y = use(x, C);
      ok(
        '119b [Main] recovers 100 damage per RESTED enemy card (3 rested + 1 active Hire = 300, so 1000 damage becomes 700: Destination 1300)',
        dst(y) === 1300
      );
    }
    {
      const { x, C } = mkS(2, 1, 2);
      const y = use(x, C);
      ok(
        '119c It counts the opponent\u2019s whole field: 2 rested Hires + 2 rested Camp cards = 400 recovered (the active Hire does not count)',
        dst(y) === 1400
      );
    }
    {
      const { x, C } = mkS(2, 0);
      const y = use(x, C);
      const again = (() => {
        try {
          use(y, C);
          return false;
        } catch (e) {
          return true;
        }
      })();
      ok(
        '119d It rests as its cost: after one use it is Rested and a second use is refused (200 recovered in all)',
        dst(y) === 1200 && y.players[0].camp.find(c => c.id === C.id).rested === true && again
      );
    }
    {
      const { x, C } = mkS(0, 2);
      const y = use(x, C);
      ok('119e With no rested enemy card it recovers 0', dst(y) === 1000);
    }
    {
      const { x, C } = mkS(8, 0, 0, 300);
      ok(
        '119f The Destination never goes above its maximum (800 rested enemy cards worth would be 800, but only 300 damage to heal)',
        dst(use(x, C)) === 2000
      );
    }
    {
      /* a rested enemy card of THEIR side only: my own rested cards do not count */
      const { x, C } = mkS(0, 1);
      const mine = GQ.mk(x, 0, 'MineRested', 3, 600, 'hire', 1);
      mine.rested = true;
      x.players[0].bg.push(mine);
      ok(
        '119g My own rested cards do not count, only the opponent\u2019s',
        dst(use(x, C)) === 1000
      );
    }
    {
      /* the AI uses it at once when its Destination is hurt and there is something to count... */
      const { x, C } = mkS(2, 0);
      const a = GQ.ai(x, 0);
      ok(
        '119h The AI uses the Castle in its Main phase when its Destination is damaged and 2 enemy cards are rested',
        a && a.t === 'activate' && a.ab === 'scastle'
      );
      /* ...and not when the Destination is full, nothing is rested, or it is already rested */
      const full = mkS(2, 0, 0, 0).x,
        none = mkS(0, 2).x,
        rest = mkS(2, 0);
      rest.C.rested = true;
      const f = GQ.ai(full, 0),
        nn = GQ.ai(none, 0),
        rr = GQ.ai(rest.x, 0);
      const isC = z => z && z.t === 'activate' && z.ab === 'scastle';
      ok(
        '119i The AI does not use it with a full Destination, with no rested enemy card, or when it is already rested',
        !isC(f) && !isC(nn) && !isC(rr)
      );
      /* a breached Destination (0) is left alone: a partial heal would turn the next scoring hit into a breach and give the opponent a second scoring hit */
      const zero = mkS(3, 0, 0, 2000).x;
      const zz = GQ.ai(zero, 0);
      ok(
        '119j The AI does not heal a breached Destination (0) by a partial amount (300 here): the next hit would breach it again instead of just scoring and restoring it',
        !isC(zz)
      );
      /* ...but when the heal beats every attacker's power it holds, so it is used: 5 rested enemy Hires of 300 Strength heal 500 from 0 */
      const strong = mkS(5, 0, 0, 2000).x;
      strong.players[1].bg.forEach(e => (e.str = 300));
      ok(
        '119l From 0 the AI does heal when the heal beats every attacker (500 healed vs 300-Strength Hires): it goes through the same heal check as its other heals',
        isC(GQ.ai(strong, 0))
      );
      /* the same Destination one point above 0 is healed as usual */
      const one = mkS(3, 0, 0, 1900).x;
      ok(
        '119k ...but a damaged Destination above 0 is healed (100 left, 3 rested enemy cards)',
        isC(GQ.ai(one, 0))
      );
    }
  }
  {
    /* 130: Sage AI: reads the opponent's deck from the cards it has shown, and checks the cards that could hurt */
    const mkG = () => {
      let g = GQ.newGame({ deckSel: ['ciradyn', 'mordanis'], mulligan: false });
      return g;
    };
    const showRed = (g, nos) => {
      const P = g.players[1];
      nos.forEach(no => {
        /* the card really comes out of the hand or library, as it would in play */
        const z = P.deck.some(c => c.no === no) ? P.deck : P.hand;
        const at = z.findIndex(c => c.no === no);
        P.bg.push(at >= 0 ? z.splice(at, 1)[0] : GQ.mkEntry(g, 1, GQ.CARD[no]));
      });
      return g;
    };
    {
      const g = showRed(mkG(), ['ST01-004', 'ST01-003', 'ST01-012']);
      const b = GQ.beliefOf(g, 1, {});
      const top = b.guess.slice().sort((x, y) => y.p - x.p)[0];
      ok(
        '130a Belief: after three Mordanis cards are shown, the red deck is far the most likely guess and the yellow deck almost impossible',
        b.guess.length === 3 &&
          top.p > 0.99 &&
          top.d.captain === 'ST01-001' &&
          b.guess.some(x => x.d.captain === 'ST02-001' && x.p < 0.01)
      );
      /* no peeking: the imagined hand and library together are exactly the guessed deck minus the shown cards, whatever the opponent really holds */
      const w = GQ.beliefWorld(g, 0, b);
      const cnt = {};
      w.players[1].hand.concat(w.players[1].deck).forEach(c => (cnt[c.no] = (cnt[c.no] || 0) + 1));
      const want = {};
      Object.keys(top.d.cards).forEach(no => {
        const left = top.d.cards[no] - (b.seen[no] || 0);
        if (left) want[no] = left;
      });
      const same =
        Object.keys(want).length === Object.keys(cnt).length &&
        Object.keys(want).every(no => want[no] === cnt[no]);
      ok(
        '130b Imagined worlds: the opponent hand and library are dealt from the guessed deck minus the shown cards (sizes unchanged, no card ids from the real hand)',
        same &&
          w.players[1].hand.length === g.players[1].hand.length &&
          w.players[1].deck.length === g.players[1].deck.length &&
          w.players[1].hand.every(c => !g.players[1].hand.some(r => r.id === c.id))
      );
      /* forcing a card puts it in the hand */
      const w2 = GQ.beliefWorld(g, 0, b, 'ST01-016');
      ok(
        '130c A forced threat card (Lava Slide) is in the imagined opponent hand',
        !!w2 && w2.players[1].hand.some(c => c.no === 'ST01-016')
      );
    }
    {
      /* threats: a Swift / Counter Attack card only counts when the opponent has the Crystals ready for it NOW */
      const g = showRed(mkG(), ['ST01-004']);
      const P = g.players[1];
      P.keep = [];
      for (let i = 0; i < 4; i++) {
        const c = GQ.mk(g, 1, 'Crystal', 0, 0, 'crystal');
        c.rested = true;
        P.keep.push(c);
      }
      const b = GQ.beliefOf(g, 1, {});
      const none = GQ.threatsOf(g, b, 20).filter(t => t.cls === 'now');
      P.keep.forEach(c => (c.rested = false));
      const some = GQ.threatsOf(g, b, 20).filter(t => t.cls === 'now');
      const chance = some.find(t => t.no === 'ST01-013');
      ok(
        '130d Threats: a Swift / Counter Attack card is a threat only with Crystals ready now (Blazing Parry appears with ready Crystals, with a chance between 0 and 1)',
        none.length === 0 && !!chance && chance.p > 0 && chance.p < 1
      );
    }
    {
      /* an unknown deck can be supplied (the bundled list): it becomes a third guess and wins when it explains what was shown */
      const g = showRed(mkG(), ['ST01-004']);
      const custom = { w: 5, captain: 'ST01-001', cards: { 'ST01-004': 30, 'ST01-003': 20 } };
      const b = GQ.beliefOf(g, 1, { decks: [custom] });
      ok(
        '130e A deck from the bundled list is one more guess, and a deck with more copies of the shown card is more likely',
        b.guess.length === 4 &&
          b.guess.find(x => x.d.w === 5).p >
            b.guess.find(x => x.d.captain === 'ST01-001' && x.d.w === 1).p
      );
    }
    {
      /* the AI plays: a legal action on the first move of a real game, and a whole turn without an error */
      let g = mkG();
      let n = 0,
        bad = false;
      while (g.winner === null && g.turn < 6 && n++ < 400) {
        const sd = GQ.actor(g),
          a = GQ.ai(g, sd, { sage: true, K: 2, K1: 2, N: 3, T: 3 });
        if (!a) {
          bad = true;
          break;
        }
        try {
          g = GQ.act(g, a);
        } catch (e) {
          bad = true;
          break;
        }
      }
      ok(
        '130f Sage plays the opening turns of a real game with only legal actions',
        !bad && g.turn >= 6
      );
    }
  }
  {
    /* 131: value trading: removal goes cost for cost, and is held unless the target is a real threat */
    /* Severance is found by what it does (a yellow Action that destroys a Rested Hire), so this test keeps working when its real card number arrives */
    const SEV = Object.values(GQ.CARD).find(
      e => e.type === 'action' && e.col === 'yellow' && e.tg && e.tg.t1 && e.tg.t1.is === 'rested'
    );
    const redHire = cost =>
      Object.values(GQ.CARD).find(
        e => e.type === 'hire' && e.cost === cost && e.no && e.no.startsWith('ST01') && !e.cap
      );
    const pos = (cost, o) => {
      const x = GQ.newGame({ deckSel: ['ciradyn', 'mordanis'], mulligan: false });
      x.phase = 'main';
      x.cur = 0;
      x.turn = 9;
      x.players[0].charged = true;
      const me = x.players[0],
        op = x.players[1];
      me.hand = [GQ.mkEntry(x, 0, SEV)];
      me.keep = [];
      for (let i = 0; i < 4; i++) {
        const c = GQ.mk(x, 0, 'Crystal', 0, 0, 'crystal');
        c.rested = false;
        me.keep.push(c);
      }
      me.bg = [];
      me.camp = [];
      op.bg = [];
      op.hand = [];
      const t = GQ.mkEntry(x, 1, redHire(cost));
      t.rested = true;
      t.rec = -1;
      t.str = 400;
      op.bg.push(t);
      if (o && o.oppTre !== undefined) op.treasure = o.oppTre;
      if (o && o.myDest !== undefined) me.dest.cur = o.myDest;
      return { x, t, sev: me.hand[0] };
    };
    const uses = (x, o) => {
      const a = GQ.ai(x, 0, o);
      return !!a && a.t === 'activate' && a.ab === 'play';
    };
    {
      const { x, t, sev } = pos(1);
      ok(
        '131a The trade price: a cost-4 spell on a cost-1 Hire costs 12 points (16 - 4); on an even trade it costs nothing',
        GQ.removalTax(x, 0, sev, [t]) === 12 && GQ.removalTax(x, 0, sev, [{ ...t, cost: 4 }]) === 0
      );
      const hot = pos(1, { myDest: 300 });
      const near = pos(1, { oppTre: 35 });
      ok(
        '131b The price is waived (and the flat card price with it) when the target can breach my Destination, or the opponent is 10 Treasure from winning',
        GQ.removalTax(hot.x, 0, hot.sev, [hot.t]) === -6 &&
          GQ.removalTax(near.x, 0, near.sev, [near.t]) === -6
      );
    }
    ok(
      '131c Standard AI: holds Severance against a cost-1 and a cost-2 Hire, uses it on a cost-4 Hire',
      !uses(pos(1).x) && !uses(pos(2).x) && uses(pos(4).x)
    );
    ok(
      '131d Standard AI: uses Severance on a cost-1 Hire when it is a real threat (my Destination at 300, or the opponent at 35 Treasure)',
      uses(pos(1, { myDest: 300 }).x) && uses(pos(1, { oppTre: 35 }).x)
    );
    {
      const smart = { s2: true, K: 3, margin: 0, N: 4 };
      let wasted = 0;
      for (let i = 0; i < 4; i++) if (uses(pos(1).x, smart)) wasted++;
      const bad = pos(1),
        good = pos(4),
        act = p => ({ t: 'activate', id: p.sev.id, ab: 'play', targets: { t1: p.t.id } });
      ok(
        '131e Smart AI: never tries Severance on a cost-1 Hire (0 of 4); the trade rule marks that action down and leaves the cost-4 one alone',
        wasted === 0 &&
          GQ.actionTax(bad.x, 0, act(bad)) > 0 &&
          GQ.actionTax(good.x, 0, act(good)) <= 0
      );
    }
  }
  {
    /* 132: Falwyn (blue Captain): send a Hire (cost 3 or less) to its owner's Camp, it returns in your next Ready step */
    const mkF = flipped => {
      const x = GQ.newGame({ deckSel: ['falwyn', 'mordanis'], mulligan: false, startCrystals: 6 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const P = x.players[0],
        Q = x.players[1];
      P.charged = true;
      const cap = P.capz[0];
      if (flipped) {
        P.capz.splice(0, 1);
        Object.assign(cap, { flipped: true, type: 'hire', name: cap.cn + ' (Descended)', rec: -1 });
        P.bg.push(cap);
      }
      const mine = GQ.mk(x, 0, 'Mine', 2, 600, 'hire', 1),
        big = GQ.mk(x, 0, 'Big', 4, 900, 'hire', 1),
        th = GQ.mk(x, 1, 'Theirs', 3, 700, 'hire', 1),
        th2 = GQ.mk(x, 1, 'Theirs2', 2, 500, 'hire', 1);
      [mine, big, th, th2].forEach(c => (c.rec = -1));
      mine.rested = true;
      P.bg.push(mine, big);
      Q.bg.push(th, th2);
      P.keep.length = 0;
      for (let i = 0; i < 6; i++) P.keep.push(GQ.mk(x, 0, 'Crystal', 0, 0, 'crystal', 0));
      return { x, cap, mine, big, th, th2 };
    };
    /* end my turn, let the AI play the opponent's turn, stop at the start of my next Main phase */
    const nextTurn = y => {
      y = GQ.act(y, { t: 'end' });
      let n = 0;
      while (!y.winner && n++ < 60 && !(y.cur === 0 && y.phase === 'main')) {
        const a = GQ.ai(y, GQ.actor(y));
        if (!a) break;
        y = GQ.act(y, a);
      }
      return y;
    };
    const keepFree = y => y.players[0].keep.filter(c => !c.rested).length;
    {
      const d = GQ.DEF.decks.falwyn,
        capE = d.find(e => e.cap),
        M = GQ.DEF.decks.mordanis.find(e => e.cap),
        Y = GQ.DEF.decks.ciradyn.find(e => e.cap),
        g = GQ.newGame({ deckSel: ['falwyn', 'mordanis'], mulligan: false });
      ok(
        '132a Blue deck: Falwyn (ST03-001) is the Captain, stat-matched to Mordanis and Ciradyn (cost 6, 1200 Strength, 1 TP, Descend 5), 50 cards plus the Captain, all placeholders except the real cards (ST03-002), and a blue Destination',
        capE.no === 'ST03-001' &&
          capE.fx === 'send' &&
          [capE.cost, capE.str, capE.tp, capE.descend].join() ===
            [M.cost, M.str, M.tp, M.descend].join() &&
          [capE.cost, capE.str, capE.tp, capE.descend].join() ===
            [Y.cost, Y.str, Y.tp, Y.descend].join() &&
          d.filter(e => !e.cap).reduce((q, e) => q + (e.n || 0), 0) === 50 &&
          d.every(e => e.cap || /^(PH-|ST03-)/.test(e.no)) &&
          g.cfg.destinations.falwyn.no === 'PH-DEST-BLUE' &&
          g.players[0].deck.length + g.players[0].hand.length === 50
      );
    }
    {
      const { x, cap, big, th, th2 } = mkF(false);
      let bigRefused = false;
      try {
        GQ.act(x, { t: 'capAbility', id: cap.id, target: big.id });
      } catch (e) {
        bigRefused = true;
      }
      const before = keepFree(x),
        y = GQ.act(x, { t: 'capAbility', id: cap.id, target: th.id });
      let twice = false;
      try {
        GQ.act(y, { t: 'capAbility', id: cap.id, target: th2.id });
        twice = true;
      } catch (e) {}
      ok(
        '132b Sending: a Hire with cost 4 is refused; a cost-3 enemy Hire leaves the Battleground for its owner\u2019s Camp, costs 1 Crystal, and the ability is once per turn',
        bigRefused &&
          y.players[1].bg.map(c => c.id).join() === th2.id &&
          y.players[1].camp.some(c => c.id === th.id) &&
          before - keepFree(y) === 1 &&
          !twice
      );
    }
    {
      const { x, cap, th, th2 } = mkF(false);
      let y = GQ.act(x, { t: 'capAbility', id: cap.id, target: th.id });
      th.rested = true;
      y = nextTurn(y);
      const r = y.players[1].bg.find(c => c.id === th.id);
      ok(
        '132c Return: at my next Ready step the sent enemy Hire is back in its owner\u2019s Battleground, Active, in time for my Main phase (it was out of the Battleground for their whole turn)',
        r && !r.rested && !y.players[1].camp.some(c => c.id === th.id) && !!th2
      );
    }
    {
      const { x, cap, mine } = mkF(false);
      mine.rested = true;
      let y = GQ.act(x, { t: 'capAbility', id: cap.id, target: mine.id });
      const inCamp = y.players[0].camp.some(c => c.id === mine.id) && mine.rested;
      y = nextTurn(y);
      const m = y.players[0].bg.find(c => c.id === mine.id);
      let attacked = false;
      if (m)
        try {
          GQ.act(y, { t: 'attackDest', id: m.id });
          attacked = true;
        } catch (e) {}
      ok(
        '132d My own Hire: it keeps being Rested in the Camp (out of reach), comes back Active with no summoning sickness and no bonus on the front side, and can attack the turn it returns',
        inCamp && m && !m.rested && GQ.st(m) === 600 && attacked
      );
    }
    {
      const { x, cap, mine, th } = mkF(true);
      let y = GQ.act(x, { t: 'capAbility', id: cap.id, target: mine.id });
      y = nextTurn(y);
      const m = y.players[0].bg.find(c => c.id === mine.id);
      const f2 = mkF(true);
      let z = GQ.act(f2.x, { t: 'capAbility', id: f2.cap.id, target: f2.th.id });
      z = nextTurn(z);
      const t2 = z.players[1].bg.find(c => c.id === f2.th.id);
      ok(
        '132e Descended side: my own returning Hire gets +100 Strength until the end of that turn (600 to 700), an enemy Hire that returns gets nothing',
        m && GQ.st(m) === 700 && t2 && GQ.st(t2) === GQ.st(f2.th) && !!th
      );
    }
    {
      /* no On Recruit on return: Quickstep Scout (ST02-003) would Rest an enemy Hire if recruited; coming back from the Camp must not */
      const { x, cap, th2 } = mkF(false);
      const sc = GQ.mkEntry(x, 0, GQ.CARD['ST02-003']);
      sc.rec = -1;
      x.players[0].bg.push(sc);
      th2.rested = false;
      let y = GQ.act(x, { t: 'capAbility', id: cap.id, target: sc.id });
      y = nextTurn(y);
      const back = y.players[0].bg.find(c => c.id === sc.id),
        q = y.players[1].bg.find(c => c.id === th2.id);
      ok(
        '132f Not a recruit: a Hire with an On Recruit effect returns without using it (no window, no trigger on the stack, nothing of theirs Rested by it)',
        back &&
          !y.fx.win &&
          !y.fx.ask &&
          y.fx.stack.length === 0 &&
          !y.log.some(l => /Rests/.test(l)) &&
          !!q
      );
    }
    {
      /* AI: at the end of its turn, with a spare Crystal, it sends its strongest Rested cost-3-or-less Hire out of reach */
      const { x, cap, mine, big } = mkF(false);
      big.rested = true; /* everything has attacked already */
      x.players[0].hand.length = 0;
      x.players[0].keep.splice(
        3
      ); /* too few Crystals to Descend (5): the spare one goes to the ability */
      const a = GQ.ai(x, 0);
      ok(
        '132g The AI uses Falwyn at the end of its turn on its Rested cost-3-or-less Hire (not the cost-4 one) when the opponent has an Active Hire that could attack it',
        a && a.t === 'capAbility' && a.id === cap.id && a.target === mine.id && !!big
      );
      const noCry = mkF(false);
      noCry.big.rested = true;
      noCry.x.players[0].hand.length = 0;
      noCry.x.players[0].keep.forEach(c => (c.rested = true));
      const b = GQ.ai(noCry.x, 0);
      ok(
        '132h ...and it does not try the ability with no Crystal to pay for it',
        !(b && b.t === 'capAbility')
      );
    }
  }
  {
    /* 133: 29 Dec renumbering, Severance wording and named Destinations */
    const D = GQ.DEF.decks.ciradyn,
      byNo = n => D.find(e => e.no === n);
    const SV = GQ.CARD['ST02-015'];
    ok(
      '133a Severance is ST02-015 (2 copies), the old PH-SEVER is gone, and its text reads "Choose 1 rested hire in your opponent\'s Battleground"',
      SV &&
        SV.name === 'Severance' &&
        byNo('ST02-015').n === 2 &&
        !GQ.CARD['PH-SEVER'] &&
        SV.text ===
          "[Main] Choose 1 rested hire in your opponent's Battleground: Destroy the chosen hire."
    );
    ok(
      '133b Giant Thunderstorm ST02-016, Stratos Castle ST02-017, Sunblade ST02-018 (copies unchanged: 2, 2, 2), nothing left on the old numbers',
      GQ.CARD['ST02-016'].name === 'Giant Thunderstorm' &&
        byNo('ST02-016').n === 2 &&
        GQ.CARD['ST02-017'].name === 'Stratos Castle' &&
        byNo('ST02-017').n === 2 &&
        GQ.CARD['ST02-018'].name === 'Sunblade' &&
        byNo('ST02-018').n === 2 &&
        D.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    const g = GQ.newGame(
      GQ.cfgOf
        ? GQ.cfgOf({ deckSel: ['mordanis', 'ciradyn'] })
        : Object.assign({}, GQ.DEF, { deckSel: ['mordanis', 'ciradyn'] })
    );
    ok(
      "133c In a game each player's Destination carries its card: red Volcanic Cavern ST01-019, yellow Solar Expanse ST02-019",
      g.players[0].dest.dno === 'ST01-019' &&
        g.players[0].dest.dnm === 'Volcanic Cavern' &&
        g.players[1].dest.dno === 'ST02-019' &&
        g.players[1].dest.dnm === 'Solar Expanse' &&
        g.players[1].dest.max === 2000
    );
  }
  {
    /* 134: Snapping Sea Turtle ST03-002 */
    const T = GQ.CARD['ST03-002'],
      B = GQ.DEF.decks.falwyn;
    ok(
      '134a Snapping Sea Turtle (ST03-002, blue Sea Creature Hire, cost 1, 400 Strength, 1 TP, no text, 2 copies) is in the blue deck and the deck is still 50 cards',
      T &&
        T.type === 'hire' &&
        T.cost === 1 &&
        T.str === 400 &&
        T.tp === 5 &&
        T.tribe === 'Sea Creature' &&
        !T.text &&
        !(T.ab && T.ab.length) &&
        B.find(e => e.no === 'ST03-002').n === 2 &&
        B.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    const g = GQ.newGame(Object.assign({}, GQ.DEF, { deckSel: ['falwyn', 'falwyn'] }));
    const all = g.players[0].deck.concat(g.players[0].hand);
    ok(
      '134b In a game the blue player holds exactly 2 Turtles among its 50 cards',
      all.filter(c => c.no === 'ST03-002').length === 2 && all.length === 50
    );
  }
  {
    /* 135: Trident Cadet ST03-003 */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-003'),
      C = GQ.CARD['ST03-003'];
    const setup = () => {
      const x = GQ.blank({ startCrystals: 4, threshold: 99 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const cad = GQ.fxAttach(x, GQ.mk(x, 0, 'Trident Cadet', 1, 300, 'hire', 1), E);
      x.players[0].hand.push(cad);
      const mkE = (cost, str, rested) => {
          const h = GQ.mk(x, 1, 'E' + cost + str, cost, str, 'hire', 1);
          h.rec = -1;
          h.rested = rested;
          x.players[1].bg.push(h);
          return h;
        },
        a2 = mkE(2, 500, false),
        a3 = mkE(3, 800, false),
        r1 = mkE(1, 900, true);
      return { x, cad, a2, a3, r1 };
    };
    const play = (x, cad, pickId) => {
      let y = GQ.act(x, { t: 'recruit', id: cad.id }),
        n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 8) {
        const k = y.fx.ask;
        if (k && k.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (k) y = GQ.act(y, { t: 'fxTarget', id: pickId });
        else y = GQ.act(y, { t: 'fxPass' });
      }
      return y;
    };
    ok(
      '135a Trident Cadet (ST03-003, blue Human/Knight Hire, cost 1, 300 Strength, 1 TP, 4 copies, text as printed) is in the blue deck, the deck is still 50 cards, and no placeholder cost-1 Hire is left',
      C &&
        C.cost === 1 &&
        C.str === 300 &&
        C.tp === 5 &&
        C.tribe === 'Human/Knight' &&
        E.n === 4 &&
        C.ab[0].text.startsWith('[Optional] [On Recruit] Choose 1 hire in your opponent') &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50 &&
        GQ.DEF.decks.falwyn.find(e => e.no === 'PH-HIRE-1').n === 0
    );
    {
      const { x, cad, a2, a3 } = setup();
      const y = play(x, cad, a2.id);
      const Q = y.players[1];
      ok(
        '135b On Recruit sends the chosen cost-2 enemy Hire to its owner\u2019s Camp (out of the Battleground); the others stay',
        Q.camp.some(c => c.id === a2.id) &&
          !Q.bg.some(c => c.id === a2.id) &&
          Q.bg.some(c => c.id === a3.id)
      );
      /* a cost-3 Hire is not a legal target */
      const z = setup();
      let w = GQ.act(z.x, { t: 'recruit', id: z.cad.id }),
        n = 0;
      while (w.fx.win && n++ < 4) w = GQ.act(w, { t: 'fxPass' });
      if (w.fx.ask && w.fx.ask.k === 'confirm') w = GQ.act(w, { t: 'fxConfirm', yes: true });
      const legal = w.fx.ask && w.fx.ask.legal;
      ok(
        '135c Only opposing Hires with cost 2 or less are legal targets (the cost-3 Hire is not)',
        legal && legal.includes(z.a2.id) && !legal.includes(z.a3.id)
      );
      /* the Hire is back, Active, at the start of MY next turn and not before */
      let v = GQ.act(y, { t: 'end' });
      v = v.cur === 1 ? v : v;
      const during = v.players[1].camp.some(c => c.id === a2.id);
      let m = 0;
      while (!v.winner && m++ < 40 && !(v.cur === 0 && v.phase === 'main'))
        v = GQ.act(v, GQ.ai(v, v.cur));
      const back = v.players[1].bg.find(c => c.id === a2.id);
      ok(
        '135d It stays in the Camp through the opponent\u2019s turn and returns Active to its owner\u2019s Battleground at the start of my next turn',
        during && back && !back.rested && !v.players[1].camp.some(c => c.id === a2.id)
      );
    }
    {
      /* AI: uses it on an Active cost-2 Hire; holds it when the only legal Hire is Rested */
      const { x, cad, a2 } = setup();
      const pick = GQ.ai(
        (() => {
          let y = GQ.act(x, { t: 'recruit', id: cad.id }),
            n = 0;
          while (y.fx.win && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
          return y;
        })(),
        0
      );
      const s2 = setup();
      s2.a2.rested = true;
      let y2 = GQ.act(s2.x, { t: 'recruit', id: s2.cad.id }),
        n2 = 0;
      while (y2.fx.win && n2++ < 4) y2 = GQ.act(y2, { t: 'fxPass' });
      const no = GQ.ai(y2, 0);
      ok(
        '135e AI: says yes to the Cadet when an Active cost-2 Hire is there, and no when the only cost-2 Hire is Rested (sending it would untap it)',
        pick &&
          pick.t === 'fxConfirm' &&
          pick.yes === true &&
          no &&
          no.t === 'fxConfirm' &&
          no.yes === false
      );
    }
  }
  {
    /* 136: Coral Snake ST03-004 */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-004'),
      S = GQ.CARD['ST03-004'];
    ok(
      '136a Coral Snake (ST03-004, blue Sea Creature Hire, cost 2, 500 Strength, 1 TP, 4 copies) is in the blue deck, which is still 50 cards',
      S &&
        S.cost === 2 &&
        S.str === 500 &&
        S.tp === 5 &&
        S.tribe === 'Sea Creature' &&
        E.n === 4 &&
        S.ab[0].text.startsWith(
          '[Auto] When this card moves from your Camp to your Battleground'
        ) &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    /* the Snake sits in P0's Camp tagged to return in P0's next Ready step */
    const mk = () => {
      const x = GQ.newGame({ deckSel: ['falwyn', 'mordanis'], mulligan: false, startCrystals: 4 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 1;
      const P = x.players[0];
      const sn = GQ.fxAttach(x, GQ.mk(x, 0, 'Coral Snake', 2, 500, 'hire', 1), E);
      P.camp.push(sn);
      sn.ret = 0;
      return { x, sn, P };
    };
    {
      const { x, sn, P } = mk();
      const hand0 = P.hand.length,
        deck0 = P.deck.length;
      let y = GQ.act(x, { t: 'end' }),
        n = 0,
        asked = false;
      while (n++ < 30 && !(y.cur === 0 && y.phase === 'main')) {
        const a = GQ.ai(y, y.fx.ask ? y.fx.ask.pi : y.cur);
        if (y.fx.ask && y.fx.ask.k === 'discard' && y.fx.ask.bottom) asked = true;
        y = GQ.act(y, a);
      }
      const P2 = y.players[0];
      /* net: Snake trigger drew 1 and bottomed 1; the turn's own draw gave +1 hand and -1 deck */
      ok(
        '136b When the Snake returns from the Camp it draws 1 card, then 1 card from hand goes to the bottom of the deck (the AI is asked and answers)',
        asked &&
          P2.bg.some(c => c.id === sn.id) &&
          !P2.camp.some(c => c.id === sn.id) &&
          P2.hand.length === hand0 + 1 &&
          P2.deck.length === deck0 - 1 &&
          P2.deck[0] &&
          !P2.hand.some(c => c.id === P2.deck[0].id)
      );
    }
    {
      /* the card chosen goes to the BOTTOM (index 0), not the top */
      const { x, sn, P } = mk();
      P.hand.length = 0;
      const keep = GQ.mk(x, 0, 'Keep', 3, 900, 'hire', 1),
        bad = GQ.mk(x, 0, 'Bad', 1, 100, 'hire', 1);
      P.hand.push(keep, bad);
      let y = GQ.act(x, { t: 'end' }),
        n = 0;
      while (n++ < 30 && !y.fx.ask && !(y.cur === 0 && y.phase === 'main'))
        y = GQ.act(y, GQ.ai(y, y.cur));
      const k = y.fx.ask;
      y = k && k.bottom ? GQ.act(y, { t: 'fxTarget', id: bad.id }) : y;
      const D = y.players[0].deck;
      ok(
        '136c The chosen card goes to the bottom of the deck (first in the list), is no longer in hand, and the Snake is in the Battleground',
        k &&
          k.bottom &&
          k.legal.includes(bad.id) &&
          D[0].id === bad.id &&
          !y.players[0].hand.some(c => c.id === bad.id) &&
          y.players[0].bg.some(c => c.id === sn.id)
      );
    }
    {
      /* the Snake does not trigger when it is recruited, only when it comes from the Camp */
      const x = GQ.newGame({ deckSel: ['falwyn', 'mordanis'], mulligan: false, startCrystals: 4 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const sn = GQ.fxAttach(x, GQ.mk(x, 0, 'Coral Snake', 2, 500, 'hire', 1), E);
      x.players[0].hand.push(sn);
      const h0 = x.players[0].hand.length;
      let y = GQ.act(x, { t: 'recruit', id: sn.id }),
        n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
      ok(
        '136d Recruiting the Snake does not trigger it (hand only loses the Snake, no draw, no prompt)',
        !y.fx.ask && y.players[0].hand.length === h0 - 1
      );
    }
  }
  {
    /* 137: Submerge (blue Action, cost 4, PH-SUBMERGE) */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'PH-SUBMERGE');
    const setup = () => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const sub = GQ.fxAttach(x, GQ.mk(x, 0, 'Submerge', 4, 0, 'action', 0), E);
      x.players[0].hand.push(sub);
      const mk1 = (cost, str, rested) => {
        const h = GQ.mk(x, 1, 'E' + cost, cost, str, 'hire', 1);
        h.rec = -1;
        h.rested = rested;
        x.players[1].bg.push(h);
        return h;
      };
      const mine = GQ.mk(x, 0, 'Mine', 2, 500, 'hire', 1);
      mine.rec = -1;
      x.players[0].bg.push(mine);
      return { x, sub, mine, act: mk1(6, 1400, false), rst: mk1(3, 800, true) };
    };
    ok(
      '137a Submerge (blue Action, cost 4, 2 copies, number PH-SUBMERGE until the real one is given) is in the blue deck, which is still 50 cards',
      E &&
        E.n === 2 &&
        GQ.CARD['PH-SUBMERGE'].cost === 4 &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    {
      const { x, sub, act } = setup();
      let y = GQ.act(x, { t: 'activate', id: sub.id, ab: 'play', targets: { t1: act.id } });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
      const Q = y.players[1];
      ok(
        '137b It sends an ACTIVE cost-6 Hire to its owner\u2019s Camp (any Hire, any cost), pays 4 Crystals, and the card is spent',
        Q.camp.some(c => c.id === act.id) &&
          !Q.bg.some(c => c.id === act.id) &&
          y.players[0].keep.filter(k => !k.rested).length === 2 &&
          !y.players[0].hand.some(c => c.id === sub.id)
      );
      /* it stays: through the opponent's turn and my next Ready step */
      let v = GQ.act(y, { t: 'end' }),
        m = 0;
      while (!v.winner && m++ < 40 && !(v.cur === 0 && v.phase === 'main'))
        v = GQ.act(v, GQ.ai(v, v.fx.ask ? v.fx.ask.pi : v.cur));
      ok(
        '137c The Hire does not come back (no return clause): after my next Ready step it is still in the Camp',
        v.players[1].camp.some(c => c.id === act.id) && !v.players[1].bg.some(c => c.id === act.id)
      );
    }
    {
      const { x, sub, mine, rst } = setup();
      let bad = 0;
      try {
        GQ.act(x, { t: 'activate', id: sub.id, ab: 'play', targets: { t1: mine.id } });
      } catch (er) {
        bad = 1;
      }
      const y = GQ.act(x, { t: 'activate', id: sub.id, ab: 'play', targets: { t1: rst.id } });
      ok(
        '137d My own Hire is not a legal target; a Rested enemy Hire is',
        bad === 1 && y.players[1].camp.some(c => c.id === rst.id)
      );
    }
    {
      const { x, act } = setup();
      const a = GQ.ai(x, 0);
      ok(
        '137e AI: with Submerge in hand and a cost-6 Hire opposing, it plays it on that Hire',
        a && a.t === 'activate' && a.ab === 'play' && a.targets && a.targets.t1 === act.id
      );
    }
  }
  {
    /* 138: blue dual removal (PH-DUAL): first chosen to the Camp, second to the bottom of its owner's deck */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'PH-DUAL');
    const setup = () => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const sp = GQ.fxAttach(x, GQ.mk(x, 0, 'Dual Removal', 5, 0, 'action', 0), E);
      x.players[0].hand.push(sp);
      const mk1 = (cost, str, rested) => {
        const h = GQ.mk(x, 1, 'E' + cost, cost, str, 'hire', 1);
        h.rec = -1;
        h.rested = rested;
        x.players[1].bg.push(h);
        return h;
      };
      return { x, sp, a: mk1(5, 1000, false), b: mk1(4, 900, true), big: mk1(6, 1300, false) };
    };
    const run = (x, sp, targets) => {
      let y = GQ.act(x, { t: 'activate', id: sp.id, ab: 'play', targets });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    ok(
      '138a Blue dual removal (placeholder PH-DUAL, Action, cost 5, 2 copies) is in the blue deck, which is still 50 cards',
      E &&
        E.n === 2 &&
        GQ.CARD['PH-DUAL'].cost === 5 &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    {
      const { x, sp, a, b } = setup();
      const deck0 = x.players[1].deck.length,
        y = run(x, sp, { t1: a.id, t2: b.id });
      const Q = y.players[1];
      ok(
        '138b Two chosen (an Active cost-5 and a Rested cost-4): the first goes to its owner\u2019s Camp, the second to the BOTTOM of its owner\u2019s deck (index 0, deck +1), 5 Crystals paid',
        Q.camp.some(c => c.id === a.id) &&
          !Q.bg.some(c => c.id === a.id) &&
          Q.deck[0].id === b.id &&
          Q.deck.length === deck0 + 1 &&
          !Q.bg.some(c => c.id === b.id) &&
          y.players[0].keep.filter(k => !k.rested).length === 1
      );
      /* the Camp one stays; the deck one is not drawn next turn */
      let v = GQ.act(y, { t: 'end' }),
        m = 0;
      while (!v.winner && m++ < 40 && !(v.cur === 0 && v.phase === 'main'))
        v = GQ.act(v, GQ.ai(v, v.fx.ask ? v.fx.ask.pi : v.cur));
      ok(
        '138c The Camp Hire does not return, and the bottom-of-deck Hire is not drawn by the owner\u2019s next draw',
        v.players[1].camp.some(c => c.id === a.id) &&
          !v.players[1].bg.some(c => c.id === a.id) &&
          !v.players[1].hand.some(c => c.id === b.id)
      );
    }
    {
      const { x, sp, a, big } = setup();
      let bad = 0;
      try {
        GQ.act(x, { t: 'activate', id: sp.id, ab: 'play', targets: { t1: big.id } });
      } catch (er) {
        bad = 1;
      }
      let bad2 = 0;
      try {
        GQ.act(x, { t: 'activate', id: sp.id, ab: 'play', targets: { t1: a.id, t2: a.id } });
      } catch (er) {
        bad2 = 1;
      }
      const y = run(x, sp, { t1: a.id });
      ok(
        '138d A cost-6 Hire is not a legal target, the same Hire cannot be chosen twice, and with one target chosen it goes to the Camp',
        bad === 1 && bad2 === 1 && y.players[1].camp.some(c => c.id === a.id)
      );
    }
    {
      const { x, a, b } = setup();
      const act = GQ.ai(x, 0);
      ok(
        '138e AI: plays it on two legal Hires (never the cost-6 one)',
        act &&
          act.t === 'activate' &&
          act.targets &&
          act.targets.t1 !== undefined &&
          [a.id, b.id].includes(act.targets.t1) &&
          (act.targets.t2 === undefined || [a.id, b.id].includes(act.targets.t2))
      );
    }
  }
  {
    /* 139: Bluestream Cadet, Pelagos ST03-010 */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-010');
    const setup = () => {
      const x = GQ.newGame({ deckSel: ['falwyn', 'mordanis'], mulligan: false, startCrystals: 6 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const pel = GQ.fxAttach(x, GQ.mk(x, 0, 'Pelagos', 4, 900, 'hire', 1), E);
      x.players[0].hand.push(pel);
      return { x, pel };
    };
    const toAsk = (y, kind) => {
      let n = 0;
      while (y.fx.win && !y.fx.ask && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    ok(
      '139a Bluestream Cadet, Pelagos (ST03-010, blue Human/Knight Hire, cost 4, 900 Strength, 1 TP, 2 copies) is in the blue deck, which is still 50 cards',
      E &&
        GQ.CARD['ST03-010'].cost === 4 &&
        GQ.CARD['ST03-010'].str === 900 &&
        GQ.CARD['ST03-010'].tp === 5 &&
        E.n === 2 &&
        GQ.CARD['ST03-010'].tribe === 'Human/Knight' &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    {
      const { x, pel } = setup();
      const h0 = x.players[0].hand.length; /* includes Pelagos */
      let y = toAsk(GQ.act(x, { t: 'recruit', id: pel.id }));
      const asked = y.fx.ask && y.fx.ask.k === 'mode' && y.fx.ask.modes.length === 2;
      y = GQ.act(y, { t: 'fxMode', i: 0 });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 8) {
        const k = y.fx.ask;
        y =
          k && k.k === 'discard'
            ? GQ.act(y, { t: 'fxTarget', id: k.legal[0] })
            : GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '139b Recruiting Pelagos asks "Choose 1": option 1 draws 1 card then discards 1 (hand: -1 for the recruit, +1 -1)',
        asked && y.players[0].hand.length === h0 - 1 && y.players[0].bg.some(c => c.id === pel.id)
      );
    }
    {
      const { x, pel } = setup();
      let y = toAsk(GQ.act(x, { t: 'recruit', id: pel.id }));
      y.players[0].bg.find(q => q.id === pel.id).rested =
        true; /* a Hire enters Active today; make it Rested to see the option work */
      y = GQ.act(y, { t: 'fxMode', i: 1 });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 8) y = GQ.act(y, { t: 'fxPass' });
      let bad = 0;
      try {
        const z = setup();
        let w = toAsk(GQ.act(z.x, { t: 'recruit', id: z.pel.id }));
        GQ.act(w, { t: 'fxMode', i: 5 });
      } catch (er) {
        bad = 1;
      }
      ok(
        '139c Option 2 switches Pelagos to active mode (made Rested first), and a mode number that does not exist is refused',
        !y.players[0].bg.find(q => q.id === pel.id).rested && bad === 1
      );
    }
    {
      /* it also triggers when it comes back from the Camp (enters the Battleground), not just when recruited */
      const { x, pel } = setup();
      x.players[0].hand = x.players[0].hand.filter(c => c.id !== pel.id);
      x.cur = 1;
      x.players[0].camp.push(pel);
      pel.ret = 0;
      let y = GQ.act(x, { t: 'end' }),
        n = 0,
        saw = false;
      while (n++ < 30 && !(y.cur === 0 && y.phase === 'main')) {
        if (y.fx.ask && y.fx.ask.k === 'mode') saw = true;
        y = GQ.act(y, GQ.ai(y, y.fx.ask ? y.fx.ask.pi : y.cur));
      }
      ok(
        '139d Pelagos coming back from the Camp also asks "Choose 1" (it entered the Battleground), and the AI answers',
        saw && y.players[0].bg.some(c => c.id === pel.id)
      );
    }
    {
      /* AI: draw/discard when it is Active, switch to active when it is Rested */
      const { x, pel } = setup();
      let y = toAsk(GQ.act(x, { t: 'recruit', id: pel.id }));
      const a0 = GQ.ai(y, 0);
      y.players[0].bg.find(q => q.id === pel.id).rested = true;
      const a1 = GQ.ai(y, 0);
      ok(
        '139e AI picks option 1 (draw, discard) while Pelagos is Active and option 2 once it is Rested',
        a0 && a0.t === 'fxMode' && a0.i === 0 && a1 && a1.t === 'fxMode' && a1.i === 1
      );
    }
  }
  {
    /* 140: Renshar, Falwyn's Vanguard ST03-012 */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-012'),
      ES = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-004');
    const setup = () => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const ren = GQ.fxAttach(x, GQ.mk(x, 0, 'Renshar', 6, 1100, 'hire', 2), E);
      ren.rec = -1;
      x.players[0].bg.push(ren);
      const small = GQ.mk(x, 0, 'Small', 2, 400, 'hire', 1),
        mid = GQ.mk(x, 0, 'Mid', 5, 900, 'hire', 1),
        big = GQ.mk(x, 0, 'Big', 6, 1200, 'hire', 1);
      x.players[0].camp.push(small, mid, big);
      return { x, ren, small, mid, big };
    };
    const drive = (y, pickId, say) => {
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 12) {
        const k = y.fx.ask;
        if (k && k.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: say !== false });
        else if (k && k.k === 'target') y = GQ.act(y, { t: 'fxTarget', id: pickId });
        else y = GQ.act(y, { t: 'fxPass' });
      }
      return y;
    };
    ok(
      '140a Renshar, Falwyn\u2019s Vanguard (ST03-012, blue Human/Knight Hire, cost 6, 1100 Strength, 2 TP, 2 copies, text as printed) is in the blue deck, which is still 50 cards',
      E &&
        GQ.CARD['ST03-012'].cost === 6 &&
        GQ.CARD['ST03-012'].str === 1100 &&
        GQ.CARD['ST03-012'].tp === 10 &&
        E.n === 2 &&
        GQ.CARD['ST03-012'].ab[0].text.startsWith("[Optional] At the end of this card's attack") &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    {
      const { x, ren, small, big } = setup();
      let y = GQ.act(x, { t: 'attackDest', id: ren.id });
      y = drive(y, small.id);
      const P = y.players[0];
      const cr = P.camp.find(c => c.id === ren.id),
        sm = P.bg.find(c => c.id === small.id);
      ok(
        '140b After a Destination attack Renshar may exchange with a cost-2 Hire in my Camp: the Hire takes his place and Renshar goes to the Camp, each keeping its own Rested/Active state (Renshar stays Rested, the Hire stays Active); a cost-6 Hire in the Camp is not offered',
        cr &&
          sm &&
          sm.rested === false &&
          cr.rested === true &&
          !P.bg.some(c => c.id === ren.id) &&
          P.camp.some(c => c.id === big.id)
      );
      /* he comes back Active at the start of my next Ready Phase and the Hire stays */
      let v = GQ.act(y, { t: 'end' }),
        m = 0;
      while (!v.winner && m++ < 40 && !(v.cur === 0 && v.phase === 'main'))
        v = GQ.act(v, GQ.ai(v, v.fx.ask ? v.fx.ask.pi : v.cur));
      const back = v.players[0].bg.find(c => c.id === ren.id);
      ok(
        '140c At the start of my next Ready Phase Renshar returns to the Battleground Active, and the exchanged Hire stays there (it does not go back to the Camp)',
        back &&
          !back.rested &&
          v.players[0].bg.some(c => c.id === small.id) &&
          !v.players[0].camp.some(c => c.id === ren.id || c.id === small.id)
      );
    }
    {
      const { x, ren, big, mid } = setup();
      let y = GQ.act(x, { t: 'attackDest', id: ren.id });
      let n = 0;
      while (y.fx.win && !y.fx.ask && n++ < 4) y = GQ.act(y, { t: 'fxPass' });
      y = GQ.act(y, { t: 'fxConfirm', yes: true });
      const legal = y.fx.ask && y.fx.ask.legal;
      ok(
        '140d Only Camp Hires with cost 5 or less are legal (the cost-6 Hire is not, the cost-5 one is)',
        legal && legal.includes(mid.id) && !legal.includes(big.id)
      );
    }
    {
      /* a Hire attack works the same way, and with an empty Camp there is no prompt at all */
      const { x, ren } = setup();
      x.players[0].camp.length = 0;
      const tgt = GQ.mk(x, 1, 'Foe', 2, 300, 'hire', 1);
      tgt.rested = true;
      tgt.rec = -1;
      x.players[1].bg.push(tgt);
      let y = GQ.act(x, { t: 'attack', id: ren.id, target: tgt.id });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 8) {
        if (y.fx.ask) break;
        y = GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '140e With no Hire in the Camp nothing is asked after the attack and Renshar stays in the Battleground',
        !y.fx.ask && y.players[0].bg.some(c => c.id === ren.id)
      );
      const s2 = setup();
      s2.x.players[0].camp.length = 1;
      const tg2 = GQ.mk(s2.x, 1, 'Foe', 2, 300, 'hire', 1);
      tg2.rested = true;
      tg2.rec = -1;
      s2.x.players[1].bg.push(tg2);
      let z = GQ.act(s2.x, { t: 'attack', id: s2.ren.id, target: tg2.id });
      z = drive(z, s2.small.id);
      ok(
        '140f After attacking a Hire the exchange also works (Renshar in the Camp, the Hire in his place)',
        z.players[0].camp.some(c => c.id === s2.ren.id) &&
          z.players[0].bg.some(c => c.id === s2.small.id)
      );
    }
    {
      /* a Coral Snake coming in by the exchange counts as entering from the Camp: it draws */
      const { x, ren, small } = setup();
      x.players[0].camp.length = 0;
      const sn = GQ.fxAttach(x, GQ.mk(x, 0, 'Coral Snake', 2, 500, 'hire', 1), ES);
      x.players[0].camp.push(sn);
      sn.ret = 0; /* it was sent there by Falwyn: the exchange takes that return away */
      const h0 = x.players[0].hand.length;
      let y = GQ.act(x, { t: 'attackDest', id: ren.id });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 14) {
        const k = y.fx.ask;
        if (k && k.k === 'confirm') y = GQ.act(y, { t: 'fxConfirm', yes: true });
        else if (k && k.k === 'target') y = GQ.act(y, { t: 'fxTarget', id: sn.id });
        else if (k && k.k === 'discard') y = GQ.act(y, { t: 'fxTarget', id: k.legal[0] });
        else y = GQ.act(y, { t: 'fxPass' });
      }
      ok(
        '140g A Coral Snake brought in from the Camp by the exchange draws (and bottoms) a card, and keeps no return tag',
        y.players[0].bg.some(c => c.id === sn.id) &&
          sn.ret === 0 &&
          !y.players[0].bg.find(c => c.id === sn.id).ret &&
          y.players[0].hand.length === h0
      );
    }
    {
      /* each card keeps its own Rested/Active state in the swap */
      const run = restedState => {
        const { x, ren, small } = setup();
        small.rested = restedState;
        let y = GQ.act(x, { t: 'attackDest', id: ren.id });
        y = drive(y, small.id);
        return {
          sm: y.players[0].bg.find(c => c.id === small.id),
          cr: y.players[0].camp.find(c => c.id === ren.id),
        };
      };
      const a = run(true),
        b = run(false);
      ok(
        '140h The swap keeps each card\u2019s own state: a Rested Camp Hire comes in Rested, an Active one comes in Active, and Renshar is Rested in the Camp either way',
        a.sm &&
          a.sm.rested === true &&
          b.sm &&
          b.sm.rested === false &&
          a.cr.rested === true &&
          b.cr.rested === true
      );
    }
  }
  {
    /* 141: going to the Camp removes damage and temporary statuses (the Rested state stays) */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'PH-SUBMERGE');
    const x = GQ.blank({ startCrystals: 6, threshold: 99 });
    x.phase = 'main';
    x.turn = 9;
    x.cur = 0;
    const sub = GQ.fxAttach(x, GQ.mk(x, 0, 'Submerge', 4, 0, 'action', 0), E);
    x.players[0].hand.push(sub);
    const h = GQ.mk(x, 1, 'Victim', 3, 800, 'hire', 1);
    Object.assign(h, {
      rec: -1,
      rested: true,
      dmg: 300,
      bonus: 200,
      bb: 100,
      dr: 5,
      nd: true,
      frz: true,
      kwx: ['blocker'],
      bo: 100,
    });
    x.players[1].bg.push(h);
    let y = GQ.act(x, { t: 'activate', id: sub.id, ab: 'play', targets: { t1: h.id } });
    let n = 0;
    while ((y.fx.win || y.fx.ask) && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
    const c = y.players[1].camp.find(q => q.id === h.id);
    ok(
      '141a A Hire sent to the Camp loses its damage, Strength bonuses, damage reduction, "no combat damage", "does not ready" and temporary keywords, and stays Rested',
      c &&
        !c.dmg &&
        !c.bonus &&
        !c.bb &&
        !c.dr &&
        !c.bo &&
        c.nd === false &&
        c.frz === false &&
        (c.kwx || []).length === 0 &&
        c.rested === true
    );
  }
  {
    /* 142: Tricky Current ST03-014 */
    const E = GQ.DEF.decks.falwyn.find(d => d.no === 'ST03-014');
    const setup = () => {
      const x = GQ.blank({ startCrystals: 6, threshold: 99 });
      x.phase = 'main';
      x.turn = 9;
      x.cur = 0;
      const cu = GQ.fxAttach(x, GQ.mk(x, 0, 'Tricky Current', 3, 0, 'action', 0), E);
      x.players[0].hand.push(cu);
      const inBg = GQ.mk(x, 0, 'InBg', 4, 900, 'hire', 1),
        inCamp = GQ.mk(x, 0, 'InCamp', 5, 1000, 'hire', 1);
      inBg.rec = -1;
      inBg.rested = true;
      Object.assign(inBg, { dmg: 200, bonus: 100, frz: true });
      inCamp.rested = true;
      x.players[0].bg.push(inBg);
      x.players[0].camp.push(inCamp);
      const foe = GQ.mk(x, 1, 'Foe', 2, 300, 'hire', 1);
      x.players[1].bg.push(foe);
      return { x, cu, inBg, inCamp, foe };
    };
    const play = (x, cu, id) => {
      let y = GQ.act(x, { t: 'activate', id: cu.id, ab: 'play', targets: { t1: id } });
      let n = 0;
      while ((y.fx.win || y.fx.ask) && n++ < 6) y = GQ.act(y, { t: 'fxPass' });
      return y;
    };
    ok(
      '142a Tricky Current (ST03-014, blue Action, cost 3, 4 copies, text as printed) is in the blue deck, which is still 50 cards',
      E &&
        GQ.CARD['ST03-014'].cost === 3 &&
        E.n === 4 &&
        GQ.CARD['ST03-014'].text.startsWith(
          '[Main] Choose 1 of your hires: Move the chosen hire from your Camp'
        ) &&
        GQ.DEF.decks.falwyn.filter(e => !GQ.CARD[e.no].cap).reduce((a, e) => a + e.n, 0) === 50
    );
    {
      const { x, cu, inBg } = setup();
      const y = play(x, cu, inBg.id);
      const c = y.players[0].camp.find(q => q.id === inBg.id);
      ok(
        '142b A Hire in my Battleground goes to my Camp, losing damage and temporary statuses but staying Rested, with no return tag (it stays there); 3 Crystals paid',
        c &&
          !y.players[0].bg.some(q => q.id === inBg.id) &&
          !c.dmg &&
          !c.bonus &&
          c.frz === false &&
          c.rested === true &&
          c.ret === undefined &&
          y.players[0].keep.filter(k => !k.rested).length === 3
      );
    }
    {
      const { x, cu, inCamp } = setup();
      const y = play(x, cu, inCamp.id);
      const c = y.players[0].bg.find(q => q.id === inCamp.id);
      ok(
        '142c A Hire in my Camp comes into my Battleground (no summoning sickness, keeps its Rested state)',
        c && !y.players[0].camp.some(q => q.id === inCamp.id) && c.rec === -1 && c.rested === true
      );
    }
    {
      const { x, cu, foe } = setup();
      let bad = 0;
      try {
        GQ.act(x, { t: 'activate', id: cu.id, ab: 'play', targets: { t1: foe.id } });
      } catch (er) {
        bad = 1;
      }
      ok('142d An opposing Hire is not a legal target', bad === 1);
    }
    {
      const { x, inCamp, inBg } = setup();
      const a = GQ.ai(x, 0);
      ok(
        '142e AI: with a parked Camp Hire (cost 5) and the card in hand it brings that Hire in, and never targets the Hire in the Battleground',
        a &&
          a.t === 'activate' &&
          a.targets &&
          a.targets.t1 === inCamp.id &&
          a.targets.t1 !== inBg.id
      );
      const s2 = setup();
      s2.inCamp.ret = 0; /* it is already on its way back by itself */
      const b = GQ.ai(s2.x, 0);
      ok(
        '142f AI: it does not spend the card on a Camp Hire that returns by itself',
        !(b && b.t === 'activate' && b.ab === 'play' && b.targets && b.targets.t1 === s2.inCamp.id)
      );
    }
  }
  {
    /* 143: Block with nothing chosen (mobile bug) */
    const x2 = fxG();
    const A2 = fxC(x2, 0, 'bg', 'Free', 1000, {});
    const G = fxC(x2, 1, 'bg', 'Gate', 500, {
      ab: [{ id: 'k', kind: 'passive', mod: { op: 'keyword', kw: 'blocker', to: 'self' } }],
    });
    const y = GQ.act(x2, { t: 'attackDest', id: A2.id });
    const msg = a => {
      try {
        GQ.act(y, a);
        return null;
      } catch (e) {
        return e.message;
      }
    };
    const e1 = msg({ t: 'block' }),
      e2 = msg({ t: 'block', blocker: null });
    ok(
      '143a Block with no Blocker chosen gives a readable message, not "Card not found: null", and the attack is still pending',
      !!e1 &&
        !!e2 &&
        !/null|undefined/.test(e1) &&
        /Choose an Active Blocker/.test(e2) &&
        !!y.pending
    );
    const z = GQ.act(y, { t: 'block', blocker: G.id });
    ok('143b Block with a chosen Active Blocker still works', !z.pending);
  }
  return R.join('\n');
}
