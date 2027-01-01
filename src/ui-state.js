// SHARED UI STATE: the three globals (S, hist, ui) and small helpers used by every other UI file.
// Loaded after engine.js, before everything else in the UI.

/* ================= UI ================= */
// Safe localStorage wrapper (get / set). Never throws, so private-browsing mode cannot break the page.
const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem(k);
      return v === null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  },
};
// THE THREE GLOBALS the whole UI reads:
//   S    = the current game state (from GQ.newGame / GQ.act; never edited directly)
//   hist = earlier states, for Undo
//   ui   = everything that is screen-only: selection, open dialogs, speed, saved preferences, setup form
let S = GQ.newGame(),
  hist = [],
  ui = {
    capFlip: [false, false],
    pvx: 0,
    sel: null,
    mode: null,
    msg: '',
    err: false,
    tests: '',
    start: true,
    view: 'home',
    cardFilter: 'all',
    cardQ: '',
    cardOpen: null,
    fac: 'red',
    first: true,
    aiStop: false,
    paused: false,
    speed: LS.get('gq.speed', 'normal'),
    fs: LS.get('gq.fs', 16),
    cs: LS.get('gq.cs', 1),
    hc: LS.get('gq.hc', false),
    swp: (pref => [pref, pref])(swPref()), // Swift prompt, per seat: [seat 0, seat 1], each 'auto' | 'on' | 'off'
    swHold: false, // Shift held: prompt at every chance, like holding the button in Master Duel
    drawer: false,
    pile: null,
    tab: 'log',
    debug: false,
    winDismissed: false,
    cc: false, // the Concede button has been pressed once and is waiting for a second press
    winShown: false,
    setup: {
      mode: 'manual',
      seat: 'ai1',
      th: GQ.DEF.threshold,
      sc: GQ.DEF.tpScale,
      en: true,
      mu: true, // opening mulligan on
      dm: GQ.DEF.destMax,
      pt: GQ.DEF.p2Treasure,
      bc: GQ.DEF.bgCap,
      cry: 0,
      lv: 'smart',
      ss: true,
      as: GQ.DEF.atkSafe,
      ft: GQ.DEF.flatTp,
      ir: GQ.DEF.instRecover,
      bd: GQ.DEF.breachDraw,
      d0: 'mordanis',
      d1: 'mordanis',
    },
    focusSel: '#su-first',
  };
// $(id) = getElementById. esc(text) = HTML-escape; use it on anything that goes into innerHTML.
const $ = id => document.getElementById(id),
  esc = t =>
    String(t).replace(
      /[&<>"]/g,
      c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
    );
// Is seat i played by the computer (or by the remote friend)? anyAI = is either seat?
const isAI = i => !!(S.ai && S.ai.seats && S.ai.seats[i]),
  anyAI = () => isAI(0) || isAI(1);
// GQ.find that returns null instead of throwing when the card is gone.
const safeFind = id => {
  try {
    return GQ.find(S, id);
  } catch (e) {
    return null;
  }
};
/* Layout: Auto = phone-sized portrait screens get the mobile layout; Menu > Display can force Desktop or Mobile */
// Phone layout or desktop layout? Auto picks by screen size; Menu > Display can force either.
function isMobile() {
  const m = LS.get('gq.layout', 'auto');
  if (m === 'mobile') return true;
  if (m === 'desktop') return false;
  return (
    innerWidth <= 700 ||
    (matchMedia('(pointer:coarse)').matches && innerWidth <= 900 && innerHeight > innerWidth)
  );
}
// Switches the page between the phone and desktop layout. Returns true if it changed.
function applyLayout() {
  const m = isMobile(),
    b = document.body;
  if (b.classList.contains('mob') === m) return false;
  b.classList.toggle('mob', m);
  return true;
}
// The small 'inspect' eye icon shown on phone cards.
const ICON_EYE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></g></svg>';
// The inspect (eye) button on a card; phone layout only, where there is no hover preview.
const INSP = c =>
  document.body.classList.contains('mob')
    ? `<button type="button" class="sq lbl" data-insp="${c.id}" aria-label="Inspect ${esc(c.cap ? c.fn || c.cn : c.name)}">${ICON_EYE}<span>Inspect</span></button>`
    : '';
// Applies saved display preferences (text size, card size, high contrast, layout).
function applyPrefs() {
  applyLayout();
  const r = document.documentElement;
  r.style.fontSize = ui.fs + 'px';
  r.setAttribute('data-contrast', ui.hc ? 'high' : 'normal');
  r.style.setProperty('--cs', ui.cs);
}

// ' (AI)' suffix for names of computer players; empty for a remote human friend.
// Which seat the person at this screen plays, or null when nobody does (AI vs AI).
// Online it is your own seat; against the AI it is the human seat; hotseat it is whoever's turn it is.
const localSeat = () =>
  NET.on ? NET.me : !anyAI() ? S.cur : isAI(0) && isAI(1) ? null : isAI(0) ? 1 : 0;
// Swift prompt switches: which seats have their own switch on this screen (hotseat: both players, each for themselves; against the computer or online: just yours).
const swpSeats = () => (NET.on || anyAI() ? [localSeat() === null ? 0 : localSeat()] : [0, 1]);
// The saved Swift prompt setting. Before 1 January it was a plain on/off: on became 'on', off became 'off'; the new default is 'auto'.
function swPref() {
  const v = LS.get('gq.swp', 'auto');
  return v === true ? 'on' : v === false ? 'off' : v === 'on' || v === 'off' ? v : 'auto';
}
// Will this seat be asked right now? 'on' = every chance to respond; 'off' = never; 'auto' (default, like Master Duel) = when responding to what the opponent just did.
// Holding Shift asks at every chance, whatever the switch says.
const swAsk = seat =>
  ui.swHold ? true : ui.swp[seat] === 'on' ? true : ui.swp[seat] === 'off' ? false : seat !== S.cur;
const AIT = () => (S.ai && S.ai.lvl === 'remote' ? '' : ' (AI)');

// The makeover: on by default; Menu > Display > New look switches back to the classic look (the makeover CSS only applies under body.mk).
const lookNew = () => LS.get('gq.look', 'new') !== 'classic';
document.body.classList.toggle('mk', lookNew());
