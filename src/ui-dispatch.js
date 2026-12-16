// D() AND CARD LABELS. D(action) is the single entry point from the screen into the rules engine.

// D(action) = THE ONLY WAY a human or AI move reaches the game. It saves an Undo copy, runs GQ.act,
// records the animation, sends the move to an online friend, and redraws. An illegal move shows its
// reason as a message instead. Refused while an online friend is away.
function D(a) {
  ui.aiStop = false;
  if (ui.net && !NET.on) return; // an online game does not start until both players are in
  if (relayAway()) {
    ui.msg =
      NET.away && relayUp()
        ? 'Your friend is away. Waiting for them to come back…'
        : 'Reconnecting… try again in a moment.';
    ui.err = true;
    return render();
  }
  if (
    a.t === 'recruit' &&
    !a.drop &&
    S.cfg.bgCap > 0 &&
    S.players[S.cur].bg.filter(h => h.type === 'hire').length >= S.cfg.bgCap &&
    S.players[S.cur].bg.some(h => h.type === 'hire' && !h.cap) &&
    !isAI(S.cur)
  ) {
    ui.mode = 'drop';
    ui.dropFor = a.id;
    ui.sel = null;
    ui.menu = null;
    ui.msg = '';
    ui.err = false;
    return render();
  }
  try {
    const n = GQ.act(S, a),
      B = S;
    hist.push(JSON.stringify(S));
    S = n;
    if (NET.on) {
      NET.n++;
      netSend({ k: 'act', a, L: S.log.length });
      netSave();
    }
    fxNote(a, B);
    ui.mode = null;
    ui.msg = '';
    ui.err = false;
    if (
      [
        'attack',
        'attackDest',
        'activate',
        'capAbility',
        'recruit',
        'action',
        'charge',
        'descend',
        'block',
        'decline',
        'end',
      ].includes(a.t)
    ) {
      ui.sel = null;
      ui.menu = null;
    }
  } catch (e) {
    ui.msg = e.message;
    ui.err = true;
  }
  render();
}
// Display names of the zones.
const ZN = {
  hand: 'hand',
  bg: 'Battleground',
  camp: 'Camp',
  discard: 'Wayside',
  keep: 'Crystal Keep',
  cap: 'Captain zone',
};
// Screen-reader label for a card ('Lava Bat, cost 2, Strength 400, rested ...').
function cardLabel(c, key) {
  const p = S.players[c.o].name,
    st = GQ.st(c),
    hire = c.type === 'hire';
  if (key === 'keep')
    return (
      p +
      ' Crystal Keep: ' +
      (c.type === 'crystal' ? 'Crystal' : c.name) +
      ', ' +
      (c.rested ? 'Rested' : 'Active')
    );
  if (key === 'cap')
    return (
      p +
      ' Captain ' +
      capNm(c) +
      ', ' +
      (S.players[c.o].locked ? 'locked, can no longer Descend' : 'ready') +
      (c.used ? ', ability used this turn' : '') +
      '. Ability: ' +
      capText(c, false) +
      '. Descend costs ' +
      c.dc +
      ' Crystals'
    );
  return (
    c.name +
    ', ' +
    p +
    ', cost ' +
    c.cost +
    (hire
      ? ', Strength ' +
        (st - c.dmg) +
        ' of ' +
        st +
        ', ' +
        c.tp +
        ' TP' +
        (c.armor ? ', Armor ' + c.armor : '')
      : c.text
        ? ', ' + c.text
        : ', Action: destroy one opposing Hire') +
    (key === 'bg'
      ? ', ' +
        (c.rested ? 'Rested' : 'Active') +
        (c.att ? ', attacked this turn' : '') +
        (S.cfg.summoningSickness && c.rec === S.turn && c.o === S.cur ? ', summoning sick' : '')
      : '') +
    (GQ.hasKw(c, 'blocker') ? ', Blocker' : '') +
    ((c.kw || []).filter(k => k !== 'blocker').length
      ? ', keywords ' + c.kw.filter(k => k !== 'blocker').join(' ')
      : '') +
    abText(c) +
    ', in ' +
    (ZN[key] || key)
  );
}
// The card's ability text, for labels.
const abText = c => {
  const a = GQ.abilities(c)
    .filter(x => x.text)
    .map(x => x.text);
  return a.length ? '. Abilities: ' + a.join('; ') : '';
};
// The attributes that make a card focusable and clickable (keyboard and screen readers).
const A = (c, key) =>
  `tabindex="0" role="button" aria-pressed="${ui.sel === c.id}" aria-label="${esc(cardLabel(c, key))}" data-id="${c.id}"`;
// The Captain's current name (front or Descended side).
const capNm = c => (c.flipped ? c.bn || c.cn : c.fn || c.cn);
// The Captain's current rules text (front or Descended side).
const capText = (c, back) =>
  (back ? c.btx : c.ftx) ||
  (c.fx === 'ward'
    ? 'Rest one of your Active cost-2 Hires: Rest one opposing Active Hire' +
      (back ? '. It also deals no damage this turn' : '')
    : 'Tap 1 Crystal: one of your Hires gets +' +
      (back ? c.b2 : c.b1) +
      ' Strength until end of turn');
