// CARD MENUS: which cards can act right now, why not, and the pop-up menu for the selected card.

/* ---------- the whole screen ---------- */
// Scales the board down so it fits the window without scrolling.
let FIT_MEMO = null;
function fit() {
  const r = document.documentElement,
    b = $('board');
  if (!b) return;
  r.style.setProperty('--fit', 1);
  if (document.body.classList.contains('mob')) {
    document.body.style.setProperty(
      '--ms',
      Math.max(0.6, Math.min(1.25, (innerHeight - 250) / 330, innerWidth / 340)).toFixed(3)
    );
    /* Battleground cards shrink only as far as needed to keep every Hire on screen (down to 46px tall; beyond that the row scrolls) */
    document.querySelectorAll('.field .cs').forEach(c => {
      c.style.removeProperty('--fh');
      const k = [...c.children].filter(x => x.classList.contains('slot'));
      if (!k.length) return;
      const rest = k.filter(x => x.classList.contains('rested')).length,
        u = (k.length - rest) * 0.714 + rest,
        w = c.clientWidth - 12 - (k.length - 1) * 6;
      if (w > 0) c.style.setProperty('--fh', Math.max(46, Math.floor(w / u)) + 'px');
    });
    return;
  }
  if (innerWidth <= 900) return;
  /* The result only depends on the window and on how many cards are in each row, so when none of that changed since the
     last redraw the saved result is reused, with no measuring (measuring forces the browser to lay the board out again). */
  const camps = document.querySelectorAll('.camp .cs'),
    rows = document.querySelectorAll('.cs'),
    sig = [
      innerWidth,
      innerHeight,
      b.clientWidth,
      b.clientHeight,
      document.body.className,
      ui.fs,
      [...rows].map(c => c.children.length + ':' + c.querySelectorAll('.rested').length).join(','),
    ].join('|');
  if (FIT_MEMO && FIT_MEMO.sig === sig && FIT_MEMO.rows === rows.length) {
    r.style.setProperty('--fit', FIT_MEMO.fit);
    camps.forEach((c, i) => c.style.setProperty('--ks', FIT_MEMO.ks[i]));
    rows.forEach((c, i) =>
      [...c.children].forEach((x, j) => {
        if (j && FIT_MEMO.ml[i]) x.style.marginLeft = FIT_MEMO.ml[i];
      })
    );
    return;
  }
  /* Each test below forces the browser to lay the board out again, so instead of shrinking one step at a time
     (up to 24 layouts) it binary-searches the smallest shrink step that fits (about 5 layouts). */
  const smallest = (max, apply, over) => {
    apply(0);
    if (!over()) return 0;
    let lo = 1,
      hi = max;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      apply(mid);
      if (over()) lo = mid + 1;
      else hi = mid;
    }
    apply(lo);
    return lo;
  };
  document.querySelectorAll('.camp .cs').forEach(c =>
    smallest(
      12,
      n => c.style.setProperty('--ks', (1 - n * 0.05).toFixed(2)),
      () => c.scrollHeight > c.clientHeight + 1
    )
  );
  const css = document.querySelectorAll('.cs');
  smallest(
    24,
    n => r.style.setProperty('--fit', Math.pow(0.95, n).toFixed(3)),
    () => b.scrollHeight > b.clientHeight + 1 || r.scrollHeight > innerHeight + 1
  );
  css.forEach(c => {
    if (getComputedStyle(c).flexWrap !== 'nowrap') return;
    const k = c.children.length;
    if (k > 1 && c.scrollWidth > c.clientWidth + 1) {
      const o = (c.scrollWidth - c.clientWidth) / (k - 1) + 1;
      [...c.children].forEach((x, i) => {
        if (i) x.style.marginLeft = -o + 'px';
      });
    }
  });
  FIT_MEMO = {
    sig,
    rows: rows.length,
    fit: r.style.getPropertyValue('--fit'),
    ks: [...camps].map(c => c.style.getPropertyValue('--ks')),
    ml: [...rows].map(c => (c.children[1] && c.children[1].style.marginLeft) || ''),
  };
}
const ICON_SWORD =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g transform="rotate(45 12 12)" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 1.5l2.4 3.2v9.3H9.6V4.7z" fill="currentColor" fill-opacity=".25"/><path d="M6.8 14h10.4M12 14v5"/><circle cx="12" cy="20.6" r="1.4"/></g></svg>';
const ICON_STAR =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z" fill="currentColor" fill-opacity=".6" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const ICON_DESCEND =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5v9.5M7.5 8.5L12 13l4.5-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 15.5l7.5 5 7.5-5" fill="currentColor" fill-opacity=".35" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>';
const ICON_RECRUIT =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3v11"/><path d="M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19.5h14"/></g></svg>';
const ICON_CHARGE =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.8L5.6 13.4h5.1l-1 7.8 7.7-10.8h-5.2z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
// Cards that can be played / used right now (drives the highlight), and the same for Effect Window abilities.
let PLAYSET = new Set(),
  WINSET = new Set(),
  WINACT = null;
/* why a hand card cannot be played right now ('' = playable) */
// Why can't this hand card be played right now? Returns '' when it can be.
function playWhy(c) {
  const pi = c.o;
  if (S.winner !== null || S.fx.ask) return 'Answer the pending choice first';
  if (PLAYSET.has(c.id)) return '';
  if (pi !== S.cur) return 'Not your turn';
  if (S.phase !== 'main') return 'Only in your Main phase';
  if (S.pending || S.fx.win) return 'Resolve the current effect or attack first';
  const P = S.players[pi],
    av = P.keep.filter(k => !k.rested).length + (P.energy || 0);
  if (c.cost > av) return 'Not enough Active Crystals (' + av + ' of ' + c.cost + ')';
  if (c.type === 'hire') return '';
  if (c.type === 'action' && !GQ.abilities(c).some(a => a.kind === 'activated'))
    return S.players[1 - pi].bg.some(x => x.type === 'hire' && !x.cap)
      ? ''
      : 'No opposing Hire to target';
  return 'No legal target or effect to use right now';
}
// Why can't this Hire attack right now? Returns '' when it can.
function atkWhy(c) {
  if (c.rested) return 'Rested Hires cannot attack';
  if ((c.rs || []).includes('attack')) return 'A restriction prevents this Hire from attacking';
  if (c.na === S.turn) return 'Cannot attack during this turn';
  if (S.cfg.oneAttack && c.att) return 'Already attacked this turn';
  if (S.cfg.summoningSickness && c.rec >= S.turn) return 'Summoning sickness: recruited this turn';
  return '';
}
// The abilities a Captain (or any card with effects) can use right now: Effect Window abilities,
// plus the Captain's own Ward / Crystal ability.
function starOpts(c) {
  const cur = S.cur,
    o = [];
  GQ.legalResp(S, cur)
    .filter(r => r.id === c.id)
    .forEach(r => o.push({ k: 'fx', id: r.id, ab: r.ab, text: r.text }));
  if (c.cap && c.fx && !c.used) {
    const P = S.players[cur],
      ok =
        c.fx === 'ward'
          ? S.players[1 - cur].bg.some(x => x.type === 'hire' && !x.cap && x.rested) &&
            P.keep.some(x => !x.rested)
          : c.fx === 'send'
            ? S.players.some(q => q.bg.some(x => x.type === 'hire' && !x.cap && x.cost <= 3)) &&
              P.keep.some(x => !x.rested)
            : P.keep.some(x => !x.rested);
    if (ok) o.push({ k: 'cap' });
  }
  return o;
}
// The card the pop-up menu should show: during an Effect Window, the chosen ability's card.
function menuTarget() {
  if (
    S.fx.win &&
    !S.fx.ask &&
    S.winner === null &&
    WINACT !== null &&
    ui.sel &&
    WINSET.has(ui.sel) &&
    !ui.mode &&
    !ui.start &&
    !ui.drawer &&
    ui.pile == null
  ) {
    const f = safeFind(ui.sel);
    return f && f.pi === WINACT ? f : null;
  }
  if (
    S.winner !== null ||
    S.fx.ask ||
    S.fx.win ||
    S.pending ||
    ui.start ||
    ui.drawer ||
    ui.pile != null
  )
    return null;
  const cur = S.cur;
  if (isAI(cur) || S.phase !== 'main' || !ui.sel || (ui.mode && ui.mode !== 'attack')) return null;
  const f = safeFind(ui.sel);
  if (!f || f.pi !== cur) return null;
  if (f.z === 'hand') return f;
  if (f.z === 'capz' && f.c.cap) return f;
  if (
    f.z === 'camp' &&
    (f.c.type === 'equipment' || (f.c.type === 'sustainable' && starOpts(f.c).length))
  )
    return f;
  if (f.z !== 'bg' || !(f.c.type === 'hire' || f.c.cap)) return null;
  return f;
}
// Pop-up menu for a hand card (Recruit, Play, Charge ...).
function handMenuHtml(f) {
  const c = f.c,
    nm = esc(c.name),
    cur = S.cur,
    P = S.players[cur];
  if (ui.menu === 'pick') {
    const o = GQ.legalResp(S, cur).filter(r => r.id === c.id);
    return `<div id="cardmenu" class="pickm" role="menu" aria-label="Choose an effect for ${nm}" data-for="${c.id}">${o.map(r => `<button type="button" role="menuitem" data-fxa="${r.id}|${r.ab}">${esc(r.text || r.name)}</button>`).join('')}</div>`;
  }
  const why = playWhy(c),
    hire = c.type === 'hire',
    lbl = hire ? 'Recruit' : 'Activate',
    cw = P.charged ? 'Already charged a card this turn' : '';
  return `<div id="cardmenu" role="toolbar" aria-label="Actions for ${nm}" data-for="${c.id}"><button type="button" class="sq lbl" data-play="${c.id}" aria-label="${lbl} ${nm}" ${why ? `aria-disabled="true" data-why="${esc(why)}"` : ''} title="${esc(why || lbl)}">${hire ? ICON_RECRUIT : ICON_STAR}<span>${lbl}</span></button><button type="button" class="sq lbl" data-charge="${c.id}" aria-label="Charge ${nm} into the Crystal Keep and draw 1" ${cw ? `aria-disabled="true" data-why="${cw}"` : ''} title="${esc(cw || 'Charge into Keep & draw 1')}">${ICON_CHARGE}<span>Charge</span></button>${INSP(c)}</div>`;
}
/* menu for a card that can respond in an Effect Window: just Activate (several effects: choose in a second menu) */
// Pop-up menu for a card during an Effect Window (its Swift effects and Counter Attacks).
function winMenuHtml(f) {
  const c = f.c,
    nm = esc(c.name),
    o = GQ.legalResp(S, WINACT).filter(r => r.id === c.id);
  if (ui.menu === 'pick' && o.length > 1)
    return `<div id="cardmenu" class="pickm" role="menu" aria-label="Choose an effect for ${nm}" data-for="${c.id}">${o.map(r => `<button type="button" role="menuitem" data-fxa="${r.id}|${r.ab}">${esc(r.text || r.name)}</button>`).join('')}</div>`;
  return `<div id="cardmenu" role="toolbar" aria-label="Actions for ${nm}" data-for="${c.id}"><button type="button" class="sq lbl" data-wact="${c.id}" aria-label="Activate ${nm}" title="Activate">${ICON_STAR}<span>Activate</span></button>${INSP(c)}</div>`;
}
// Is the 'Swift prompt' switch on? When off, windows you could respond in are passed automatically.
function swiftOn() {
  return (
    S.winner === null && WINACT !== null && WINSET.size > 0 && !ui.mode && !ui.start && !S.fx.ask
  );
}
/* what opened the Effect Window, in plain words, from the point of view of the player being asked */
// Why can't this ability be used in the open Effect Window?
function winWhy() {
  const w = S.fx.win;
  if (!w) return [];
  const who = GQ.actor(S),
    cur = S.cur,
    mine = who === cur,
    nm = id => {
      const f = safeFind(id);
      return f ? f.c.name : 'a card';
    },
    opp = 'Your opponent',
    L = [];
  const af = w.after,
    k = w.reason;
  if (k === 'attackHire' && af) {
    L.push(
      (mine ? 'You have' : opp + ' has') +
        ' declared an attack: <b>' +
        esc(nm(af.id)) +
        '</b> attacks <b>' +
        esc(nm(af.target)) +
        '</b>.'
    );
  } else if (k === 'attackDest' && af) {
    L.push(
      (mine ? 'You have' : opp + ' has') +
        ' declared an attack: <b>' +
        esc(nm(af.id)) +
        '</b> attacks ' +
        (mine ? 'the opposing' : 'your') +
        ' Destination.'
    );
  } else if (k === 'block' && af) {
    L.push(
      (mine ? 'Your opponent blocked' : opp + ' blocked') +
        ' with <b>' +
        esc(nm(af.blocker)) +
        '</b>: the attack by <b>' +
        esc(nm(af.att)) +
        '</b> now goes to the Blocker.'
    );
  } else if (k === 'end') {
    L.push(mine ? 'It is the <b>end of your turn</b>.' : opp + ' is ending their turn.');
  } else if (k === 'begin') {
    L.push('It is the <b>start of ' + (mine ? 'your' : 'their') + ' turn</b>.');
  }
  const top = S.fx.stack[S.fx.stack.length - 1];
  if (top) {
    const own = top.ctrl === who;
    L.push(
      '<b>' +
        esc(top.name) +
        '</b> ' +
        (top.kind === 'trigger' ? 'triggered' : 'was activated') +
        (own ? ' (by you)' : ' (by your opponent)') +
        (top.txt ? ': ' + esc(top.txt) : '') +
        '. It is waiting on the stack.'
    );
  }
  if (!L.length) L.push('An Effect Window is open.');
  return L;
}
// The reminder shown while a window is open.
function swiftNote() {
  if (ui.swPick)
    return `<div id="swiftpick" role="status" aria-live="polite"><span>Choose a highlighted card to activate</span><button type="button" data-fxb="1">Cancel</button></div>`;
  return `<div id="swiftnote" class="${ui.swShown ? '' : 'in'}" role="status" aria-live="polite"><span>Activate an effect?</span><div class="why">${winWhy()
    .map(t => '<div>' + t + '</div>')
    .join(
      ''
    )}</div><div class="yn"><button type="button" class="pri" data-fxy="1">Yes</button><button type="button" data-fxp="1">No</button></div></div>`;
}
// The Captain ability picker.
function starPickHtml(f) {
  const c = f.c,
    nm = esc(c.cap ? c.fn || c.cn : c.name),
    o = starOpts(c);
  return `<div id="cardmenu" class="pickm" role="menu" aria-label="Choose an effect for ${nm}" data-for="${c.id}">${o.map(x => (x.k === 'cap' ? (c.fx === 'send' ? `<button type="button" role="menuitem" data-mode="send">${esc(c.cn)}: send a Hire with cost 3 or less to its owner's Camp; it returns at the start of your next turn${c.flipped ? ' (your own Hire gets +' + c.b2 + ' strength)' : ''}</button>` : c.fx === 'ward' ? `<button type="button" role="menuitem" data-mode="rdy2">${esc(c.cn)}: a Rested enemy Hire deals no combat damage${c.flipped ? ' and gets -100 strength' : ''}</button>` : `<button type="button" role="menuitem" data-mode="boost">${esc(c.cn)}: give one of your Hires +${c.flipped ? c.b2 : c.b1} strength until end of turn</button>`) : `<button type="button" role="menuitem" data-fxa="${x.id}|${x.ab}">${esc(x.text || x.ab)}</button>`)).join('')}</div>`;
}
// Why can't this Captain Descend right now?
function descendWhy(c) {
  const P = S.players[S.cur];
  if (P.locked) return 'This Captain left the field and can never Descend again';
  try {
    GQ.act(S, { t: 'descend' });
    return '';
  } catch (e) {
    return e.message;
  }
}
// Pop-up menu for a Captain.
function capMenuHtml(f) {
  const c = f.c,
    nm = esc(c.cn || c.name),
    dw = descendWhy(c),
    so = starOpts(c);
  return `<div id="cardmenu" role="toolbar" aria-label="Actions for ${nm}" data-for="${c.id}"><button type="button" class="sq lbl desc" data-do="descend" aria-label="Descend ${nm}: tap ${c.dc} Crystals" ${dw ? `aria-disabled="true" data-why="${esc(dw)}"` : ''} title="${esc(dw || 'Descend: tap ' + c.dc + ' Crystals')}">${ICON_DESCEND}<span>Descend</span><small>${c.dc} Crystals</small></button><button type="button" class="sq lbl" data-star="${c.id}" aria-label="Use the effect of ${nm}" ${so.length ? '' : 'aria-disabled="true" data-why="This ability cannot be used right now"'} title="${so.length ? 'Activate the Captain ability' : 'No effect to activate'}">${ICON_STAR}<span>Activate</span></button><button type="button" class="sq lbl" data-g="capflip" data-pi="${c.o}" aria-pressed="${!!ui.capFlip[c.o]}" aria-label="Flip: look at the other side of ${nm}" title="Look at the back (Descended) side"><span aria-hidden="true" class="flipi">↻</span><span>Flip</span></button>${INSP(c)}</div>`;
}
// Why can't this Equipment be attached right now?
function equipWhy(c) {
  const P = S.players[c.o];
  if (c.on) {
    const w = safeFind(c.on);
    return 'Already equipped to ' + (w ? w.c.name : 'a Hire');
  }
  const tg = Object.assign({ type: 'hire' }, c.eqTg || {}),
    hs = P.bg.filter(x => x.type === 'hire' && !x.cap && (!tg.col || x.col === tg.col));
  if (!hs.length)
    return (
      'Needs ' + (tg.col ? 'a ' + tg.col + ' ' : 'a ') + 'Hire in your Battleground to equip to'
    );
  if (P.keep.filter(x => !x.rested).length < (c.eq || 0))
    return 'Equip costs ' + (c.eq || 0) + ' Crystals';
  return 'This cannot be activated right now';
}
// Pop-up menu for a card in the Camp.
function campMenuHtml(f) {
  const c = f.c,
    nm = esc(c.name),
    so = starOpts(c),
    why = so.length ? '' : equipWhy(c);
  return `<div id="cardmenu" role="toolbar" aria-label="Actions for ${nm}" data-for="${c.id}"><button type="button" class="sq lbl" data-star="${c.id}" aria-label="${c.type === 'equipment' ? 'Equip' : 'Activate'} ${nm}" ${so.length ? '' : `aria-disabled="true" data-why="${esc(why)}"`} title="${esc(why || (c.type === 'equipment' ? 'Equip to a Hire' : 'Activate'))}">${ICON_STAR}<span>${c.type === 'equipment' ? 'Equip' : 'Activate'}</span>${c.type === 'equipment' && c.eq ? `<small>${c.eq} Crystals</small>` : ''}</button>${INSP(c)}</div>`;
}
// The pop-up menu for whatever card is selected.
function menuHtml() {
  const f = menuTarget();
  if (!f || ui.mode === 'attack') return '';
  if (S.fx.win) return winMenuHtml(f);
  if (f.z === 'hand') return handMenuHtml(f);
  if (ui.menu === 'star' && starOpts(f.c).length > 1) return starPickHtml(f);
  if (f.z === 'capz') return capMenuHtml(f);
  if (f.z === 'camp') return campMenuHtml(f);
  const c = f.c,
    nm = esc(c.cap ? c.fn || c.cn : c.name),
    aw = atkWhy(c),
    so = starOpts(c);
  return `<div id="cardmenu" role="toolbar" aria-label="Actions for ${nm}" data-for="${c.id}"><button type="button" class="sq" data-atk="${c.id}" aria-label="Attack with ${nm}" ${aw ? `aria-disabled="true" data-why="${esc(aw)}"` : ''} title="${esc(aw || 'Attack')}">${ICON_SWORD}</button><button type="button" class="sq" data-star="${c.id}" aria-label="Use the effect of ${nm}" ${so.length ? '' : 'aria-disabled="true" data-why="This card has no effect to activate right now"'} title="${so.length ? 'Use effect' : 'No effect to activate'}">${ICON_STAR}</button>${INSP(c)}</div>`;
}
// Positions the pop-up menu next to its card, kept on screen.
function placeMenu() {
  const m = $('cardmenu');
  if (!m) return;
  const el = document.querySelector('#board .slot[data-id="' + m.dataset.for + '"]');
  if (!el) {
    m.style.display = 'none';
    return;
  }
  const r = el.getBoundingClientRect(),
    w = m.offsetWidth,
    h = m.offsetHeight;
  let x = r.left + r.width / 2 - w / 2,
    y = r.top - h - 12,
    below = false;
  if (y < 4) {
    y = r.bottom + 12;
    below = true;
  }
  x = Math.max(4, Math.min(innerWidth - w - 4, x));
  m.style.left = x + 'px';
  m.style.top = y + 'px';
  m.classList.toggle('below', below);
  m.style.setProperty('--ax', r.left + r.width / 2 - x + 'px');
}
