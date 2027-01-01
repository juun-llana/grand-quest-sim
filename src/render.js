// THE MAIN DRAW FUNCTION (render) and the dialogs and computer-player driver around it.
// Needs: all other UI files. Everything the player sees is rebuilt here from S and ui.

// Moves the phone action bar (End turn, etc.) to sit just above the hand.
function placeBar() {
  const ab = $('actbar'),
    t = document.querySelector('.side.me .hand');
  if (ab && t) {
    ab.style.bottom = Math.max(8, innerHeight - t.getBoundingClientRect().top + 6) + 'px';
  }
}
['gesturestart', 'gesturechange', 'gestureend'].forEach(t =>
  document.addEventListener(
    t,
    e => {
      if (document.body.classList.contains('mob')) e.preventDefault();
    },
    { passive: false }
  )
);
document.addEventListener(
  'touchmove',
  e => {
    if (e.touches.length > 1 && document.body.classList.contains('mob')) e.preventDefault();
  },
  { passive: false }
);
// Sets --vh, the real visible height, so the phone layout fits under Safari's bars.
// Ignored while pinch-zoomed so zooming never moves the layout.
function setVh() {
  const v = window.visualViewport;
  if (v && v.scale > 1.02) return;
  const h = (v && v.height) || innerHeight;
  document.documentElement.style.setProperty('--vh', Math.round(h) + 'px');
  document.documentElement.style.setProperty(
    '--bp',
    (window.top === window && /iPhone|iPad|iPod/.test(navigator.userAgent) && !navigator.standalone
      ? 152
      : window.top === window
        ? 44
        : 16) + 'px'
  );
  if (scrollY && !document.body.classList.contains('landv')) scrollTo(0, 0);
}
setVh();
addEventListener('orientationchange', () =>
  setTimeout(() => {
    setVh();
    fit && document.body.classList.contains('mob') && fit();
  }, 250)
);
if (window.visualViewport) {
  const vz = () => {
    setVh();
    if (document.body.classList.contains('mob') && !document.body.classList.contains('landv'))
      fit();
  };
  visualViewport.addEventListener('resize', () => {
    vz();
    setTimeout(vz, 350);
  });
  visualViewport.addEventListener('scroll', () => {
    if (
      !document.body.classList.contains('landv') &&
      visualViewport.scale <= 1.02 &&
      (visualViewport.offsetTop || visualViewport.offsetLeft || scrollY || scrollX)
    )
      scrollTo(0, 0);
  });
}
addEventListener('resize', () => {
  setVh();
  if (document.body.classList.contains('landv')) return;
  if (applyLayout()) return render();
  placeBar();
  placeMenu();
  arrowDraw();
  if (document.body.classList.contains('mob')) fit();
});
// REDRAW THE WHOLE SCREEN from S and ui. Call it after anything changes. It rebuilds the board HTML,
// restores focus, runs the animations (fx.js), auto-passes Effect Windows when Swift prompt is off,
// and lets the AI take its turn.
// One Swift prompt switch for seat sd (in hotseat there are two, each labelled with its player)
function swBtn(sd, k, all) {
  const m = ui.swp[sd],
    who = all.length > 1 ? esc(S.players[sd].name) + ': ' : '',
    tip = {
      auto: 'Auto. You are asked when you can respond to what your opponent does (an attack, a Hire, an effect). Hold Shift to be asked at every chance. Tap to change.',
      off: 'Off. You are not asked, so you cannot use Swift effects or Counter Attacks. Tap to change.',
      on: 'On. You are asked at every chance to use a Swift effect or Counter Attack, on your own turn too. Tap to change.',
    }[m],
    word = { auto: 'Auto', off: 'Off', on: 'On' }[m];
  return `<button type="button" class="swt ${m}" data-g="swp" data-seat="${sd}" aria-label="${who}Swift prompt: ${word}. Tap to change." title="${who}Swift prompt: ${tip}"><i class="swk"></i><span>${all.length > 1 ? esc(S.players[sd].name) + ' ' : ''}Swift<span class="swl"> prompt</span> <b class="sws">${word}</b></span></button>`;
}
function render() {
  document.body.classList.toggle('landv', ui.view !== 'game');
  if (ui.view !== 'game') return landingRender();
  fxSnap();
  sfxSync();
  PLAYSET = new Set();
  try {
    if (!ui.start)
      [0, 1].forEach(pi => {
        if (!isAI(pi)) GQ.legalResp(S, pi).forEach(r => PLAYSET.add(r.id));
      });
  } catch (e) {}
  /* Swift: whenever a human player holds priority in an Effect Window and can activate something, remember who and which cards (shown by the top notice and a highlight) */
  WINSET = new Set();
  WINACT = null;
  try {
    if (!ui.start && S.winner === null && S.fx.win && !S.fx.ask) {
      const a = GQ.actor(S);
      if (!isAI(a)) {
        const L = GQ.legalResp(S, a);
        if (L.length) {
          WINACT = a;
          L.forEach(r => WINSET.add(r.id));
        }
      }
    }
  } catch (e) {}
  /* Swift prompt switch off: a window where you could respond is passed for you straight away (no notice, no stop) */
  if (WINACT !== null && !swAsk(WINACT)) {
    WINSET = new Set();
    WINACT = null;
    if (!ui.mode && !ui.swQ && !relayAway()) {
      ui.swQ = true;
      setTimeout(() => {
        ui.swQ = false;
        try {
          if (!ui.start && !ui.mode && S.winner === null && S.fx.win && !S.fx.ask) {
            const a = GQ.actor(S);
            if (!swAsk(a) && !isAI(a) && GQ.legalResp(S, a).length) D({ t: 'fxPass' });
          }
        } catch (e) {}
      }, 0);
    }
  }
  ui.fxLegal = null;
  try {
    if (ui.mode === 'drop' && ui.dropFor)
      ui.fxLegal = S.players[S.cur].bg.filter(h => h.type === 'hire' && !h.cap).map(h => h.id);
    else if (S.fx.ask && ['target', 'discard'].includes(S.fx.ask.k)) ui.fxLegal = S.fx.ask.legal;
    else if (ui.mode === 'fxa' && ui.fxa) {
      const k = ui.fxa,
        f = GQ.tryFind(S, k.id),
        ab = GQ.abilities(f.c).find(x => x.id === k.ab);
      ui.fxLegal = GQ.legalIds(S, f.pi, k.id, ab.targets[k.slots[k.i]], k.tg);
    }
  } catch (e) {
    ui.fxLegal = null;
  }
  const fk = focusKey(document.activeElement),
    tx = ($('io') || {}).value,
    tk = ($('dk') || {}).value;
  const cfm = !!(S.fx.ask && S.fx.ask.k === 'confirm' && !isAI(S.fx.ask.pi));
  const mdl = !!(S.fx.ask && S.fx.ask.k === 'mode' && !isAI(S.fx.ask.pi));
  const mullBox =
      S.phase === 'mull' &&
      S.winner === null &&
      !ui.start &&
      !ui.net &&
      !isAI(S.cur) &&
      (!NET.on || S.cur === NET.me) &&
      !fxDealing(),
    win = S.winner !== null && !ui.winDismissed && !ui.start,
    steps = ['Ready', 'Draw', 'Main', 'End'],
    si = S.phase === 'draw' ? 1 : 2;
  if (S.winner === null) {
    ui.winDismissed = false;
    ui.winShown = false;
  }
  const humanOnly = anyAI() && !(isAI(0) && isAI(1)),
    bot = humanOnly ? (isAI(0) ? 1 : 0) : 0,
    top = 1 - bot;
  const canEnd =
    S.winner === null && S.phase === 'main' && !S.pending && !S.fx.win && !S.fx.ask && !isAI(S.cur);
  const turn =
    S.winner !== null
      ? esc(S.players[S.cur].name) + ' — game over'
      : S.phase === 'mull'
        ? 'Opening hands'
        : S.players[S.cur].name === 'You'
          ? 'Your turn'
          : esc(S.players[S.cur].name) + (isAI(S.cur) ? AIT() : '') + "'s turn";
  const tl = tools(),
    hasBtn = /<button/.test(tl),
    ctx = (ui.mode && ui.mode !== 'attack') || S.fx.ask || S.fx.win || S.pending,
    sayT = ui.msg ? esc(ui.msg) : ctx ? esc(hint()) : '';
  const bar =
    hasBtn || (ui.msg && ui.err)
      ? `<div id="actbar" class="${ui.err ? 'err' : ''}" role="region" aria-label="Actions">${sayT && (ui.err || ctx) ? `<div class="say" role="status">${sayT}</div>` : ''}${hasBtn ? `<div class="acts">${tl}</div>` : ''}</div>`
      : '';
  const mstat =
    !hasBtn && tl
      ? `<span class="mstat" role="status">${tl}</span>`
      : ui.msg && !ui.err && !ctx
        ? `<span class="mstat" role="status" title="${esc(ui.msg)}">${esc(ui.msg)}</span>`
        : '';
  $('app').innerHTML = `<div id="main" ${ui.start || ui.net || win || mullBox ? 'inert' : ''}>
  <main id="board" tabindex="-1">${side(top, 'opp')}
   <div class="mid"><div class="mctl" role="toolbar" aria-label="Game controls"><button data-g="drawer" id="dtog" aria-expanded="${!!ui.drawer}" aria-controls="drawer">☰ Menu</button><button data-g="undo" ${hist.length ? '' : 'disabled'} aria-label="Undo">↶</button><button data-g="new" aria-label="New game">＋ New</button>${S.winner === null && localSeat() !== null ? `<button type="button" data-g="concede" class="${ui.cc ? 'danger' : ''}" aria-label="${ui.cc ? 'Press again to concede the game' : 'Concede the game'}">${ui.cc ? 'Sure?' : 'Concede'}</button>` : ''}${swpSeats().map(swBtn).join('')}</div>
    <div class="mc"><span class="banner" role="status" aria-live="polite">${turn}</span><span class="tn">T${S.turn}</span><ol class="steps" aria-label="Turn phases">${steps.map((t, k) => `<li ${S.winner === null && S.phase !== 'mull' && k === si ? 'aria-current="step"' : ''}>${t}</li>`).join('')}</ol>${canEnd ? '<button class="pri end" data-do="end">End turn</button>' : ''}</div>
    <div class="mr">${mstat}${fxPanel() ? `<div class="fxp" role="region" aria-label="Effect Stack" aria-live="polite">${fxPanel()}</div>` : ''}${anyAI() && !ui.start ? `<button data-g="pause" aria-pressed="${ui.paused}">${ui.paused ? '▶ Resume' : '⏸ Pause AI'}</button><button data-g="step">Step</button>` : ''}</div></div>
   ${side(bot, 'me')}</main>${bar}${menuHtml()}${swiftOn() ? swiftNote() : ''}</div>
  ${ui.start ? setupDlg() : ''}${ui.net ? netDlg() : ''}${win ? winDlg() : ''}${mullBox ? mullDlg() : ''}${cfm ? confirmDlg() : ''}${mdl ? modeDlg() : ''}${stackWin()}${pileDlg()}${drawerHtml()}`;
  placeBar();
  fit();
  placeMenu();
  arrowSync();
  fxAfter();
  destFx();
  if (!swiftOn()) ui.swPick = false;
  ui.swShown = swiftOn() && !ui.swPick;
  /* Inspect belongs to the card it was pressed on: once that card is no longer the selected one (tapped away, another card tapped, selection cleared), forget it so tapping the card again does not open the preview by itself */
  if (ui.insp && ui.insp !== ui.sel) ui.insp = null;
  /* phones have no hover: the preview opens for a selected card that has no action menu, or when Inspect is pressed */
  if (document.body.classList.contains('mob')) {
    if (ui.insp && ui.insp === ui.sel && !ui.start) showPv(ui.insp, innerWidth);
    else if (
      ui.sel &&
      !ui.mode &&
      !ui.start &&
      !ui.drawer &&
      ui.pile == null &&
      !S.fx.ask &&
      !menuTarget()
    )
      showPv(ui.sel, innerWidth);
    else if ($('pv').classList.contains('cap') && !document.body.classList.contains('mob')) {
      const b = $('pv').querySelector('[data-cid]'); // keep the Captain preview (and its Flip button) up
      if (b) showPv(b.dataset.cid, ui.pvx);
    } else hidePv();
  }
  if (tx) $('io').value = tx;
  if (tk && $('dk')) $('dk').value = tk;
  if (cfm && !ui.cfmShown) {
    ui.cfmShown = true;
    ui.focusSel = '[data-fxc="1"]';
  }
  if (!cfm) ui.cfmShown = false;
  if (mullBox && !ui.mullShown) {
    ui.mullShown = true;
    ui.focusSel = '#mull [data-take="0"]';
  }
  if (!mullBox) ui.mullShown = false;
  if (win && !ui.winShown) {
    ui.winShown = true;
    ui.focusSel = '[data-g="rematch"]';
  }
  const t = ui.focusSel || fk;
  ui.focusSel = null;
  if (t) {
    const el = document.querySelector(t);
    if (el && el !== document.activeElement)
      try {
        el.focus({ preventScroll: true });
      } catch (e) {}
  }
  if (ui.msg && ui.msg !== ui.lastMsg) {
    $(ui.err ? 'alert' : 'live').textContent = ui.msg;
    ui.lastMsg = ui.msg;
  }
  clearTimeout(ui.t);
  if (!ui.start && !ui.aiStop && !ui.paused && aiMaybe()) {
    if (ui.speed === 'instant') {
      if (aiNext()) ui.t = setTimeout(aiRunInstant, 0);
    } else {
      /* the computer starts thinking now (in the worker) while the animations play, and moves when they are done */
      const s0 = S;
      aiAsk(s0);
      ui.t = setTimeout(
        () => aiTick(s0, false),
        Math.max(
          { slow: 900, normal: 450, fast: 120 }[ui.speed],
          FXQ.until - performance.now() + 60
        )
      );
    }
  }
}
// The bar shown while choosing targets for an ability.
function fxaBar() {
  const k = ui.fxa,
    f = k && GQ.tryFind(S, k.id),
    ab = f && GQ.abilities(f.c).find(x => x.id === k.ab),
    sp = ab && ab.targets[k.slots[k.i]];
  return (
    `<b>Choose a highlighted target for ${esc(f ? f.c.name : 'the effect')}${sp && sp.opt ? ' (up to 1)' : ''}.</b> ` +
    (sp && sp.opt ? '<button class="pri" data-fxskip="1">Choose no target</button> ' : '') +
    '<button data-mode="">Cancel (Esc)</button>'
  );
}
// The Effect Window buttons (Pass, ability choices) for player pi.
function fxTools(pi) {
  const fx = S.fx,
    nm = esc(S.players[pi].name);
  let h = '';
  if (ui.mode === 'fxa' && ui.fxa && !fx.ask) return fxaBar();
  if (fx.ask && fx.ask.k === 'order') {
    ui.ord = ui.ord || [];
    h +=
      `<b>${nm}: simultaneous triggers. Click them in the order they should resolve (first click resolves first):</b> ` +
      fx.ask.items
        .filter(i => !ui.ord.includes(i.tid))
        .map(i => `<button class="pri" data-fxo="${i.tid}">${esc(i.name)}</button>`)
        .join(' ') +
      (ui.ord.length ? ' <i>chosen: ' + ui.ord.length + '</i>' : '');
  } else if (fx.ask && fx.ask.k === 'confirm')
    h += `<b>${nm}: answer the Activate effect? prompt.</b>`;
  else if (fx.ask && fx.ask.k === 'mode')
    h += `<b>${nm}: ${esc(fx.ask.name)}: choose 1 of the options.</b>`;
  else if (fx.ask && fx.ask.k === 'discard')
    h += `<b>${nm}: ${esc(fx.ask.name)}: choose 1 card in your hand to ${fx.ask.bottom ? 'put on the bottom of your deck' : 'discard'} (highlighted).</b>`;
  else if (fx.ask)
    h +=
      `<b>${nm}: choose a target for ${esc(fx.ask.name)} (highlighted cards).</b>` +
      (fx.ask.optional
        ? ` <button type="button" data-do="fxdecline">Choose no target</button>`
        : '');
  else {
    const w = fx.win;
    h += `<b>${nm} has priority</b> (consecutive passes ${w.passes} of 2; ${fx.stack.length} on the stack). `;
    h += `<button class="pri" data-fxp="1">Pass</button>`;
  }
  return h;
}
/* The stack window: a small panel at the edge of the screen that shows the Effect Stack (top resolves first) and, under it, the effects that have just resolved in the order they resolved. It appears while effects are in play and disappears 2 seconds after the last one resolves. */
function stkTrack() {
  const n = S.log.length;
  if (ui.stkG !== S.gid || ui.stkI > n) {
    ui.stkG = S.gid;
    ui.stkI = n;
    ui.stkRes = [];
    ui.stkN = 0;
  }
  for (let i = ui.stkI; i < n; i++) {
    const m = /\[resolve\] (.*)$/.exec(S.log[i]);
    if (!m) continue;
    const k = m[1].indexOf(': ');
    ui.stkRes.push({
      n: ++ui.stkN,
      name: k < 0 ? m[1] : m[1].slice(0, k),
      txt: k < 0 ? '' : m[1].slice(k + 2),
    });
    ui.stkAt = performance.now();
  }
  ui.stkI = n;
  if (ui.stkRes.length > 8) ui.stkRes = ui.stkRes.slice(-8);
}
// True when the stack window is expanded (open by default on a computer, collapsed on a phone).
const stkOpen = () =>
  ui.stkOpen === undefined ? !document.body.classList.contains('mob') : ui.stkOpen;
const STK_LINGER = 2000; // ms the panel stays after the last effect resolves
function stackWin() {
  stkTrack();
  const fx = S.fx,
    live = fx.on && (fx.stack.length || fx.trig.length || fx.ask),
    recent = ui.stkRes.length && performance.now() - (ui.stkAt || 0) < STK_LINGER;
  if (!live && !recent) {
    if (ui.stkRes.length && !live) {
      ui.stkRes = [];
      ui.stkN = 0;
    }
    return '';
  }
  if (!live) {
    clearTimeout(ui.stkT);
    ui.stkT = setTimeout(render, STK_LINGER + 100 - (performance.now() - ui.stkAt));
  }
  const open = stkOpen(),
    cnt = fx.stack.length,
    head = `<button type="button" class="stkh" data-g="stk" aria-expanded="${open}" aria-controls="stkb"><b>Stack</b><span class="stkc">${cnt}</span><i aria-hidden="true">${open ? '▸' : '◂'}</i></button>`;
  const top = fx.stack
    .slice()
    .reverse()
    .map(
      (e, i) =>
        `<li class="${i === 0 ? 'next' : ''}"><b>${esc(e.name)}</b>${e.kind === 'trigger' ? ' <em>trigger</em>' : ''}${e.txt ? `<span>${esc(e.txt)}</span>` : ''}<i class="c${e.ctrl}">${esc(S.players[e.ctrl].name)}</i></li>`
    )
    .join('');
  const done = ui.stkRes
    .slice()
    .reverse()
    .map(r => `<li><b>${r.n}. ${esc(r.name)}</b>${r.txt ? `<span>${esc(r.txt)}</span>` : ''}</li>`)
    .join('');
  const note = fx.trig.length
    ? `<p>${fx.trig.length} trigger${fx.trig.length > 1 ? 's' : ''} waiting to be placed</p>`
    : fx.ask
      ? `<p>Waiting for ${esc(S.players[fx.ask.pi].name)} to choose</p>`
      : '';
  return `<aside id="stk" class="${open ? 'open' : 'min'}" aria-label="Effect stack">${head}${
    open
      ? `<div id="stkb"><h4>Waiting (top resolves first)</h4>${top ? `<ol class="stkl">${top}</ol>` : '<p>Empty</p>'}${note}${done ? `<h4>Resolved (newest first)</h4><ol class="stkr">${done}</ol>` : ''}</div>`
      : ''
  }</aside>`;
}
// The Effect Stack panel: what is waiting to resolve.
function fxPanel() {
  const fx = S.fx;
  if (!fx.stack.length && !fx.win && !fx.ask && !fx.trig.length) return '';
  return `<b>Effect Stack</b> (top resolves first)${
    fx.stack.length
      ? `<ol reversed>${fx.stack
          .slice()
          .reverse()
          .map(
            e =>
              `<li>${esc(e.name)}${e.txt ? ': ' + esc(e.txt) : ''} <i>(${esc(S.players[e.ctrl].name)}${e.kind === 'trigger' ? ', trigger' : ''})</i></li>`
          )
          .join('')}</ol>`
      : ' <i>empty</i>'
  }${fx.trig.length ? ' · ' + fx.trig.length + ' trigger(s) waiting to be placed' : ''}${fx.win ? ' · window: ' + esc(fx.win.reason) : ''}`;
}
// The row of action buttons under the board (changes with the phase and who is to move).
function tools() {
  const cur = S.cur;
  if (S.winner !== null)
    return `<b>Game over.</b> <button class="pri" data-g="rematch">${rematchLabel()}</button> <button data-g="dllog">Download log</button> <button data-g="cplog">Copy log</button>`;
  if (S.phase === 'mull') {
    // Opening mulligan: the deciding player sees their hand on the board and chooses.
    const who = S.players[S.cur].name;
    return isAI(S.cur)
      ? `<b>Opening hand:</b> ${esc(who)} is deciding…`
      : `<b>Opening hand${anyAI() ? '' : ' of ' + esc(who)}:</b> keep it, or shuffle it back and draw ${S.cfg.handSize} new cards (once per game). <button class="pri" data-g="mull" data-take="0"${fxDealing() ? ' disabled' : ''}>Keep</button><button data-g="mull" data-take="1"${fxDealing() ? ' disabled' : ''}>Mulligan</button>`;
  }
  if (S.fx.win && !S.fx.ask && swiftOn())
    return ''; /* the top "Activate an effect?" notice already asks */
  if (S.fx.ask || S.fx.win) {
    const a = GQ.actor(S);
    return isAI(a)
      ? ui.aiStop
        ? 'AI stopped (see message).'
        : ui.paused
          ? 'AI paused. Use Step or Resume.'
          : esc(S.players[a].name) + AIT() + ' is responding in the Effect Window…'
      : fxTools(a);
  }
  const bp = !!S.pending,
    defAI = isAI(1 - cur),
    curAI = isAI(cur);
  if (curAI && !(bp && !defAI))
    return ui.aiStop
      ? 'AI stopped (see message). Undo or use manual edits.'
      : ui.paused
        ? 'AI paused. Use Step or Resume.'
        : esc(S.players[cur].name) + AIT() + ' is playing…';
  if (bp && defAI) return esc(S.players[1 - cur].name) + AIT() + ' is deciding whether to block…';
  let h = '',
    f = ui.sel ? safeFind(ui.sel) : null;
  const B = (t, x) => `<button class="pri" data-do="${t}" ${x || ''}>`;
  if (bp) {
    const can = S.players[1 - cur].bg.filter(
        c => GQ.hasKw(c, 'blocker') && !c.rested && !(c.rs || []).includes('block')
      ),
      ok = can.some(c => c.id === ui.sel);
    if (!ok && can.length === 1)
      ui.sel = can[0].id; /* only one Blocker can block: pick it for them */
    const pick = can.some(c => c.id === ui.sel);
    h += `<b>${esc(S.players[1 - cur].name)}: ${pick ? 'press Block to block with the selected Hire' : 'tap an Active Blocker Hire (highlighted), then press Block'}</b> ${B('block', pick ? '' : 'aria-disabled="true" data-why="Tap an Active Blocker Hire first"')}Block</button><button data-do="decline">Decline (attack resolves)</button>`;
  } else {
    if (S.phase === 'draw') h += B('beginMain') + 'Draw → Main</button>';
    if (f && f.pi === cur && S.phase === 'main') {
      const c = f.c;
      if (f.z !== 'bg' && f.z !== 'hand' && f.z !== 'capz')
        GQ.legalResp(S, cur)
          .filter(r => r.id === c.id)
          .forEach(r => {
            h += `<button data-fxa="${r.id}|${r.ab}">${r.ab === 'play' ? 'Play' : 'Activate'}${r.text ? ': ' + esc(r.text) : ''}</button>`;
          });
    }
    if (ui.mode === 'fxa' && ui.fxa) h += fxaBar();
    else if (ui.mode)
      h += ` <i>${ui.mode === 'attack' ? 'Click a highlighted Rested Hire or the opposing Destination to attack. ' : ui.mode === 'drop' ? 'Your Battleground is full (' + S.cfg.bgCap + ', your Captain counts): click one of your highlighted Hires to send to the Wayside and recruit ' + esc((safeFind(ui.dropFor) || { c: { name: 'the Hire' } }).c.name) + '. ' : 'Choose a highlighted target. '}</i><button data-mode="">Cancel (Esc)</button>`;
  }
  return h;
}
// The one-line 'what can I do now' hint.
function hint() {
  if (S.winner !== null) return 'The game is over.';
  if (S.fx.win && !S.fx.ask && swiftOn()) return '';
  if (S.fx.ask) return 'An effect needs a choice before play continues.';
  if (S.fx.win)
    return 'An Effect Window is open: players alternate responding or passing; after two passes in a row the stack resolves.';
  if (ui.mode === 'fxa') return 'Choose a highlighted target for the ability, or cancel.';
  if (S.pending) return 'An attack is waiting: the defender picks an Active Blocker, or declines.';
  if (ui.mode === 'rdy1') return 'Choose your Active cost-2 Hire to Rest (highlighted), or cancel.';
  if (ui.mode === 'rdy2') return 'Choose a Rested opposing Hire (highlighted), or cancel.';
  if (ui.mode === 'send')
    return "Choose a Hire with a cost of 3 or less (highlighted) to send to its owner's Camp, or cancel.";
  if (ui.mode) return 'Targeting: choose a highlighted card, or cancel.';
  if (S.phase === 'mull')
    return 'Look at your opening hand, then keep it or take your one mulligan.';
  if (S.phase === 'draw') return 'Start of turn: draw to begin Main.';
  return 'Main: select a hand card to recruit, charge or play; click a Battleground Hire to attack (sword) or use its effect (star); or end the turn.';
}
// The card inspector / editor (Debug).
function inspector() {
  const f = ui.sel && safeFind(ui.sel);
  if (!f) return '<i>Select a card to inspect or edit it.</i>';
  const c = f.c;
  return `<b>${esc(c.name)} (${c.id}) · ${esc(S.players[f.pi].name)} · ${f.z}</b> <button data-ce="rested|${!c.rested}">Toggle Rested</button><button data-ce="att|${!c.att}">Toggle attacked</button><button data-ce="dmg|${c.dmg + 100}">damage +100</button><button data-ce="dmg|${Math.max(0, c.dmg - 100)}">damage −100</button><button data-ready="1">Ready (card effect)</button>
 ${abText(c) ? '<br><i>' + esc(abText(c).slice(2)) + '</i><br>' : ''}<label for="mv">Move to</label> <select id="mv">${GQ.ZONES.map(z => `<option>${z}</option>`).join('')}</select><button data-move="1">Move</button>`;
}
// The New game dialog: mode, decks, rules, online play, rejoin box.
function setupDlg() {
  const u = ui.setup,
    m = u.mode,
    tab = ui.sutab || 'play';
  const MC = (v, t, d, sub) =>
    `<div class="opc ${m === v ? 'on' : 'off'}" data-mc="${v}"><label class="mh"><input type="radio" name="mode" value="${v}" ${m === v ? 'checked' : ''} ${v === 'manual' ? 'id="su-first"' : ''}><span class="mt">${t}</span><span class="md">${d}</span></label>${sub ? `<div class="msub">${sub}</div>` : ''}</div>`;
  const dis = on => (on ? '' : 'disabled'),
    aiOn = m === 'ai1' || m === 'ai2';
  const seat = `<label><input type="radio" name="seat" value="ai1" ${u.seat === 'ai1' ? 'checked' : ''} ${dis(m === 'ai1')}> You go first</label><label><input type="radio" name="seat" value="ai0" ${u.seat === 'ai0' ? 'checked' : ''} ${dis(m === 'ai1')}> AI goes first</label>`;
  const net = `<label><input type="radio" name="nrole" value="host" ${u.nrole !== 'guest' ? 'checked' : ''} ${dis(m === 'online')}> Host (uses your rules)</label><label><input type="radio" name="nrole" value="guest" ${u.nrole === 'guest' ? 'checked' : ''} ${dis(m === 'online')}> Join a friend</label>`;
  const num = (id, l, v, min, max, step, hint) =>
    `<label class="nf" for="${id}"><span>${l}</span><input id="${id}" type="number" min="${min}" max="${max}" step="${step}" value="${v}" aria-describedby="${id}-h"></label><span id="${id}-h" class="hint">${hint}</span>`;
  const chk = (id, on, l, hint) =>
    `<label class="cf"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><span>${l}${hint ? `<small>${hint}</small>` : ''}</span></label>`;
  const deckKeys = Object.keys(S.cfg.decks),
    dkTile = (i, k) => {
      const col = (typeof LAND_DECKS !== 'undefined' && LAND_DECKS[k]) || 'x',
        fac = (typeof LAND_FAC !== 'undefined' && LAND_FAC[col]) || {},
        cap = (S.cfg.decks[k].find(e => e.cap) || {}).name || k,
        img = ART.map[((S.cfg.decks[k].find(e => e.cap) || {}).no || '').toLowerCase()],
        nm = fac.deck || cap,
        on = u['d' + i] === k;
      return `<label class="dkt dk-${col} ${on ? 'on' : ''}"><input type="radio" name="d${i}" value="${k}" ${on ? 'checked' : ''}><span class="dkart" ${img ? `style="background-image:url(${img})"` : ''}></span><span class="dkn">${esc(nm)}</span><span class="dkl">${esc(fac.line || cap)}</span></label>`;
    },
    decksPick = `<div class="dkpick" role="group" aria-label="Choose the decks"><div class="dkhead"><span class="mt2">Choose your decks</span><button type="button" class="dkrnd" data-g="rnddeck" title="Deal a random deck to each player (the same deck can come up twice)">Random decks</button></div>${[
      0, 1,
    ]
      .map(
        i =>
          `<div class="dkrow" role="radiogroup" aria-label="Player ${i + 1} deck"><span class="dkwho">Player ${i + 1}</span><div class="dktiles">${deckKeys.map(k => dkTile(i, k)).join('')}</div></div>`
      )
      .join('')}</div>`;
  return `<div id="start" role="dialog" aria-modal="true" aria-labelledby="su-t"><div class="box" id="suf" role="group" aria-labelledby="su-t"><button type="button" class="suhome" data-g="view" data-to="home">Home</button><h2 id="su-t">New game</h2>
 ${ui.rejoin ? `<div class="rejoin"><div><b>Online game in progress</b><span>Room ${esc(ui.rejoin.sess.code)}, you are Player ${ui.rejoin.me + 1}.</span></div><button type="button" class="pri" data-g="rejoin">Rejoin</button><button type="button" data-g="forget">Forget</button></div>` : ''}
 <div class="sutabs" role="tablist"><button type="button" role="tab" data-sutab="play" aria-selected="${tab === 'play'}">Players</button><button type="button" role="tab" data-sutab="rules" aria-selected="${tab === 'rules'}">Rules &amp; decks</button></div>
 <div class="supanel" data-supanel="play" ${tab === 'play' ? '' : 'hidden'}>
  ${decksPick}
  <div class="mcs" role="radiogroup" aria-label="Game type">
   ${MC('manual', 'Hotseat', 'You control both players on this device.', '')}
   ${MC('ai1', 'Vs the AI', 'Play one player against the computer.', `<div class="srow">${seat}</div>`)}
   ${MC('ai2', 'Watch AI vs AI', 'Two computer players play each other.', '')}
   ${MC('online', 'Online with a friend', 'Play over the internet with a room code.', `<div class="srow">${net}</div>`)}
  </div>
  <div class="aisec ${aiOn ? '' : 'off'}" id="su-ai"><div class="mt2">AI strength</div><select id="su-lv" ${dis(aiOn)} aria-label="AI strength"><option value="smart" ${u.lv === 'smart' ? 'selected' : ''}>Smart: plays each candidate move out to the end of the game and picks the best (strongest, a second or so per move)</option><option value="sage" ${u.lv === 'sage' ? 'selected' : ''}>Sage: Smart, plus it reads your deck from the cards you show and plans around the card that would hurt most (slower)</option><option value="standard" ${u.lv !== 'smart' && u.lv !== 'aggro' && u.lv !== 'sage' ? 'selected' : ''}>Standard: fast one-turn planner</option><option value="aggro" ${u.lv === 'aggro' ? 'selected' : ''}>Aggressive: swings with every Hire, every turn</option></select><span class="hint">Smart plays the next turns out against guesses of your hidden hand (it does not see your hand). All the AIs trade removal evenly: they hold a removal spell for a Hire worth about as much (by cost) unless that Hire is an immediate threat. Sage also guesses which deck you play from the cards you reveal, then checks each of your cards that could hurt it (a removal, a Swift pump) before it commits. Aggressive attacks with every Hire that can, except Hires whose effect Rests itself, and does not weigh trades.</span></div>
 </div>
 <div class="supanel" data-supanel="rules" ${tab === 'rules' ? '' : 'hidden'}>
  <fieldset><legend>Winning and pacing</legend>
   ${num('su-th', 'Winning Treasure', u.th, 1, 999, 1, 'In TP scale units. Reaching it wins at the start of your next turn.')}
   ${num('su-sc', 'TP scale', u.sc, 1, 100, 1, 'Multiplies every card\u2019s TP (1 = as printed: a 10 TP Hire scores 10, goal 40 = 8 circles of 5).')}
   ${num('su-dm', 'Destination health', u.dm, 100, 9999, 50, 'Each Destination starts at this Strength.')}
   ${num('su-pt', 'Player 2 starting Treasure', u.pt, 0, 998, 1, 'Helps balance the first-player advantage (0 = off).')}
   <label class="nf" for="su-cry"><span>Starting basic Crystals</span><select id="su-cry" aria-describedby="su-cry-h">${[0, 1, 2].map(n => `<option value="${n}" ${+u.cry === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label><span id="su-cry-h" class="hint">With 1 or more, Player 1 starts with all of theirs Rested.</span>
   ${chk('su-en', u.en, 'Player 2 gets a one-time energy marker', 'Counts as 1 extra Crystal once (only if Player 2 is short), then it is gone.')}
   ${chk('su-ft', u.ft, 'Flatten TP', 'Every Hire and Captain scores exactly 1 TP.')}
   ${chk('su-mu', u.mu, 'Opening mulligan', 'Before turn 1 each player may shuffle their hand back and draw a new one, once per game.')}
   ${chk('su-ir', u.ir, 'Destination recovers immediately', 'Reaching 0 scores and refills at once, so there is no free follow-up hit.')}
   ${chk('su-bd', u.bd, 'Draw on breach', 'The player whose Destination is breached draws 1 card each time.')}
  </fieldset>
  <fieldset><legend>Combat and board</legend>
   ${chk('su-ss', u.ss, 'Summoning sickness', 'Hires cannot attack the turn they are recruited.')}
   ${chk('su-as', !u.as, 'Attackers take damage', 'When a Hire attacks a Hire, both deal damage at once (off = only the defender is damaged).')}
   ${num('su-bc', 'Battleground Hire limit', u.bc || 0, 0, 12, 1, '0 = no limit. The Descended Captain counts. Recruiting onto a full Battleground sends one of your other Hires to the Wayside.')}
  </fieldset>
 </div>
 <div class="bar"><button class="pri" type="button" data-g="startgame">Start game</button>${ui.first ? '' : '<button type="button" data-g="cancelstart">Cancel</button>'}</div><div id="su-err" class="err" role="alert"></div></div></div>`;
}
// Keeps the New game dialog consistent when the mode changes (highlights the chosen card, shows the right fields).
function suSync() {
  const m = (document.querySelector('input[name="mode"]:checked') || {}).value;
  document.querySelectorAll('#suf .opc').forEach(e => {
    const on = e.dataset.mc === m;
    e.classList.toggle('on', on);
    e.classList.toggle('off', !on);
    e.querySelectorAll('.msub input').forEach(i => (i.disabled = !on));
  });
  document
    .querySelectorAll('#suf .dkt')
    .forEach(e => e.classList.toggle('on', e.querySelector('input').checked));
  const ai = m === 'ai1' || m === 'ai2',
    s = $('su-ai');
  if (s) {
    s.classList.toggle('off', !ai);
    const lv = $('su-lv');
    if (lv) lv.disabled = !ai;
  }
}
// The Yes / No dialog for [Optional] abilities.
function confirmDlg() {
  const k = S.fx.ask;
  return `<div id="fxconfirm" role="alertdialog" aria-modal="true" aria-labelledby="fxc-t" aria-describedby="fxc-d"><div class="box"><h2 id="fxc-t">Activate effect?</h2><p id="fxc-n"><b>${esc(k.name)}</b></p><p id="fxc-d">${esc(k.text)}</p><div class="bar"><button class="pri" data-fxc="1">Yes</button><button data-fxc="0">No</button></div></div></div>`;
}
// The "Choose 1 -" dialog (Pelagos): one button per option.
function modeDlg() {
  const k = S.fx.ask;
  return `<div id="fxconfirm" role="alertdialog" aria-modal="true" aria-labelledby="fxc-t"><div class="box"><h2 id="fxc-t">Choose 1</h2><p><b>${esc(k.name)}</b></p><div class="bar" style="flex-direction:column;align-items:stretch">${k.modes.map((m, i) => `<button class="pri" data-fxm="${i}">${esc(m)}</button>`).join('')}</div></div></div>`;
}
// Who controls each seat, for the game log: 'human', 'standard', 'smart', 'sage', 'aggro' or 'remote' (the other player online).
function logControl(i) {
  if (NET.on) return i === NET.me ? 'human' : 'remote';
  if (!isAI(i)) return 'human';
  return S.ai.lvl === 'standard' || S.ai.lvl === 'aggro' || S.ai.lvl === 'sage'
    ? S.ai.lvl
    : 'smart';
}
// The finished game as the JSON text of a log file (see GQ.record), plus a file name for it.
function gameLog() {
  const mode = NET.on ? 'online' : !anyAI() ? 'hotseat' : isAI(0) && isAI(1) ? 'ai-vs-ai' : 'vs-ai',
    rec = GQ.record(S, {
      mode,
      control: [logControl(0), logControl(1)],
      endedAt: new Date().toISOString(),
      build: 'web',
    }),
    stamp = rec.endedAt.slice(0, 16).replace(/[-:T]/g, '');
  return {
    text: JSON.stringify(rec),
    name: 'grand-quest-log-' + stamp + '-' + (S.gid || 'game') + '.json',
  };
}
// Saves the game log as a .json file (works on the downloaded page and on GitHub Pages).
function downloadLog() {
  const g = gameLog(),
    a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([g.text], { type: 'application/json' }));
  a.download = g.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  ui.msg = 'Game log saved as ' + g.name;
  ui.err = false;
  render();
}
// Copies the game log to the clipboard instead, for pages where downloads are blocked.
function copyLog() {
  const t = gameLog().text,
    done = ok => {
      ui.msg = ok ? 'Game log copied. Paste it into a .json file.' : 'Could not copy the log.';
      ui.err = !ok;
      render();
    };
  if (navigator.clipboard && navigator.clipboard.writeText)
    navigator.clipboard.writeText(t).then(
      () => done(true),
      () => done(false)
    );
  else done(false);
}
// The text of the Rematch button. Online, both players must press it.
function rematchLabel() {
  return !NET.on
    ? 'Rematch'
    : NET.rmMine
      ? 'Waiting for your friend…'
      : NET.rmPeer
        ? 'Accept rematch'
        : 'Rematch';
}
// Rematch: a new game with exactly the same settings, decks, players and AI. Online it waits until both press it.
function rematch() {
  if (S.winner === null) return;
  if (NET.on) return rematchOnline();
  const old = S;
  hist = [];
  FXQ.atk = null;
  S = GQ.newGame(Object.assign({}, old.cfg));
  S.ai = old.ai;
  S.players.forEach((q, i) => (q.name = old.players[i].name));
  Object.assign(ui, { sel: null, mode: null, menu: null, start: false, first: false });
  Object.assign(ui, { aiStop: false, paused: false, err: false, cc: false, focusSel: '#board' });
  ui.msg = 'Rematch started. ' + S.log[0];
  render();
}
// The opening-hand panel: the hand shown large in the middle of the screen while the player decides to keep or mulligan.
function mullDlg() {
  const p = S.players[S.cur],
    cards = p.hand
      .map(
        c =>
          `<div class="pvc">${cardH(Object.assign({}, c, { rested: false, att: false }), 'pv').replace(/ data-id="[^"]*"/, '')}</div>`
      )
      .join('');
  return `<div id="mull" role="dialog" aria-modal="true" aria-labelledby="mull-t"><div class="box"><h2 id="mull-t">${anyAI() ? 'Your opening hand' : 'Opening hand of ' + esc(p.name)}</h2><p>Keep it, or shuffle it back and draw ${S.cfg.handSize} new cards. You can do this once per game.</p><div class="mhand">${cards}</div><div class="bar"><button class="pri" data-g="mull" data-take="0">Keep this hand</button><button data-g="mull" data-take="1">Mulligan</button></div></div></div>`;
}
// The Game over dialog.
function winDlg() {
  const w = S.winner,
    p = S.players[w];
  return `<div id="win" role="alertdialog" aria-modal="true" aria-labelledby="win-t" aria-describedby="win-d"><div class="box"><h2 id="win-t">${p.name === 'You' ? 'You win!' : esc(p.name) + ' wins!'}</h2><p id="win-d">${S.conceded !== undefined ? esc(S.players[S.conceded].name) + ' conceded on turn ' + S.turn + '.' : 'Reached ' + p.treasure + ' of ' + S.cfg.threshold + ' Treasure on turn ' + S.turn + '.'} Final Treasure: ${esc(S.players[0].name)} ${S.players[0].treasure}, ${esc(S.players[1].name)} ${S.players[1].treasure}.</p><div class="bar"><button class="pri" data-g="rematch" ${NET.on && NET.rmMine ? 'disabled' : ''}>${rematchLabel()}</button><button data-g="newgame2">New game</button><button data-g="dllog">Download log</button><button data-g="cplog">Copy log</button><button data-g="dismisswin">View final board</button></div></div></div>`;
}
// Remembers which element had keyboard focus so render() can put it back.
const focusKey = el => {
  if (!el || el === document.body || !el.getAttribute) return null;
  for (const a of [
    'id',
    'data-id',
    'data-tab',
    'data-dbg',
    'data-do',
    'data-mode',
    'data-adj',
    'data-cry',
    'data-lock',
    'data-ce',
    'data-g',
    'data-move',
    'data-ready',
    'data-cfg',
  ]) {
    const v = el.getAttribute(a);
    if (v !== null) return `[${a}="${v}"]`;
  }
  return null;
};
// How the chosen computer level asks the engine for a move.
const aiOpts = s =>
  s.ai.lvl === 'standard'
    ? undefined
    : s.ai.lvl === 'aggro'
      ? { aggro: true }
      : s.ai.lvl === 'sage'
        ? {
            sage: true,
            K: 6,
            K1: 5,
            N: 4,
            decks: (window.GQ_META_DECKS && window.GQ_META_DECKS.decks) || [],
          }
        : { s2: true, K: 6, margin: 0, N: 4 };
// Is there a computer player in this game that this page plays for?
const aiMaybe = () => !!S.ai && S.winner === null && S.ai.lvl !== 'remote' && (isAI(0) || isAI(1));
// The computer's next action, or null if it is not the computer's move (computed here, on the page's thread).
function aiNext() {
  if (!aiMaybe()) return null;
  const o = aiOpts(S);
  for (const sd of [0, 1])
    if (isAI(sd)) {
      const a = GQ.ai(S, sd, o);
      if (a) return a;
    }
  return null;
}
// The same, as a Promise answered by the AI worker (src/aiworker.js). Asking twice about the same state reuses the answer.
let aiAskKey = null,
  aiAskVal = null;
function aiAsk(s0) {
  if (aiAskKey === s0) return aiAskVal;
  aiAskKey = s0;
  aiAskVal = (async () => {
    const o = aiOpts(s0);
    for (const sd of [0, 1])
      if (s0.ai.seats[sd]) {
        const a = await AIW.ask(s0, sd, o);
        if (a) return a;
      }
    return null;
  })();
  return aiAskVal;
}
// Applies one computer action (same path as a human move) and records it for animation.
function aiApply(a) {
  try {
    const B = S;
    S = GQ.act(S, a);
    fxNote(a, B);
    ui.msg = S.log[S.log.length - 1];
    ui.err = false;
    return true;
  } catch (e) {
    ui.aiStop = true;
    ui.msg = 'AI error: ' + e.message;
    ui.err = true;
    return false;
  }
}
// One computer action, then redraw. It waits for the thinking to finish, and does nothing if the game moved on meanwhile.
// manual = the Step button, which also redraws when the computer has nothing to do.
function aiTick(s0, manual) {
  if (s0 !== S) return;
  aiAsk(s0).then(a => {
    if (s0 !== S || (!manual && (ui.paused || ui.aiStop || ui.start))) return;
    if (a) aiApply(a);
    else if (!manual) return;
    render();
  });
}
function aiStep() {
  aiTick(S, true);
}
// Runs the computer through its whole turn at once (animation speed 'instant').
function aiRunInstant() {
  let n = 0,
    a;
  while (n++ < 8000 && (a = aiNext())) {
    if (!aiApply(a)) break;
  }
  render();
}
// Shows one tab of the New game box (play = Players, rules = Rules) and remembers it.
function suTab(name) {
  ui.sutab = name;
  document
    .querySelectorAll('#suf [data-sutab]')
    .forEach(b => b.setAttribute('aria-selected', String(b.dataset.sutab === name)));
  document
    .querySelectorAll('#suf [data-supanel]')
    .forEach(p => (p.hidden = p.dataset.supanel !== name));
}
// Reads the New game form, checks the numbers, and starts the game.
function startFromForm() {
  const mode = document.querySelector('input[name="mode"]:checked').value,
    nrole = (document.querySelector('input[name="nrole"]:checked') || {}).value || 'host',
    th = Number($('su-th').value),
    sc = Number($('su-sc').value),
    dm = Number($('su-dm').value),
    ss = $('su-ss').checked,
    as = !$('su-as').checked,
    ft = $('su-ft').checked,
    ir = $('su-ir').checked,
    bd = $('su-bd').checked,
    mu = $('su-mu').checked,
    en = $('su-en').checked,
    err = $('su-err');
  ['su-th', 'su-sc', 'su-dm', 'su-pt', 'su-bc'].forEach(i => $(i).removeAttribute('aria-invalid'));
  if (!Number.isInteger(th) || th < 1 || th > 999) {
    err.textContent = 'Winning Treasure must be a whole number from 1 to 999.';
    $('su-th').setAttribute('aria-invalid', 'true');
    suTab('rules');
    $('su-th').focus();
    return;
  }
  if (!Number.isInteger(sc) || sc < 1 || sc > 100) {
    err.textContent = 'TP scale must be a whole number from 1 to 100.';
    $('su-sc').setAttribute('aria-invalid', 'true');
    suTab('rules');
    $('su-sc').focus();
    return;
  }
  if (!Number.isInteger(dm) || dm < 100 || dm > 9999) {
    err.textContent = 'Destination health must be a whole number from 100 to 9999.';
    $('su-dm').setAttribute('aria-invalid', 'true');
    suTab('rules');
    $('su-dm').focus();
    return;
  }
  const pt = Number($('su-pt').value);
  if (!Number.isInteger(pt) || pt < 0 || pt >= th) {
    err.textContent =
      'Player 2 starting Treasure must be a whole number from 0 to ' +
      (th - 1) +
      ' (less than the winning Treasure).';
    $('su-pt').setAttribute('aria-invalid', 'true');
    suTab('rules');
    $('su-pt').focus();
    return;
  }
  const bc = Number($('su-bc').value);
  if (!Number.isInteger(bc) || bc < 0 || bc > 12) {
    err.textContent = 'Battleground Hire limit must be a whole number from 0 (no limit) to 12.';
    $('su-bc').setAttribute('aria-invalid', 'true');
    suTab('rules');
    $('su-bc').focus();
    return;
  }
  if (mode === 'online' && nrole === 'guest') {
    ui.setup = Object.assign({}, ui.setup, { mode, nrole });
    ui.start = false;
    ui.net = { role: 'guest', state: 'join' };
    return render();
  }
  const sr = document.querySelector('input[name="seat"]:checked'),
    seat = sr ? sr.value : 'ai1';
  const dsel = n => (document.querySelector('input[name="' + n + '"]:checked') || {}).value,
    d0 = dsel('d0') || ui.setup.d0,
    d1 = dsel('d1') || ui.setup.d1;
  const lv = $('su-lv').value;
  const cry = Math.max(0, Math.min(2, Number($('su-cry').value) || 0));
  ui.setup = { mode, nrole, seat, cry, th, sc, dm, pt, bc, ss, as, ft, ir, bd, mu, en, d0, d1, lv };
  hist = [];
  netClose();
  S = GQ.newGame(
    Object.assign({}, S.cfg, {
      threshold: th,
      tpScale: sc,
      destMax: dm,
      p2Treasure: pt,
      bgCap: bc,
      startCrystals: cry,
      p1Rested: cry,
      summoningSickness: ss,
      atkSafe: as,
      flatTp: ft,
      instRecover: ir,
      breachDraw: bd,
      mulligan: mu,
      p2Energy: en ? 1 : 0,
      deckSel: [d0, d1],
    })
  );
  GQDecks.recordGame(S);
  if (mode === 'online') {
    S.players[0].name = 'You';
    S.players[1].name = 'Friend';
    ui.start = false;
    ui.net = { role: 'host', state: 'starting' };
    render();
    try {
      netHostAny();
    } catch (e) {
      ui.net.err = e.message;
      render();
    }
    return;
  }
  if (mode === 'ai1') {
    const sd = +seat.slice(2);
    S.ai = { seats: [sd === 0, sd === 1], show: false, lvl: lv };
    S.players[sd].name = 'AI';
    S.players[1 - sd].name = 'You';
  } else if (mode === 'ai2') {
    S.ai = { seats: [true, true], show: true, lvl: lv };
    S.players[0].name = 'AI 1';
    S.players[1].name = 'AI 2';
  }
  ui.sel = null;
  ui.mode = null;
  ui.start = false;
  ui.first = false;
  ui.aiStop = false;
  ui.paused = false;
  ui.msg = 'New game started. ' + S.log[0];
  ui.err = false;
  ui.focusSel = '#board';
  render();
}
// Holding Shift asks about Swift effects at every chance (Master Duel: hold the button), whatever the Swift prompt switch says.
document.addEventListener('keydown', e => {
  if (e.key === 'Shift') ui.swHold = true;
});
document.addEventListener('keyup', e => {
  if (e.key === 'Shift') ui.swHold = false;
});
window.addEventListener('blur', () => {
  ui.swHold = false;
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && t.id === 'nt-code') {
    e.preventDefault();
    const b = document.querySelector('[data-net="joinpeer"]');
    if (b) b.click();
    return;
  }
  if (
    e.key === 'Enter' &&
    t.tagName === 'INPUT' &&
    t.type === 'number' &&
    t.closest &&
    t.closest('#suf')
  ) {
    e.preventDefault();
    startFromForm();
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && t.matches && t.matches('[data-id][role="button"]')) {
    e.preventDefault();
    t.click();
    return;
  }
  if (e.key === 'Escape') {
    if (ui.pile != null) {
      ui.pile = null;
      render();
    } else if (ui.mode) {
      ui.mode = null;
      ui.rest = null;
      ui.fxa = null;
      render();
    } else if (ui.sel && !ui.drawer) {
      ui.sel = null;
      ui.menu = null;
      render();
    } else if (ui.drawer) {
      ui.drawer = false;
      ui.focusSel = '#dtog';
      render();
    } else if (ui.start && !ui.first) {
      ui.start = false;
      render();
    } else if (S.winner !== null && !ui.winDismissed) {
      ui.winDismissed = true;
      render();
    }
  }
});
