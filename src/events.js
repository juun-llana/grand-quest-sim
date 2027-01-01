// EVENT HANDLERS: clicks, keys, drag-and-drop. Each listener below finds what was clicked through
// data-* attributes (data-id, data-play, data-atk, data-net ...) and calls D() or changes ui, then render().

// Moves the ability-targeting flow to its next step (pick next target, or confirm).
function fxaAdvance() {
  const k = ui.fxa;
  if (!k) return render();
  const f = GQ.tryFind(S, k.id),
    ab = f && GQ.abilities(f.c).find(x => x.id === k.ab);
  while (ab && k.i < k.slots.length) {
    const sp = ab.targets[k.slots[k.i]];
    if (sp.opt && !GQ.legalIds(S, f.pi, k.id, sp, k.tg).length) {
      k.i++;
      continue;
    }
    break;
  }
  if (k.i >= k.slots.length) {
    const a = { t: 'activate', id: k.id, ab: k.ab, targets: k.tg };
    ui.fxa = null;
    ui.mode = null;
    return D(a);
  }
  return render();
}
// A click on a card or ability: select it, attack with it, or pick it as a target.
function click1(x) {
  const id = x.id,
    abid = x.ab,
    f = GQ.tryFind(S, id),
    ab = GQ.abilities(f.c).find(y => y.id === abid),
    slots = Object.keys(ab.targets || {});
  if (!slots.length) {
    ui.fxa = null;
    return D({ t: 'activate', id, ab: abid });
  }
  ui.fxa = { id, ab: abid, slots, i: 0, tg: {} };
  ui.mode = 'fxa';
  return fxaAdvance();
}
document.addEventListener(
  'click',
  e => {
    const nb = e.target.closest && e.target.closest('[data-net]');
    if (!nb || !ui.net) return;
    e.stopPropagation();
    const k = nb.dataset.net,
      n = ui.net;
    const copy = (txt, btn, lab) => {
      try {
        navigator.clipboard.writeText(txt);
      } catch (_) {
        try {
          const t = document.createElement('textarea');
          t.value = txt;
          document.body.appendChild(t);
          t.select();
          document.execCommand('copy');
          t.remove();
        } catch (__) {}
      }
      btn.textContent = lab;
    };
    if (k === 'cancel') {
      netClose();
      ui.net = null;
      ui.start = true;
      return render();
    }
    if (k === 'copy') {
      const t = $('nt-out');
      t.select();
      copy(t.value, nb, 'Copied');
      return;
    }
    if (k === 'copycode') {
      copy(n.code, nb, 'Copied');
      return;
    }
    if (k === 'copylink') {
      copy(location.href.split('#')[0] + '#join=' + n.code, nb, 'Link copied');
      return;
    }
    if (k === 'joinpeer') {
      n.err = '';
      const v = ($('nt-code') || {}).value || '';
      n.code = v;
      try {
        netJoinAny(v);
        render();
      } catch (x) {
        n.err = x.message;
        n.state = 'join';
        render();
      }
      return;
    }
    if (k === 'retry') {
      n.err = '';
      n.state = 'starting';
      render();
      try {
        netHostAny();
      } catch (x) {
        n.err = x.message;
        render();
      }
      return;
    }
    if (k === 'manual') {
      netClose();
      n.err = '';
      if (n.role === 'host') {
        n.state = 'starting';
        render();
        netHost().catch(x => {
          n.err = RTC ? 'Could not create a code: ' + x.message : NOP;
          render();
        });
      } else {
        n.state = 'paste';
        render();
      }
      return;
    }
    const txt = ($('nt-in') || {}).value || '';
    n.err = '';
    if (k === 'finish') {
      netFinish(txt).catch(x => {
        n.err = 'That code did not work: ' + x.message;
        n.state = 'offer';
        render();
      });
      return;
    }
    if (k === 'join') {
      n.state = 'starting';
      render();
      netJoin(txt).catch(x => {
        n.err = RTC ? 'That code did not work: ' + x.message : NOP;
        n.state = 'paste';
        render();
      });
    }
  },
  true
);
document.addEventListener(
  'click',
  e => {
    const mc = e.target.closest && e.target.closest('#suf .opc');
    if (mc && mc.classList.contains('off')) {
      e.stopPropagation();
      const r = mc.querySelector('input[name="mode"]');
      if (r) {
        r.checked = true;
        suSync();
        r.focus({ preventScroll: true });
      }
      return;
    }
    const tb = e.target.closest && e.target.closest('[data-sutab]');
    if (!tb) return;
    e.stopPropagation();
    suTab(tb.dataset.sutab);
  },
  true
);
document.addEventListener('click', e => {
  const t = e.target.closest(
    '[data-id],[data-pile],[data-atk],[data-star],[data-play],[data-charge],[data-dest],[data-tab],[data-dbg],[data-do],[data-mode],[data-fxa],[data-wact],[data-insp],[data-fxskip],[data-fxc],[data-fxm],[data-fxp],[data-fxy],[data-fxb],[data-fxo],[data-adj],[data-cry],[data-lock],[data-ce],[data-g],[data-move],[data-ready]'
  );
  const inKeep = e.target.closest(
      '#cardmenu,#swiftnote,#swiftpick,#actbar,#drawer,#start,#win,#fxconfirm,#pilemd,#pv'
    ),
    clearSel =
      !!ui.sel &&
      !inKeep &&
      !(
        t &&
        (t.dataset.id !== undefined || (t.dataset.dest !== undefined && ui.mode === 'attack'))
      );
  if (clearSel || (!t && ui.mode === 'attack' && !inKeep)) {
    ui.sel = null;
    ui.menu = null;
    if (ui.mode === 'attack') ui.mode = null;
    render();
  }
  if (!t) return;
  const d = t.dataset;
  if (d.atk !== undefined) {
    if (t.getAttribute('aria-disabled')) {
      ui.msg = t.dataset.why;
      ui.err = true;
      return render();
    }
    ui.mode = 'attack';
    ui.msg = '';
    ui.err = false;
    return render();
  }
  if (d.play !== undefined) {
    if (t.getAttribute('aria-disabled')) {
      ui.msg = t.dataset.why;
      ui.err = true;
      return render();
    }
    const f = safeFind(d.play);
    if (!f) return render();
    const c = f.c;
    ui.msg = '';
    ui.err = false;
    if (c.type === 'hire') {
      ui.sel = null;
      ui.menu = null;
      return D({ t: 'recruit', id: c.id });
    }
    const o = GQ.legalResp(S, S.cur).filter(r => r.id === c.id);
    if (o.length > 1) {
      ui.menu = 'pick';
      return render();
    }
    if (o.length === 1) {
      ui.menu = null;
      return click1(o[0]);
    }
    ui.menu = null;
    ui.mode = 'action';
    return render();
  }
  if (d.charge !== undefined) {
    if (t.getAttribute('aria-disabled')) {
      ui.msg = t.dataset.why;
      ui.err = true;
      return render();
    }
    ui.sel = null;
    ui.menu = null;
    return D({ t: 'charge', id: +d.charge || d.charge });
  }
  if (d.star !== undefined) {
    if (t.getAttribute('aria-disabled')) {
      ui.msg = t.dataset.why;
      ui.err = true;
      return render();
    }
    const f = safeFind(d.star),
      o = f ? starOpts(f.c) : [];
    if (o.length > 1) {
      ui.menu = 'star';
      return render();
    }
    const x = o[0];
    if (!x) return render();
    ui.menu = null;
    if (x.k === 'cap') {
      ui.mode = f.c.fx === 'ward' ? 'rdy2' : f.c.fx === 'send' ? 'send' : 'boost';
      return render();
    }
    return click1(x);
  }
  if (d.dest !== undefined) {
    const did = 'dest' + d.dest;
    if (
      S.fx.ask &&
      ['target', 'discard'].includes(S.fx.ask.k) &&
      !isAI(S.fx.ask.pi) &&
      S.fx.ask.legal.includes(did)
    )
      return D({ t: 'fxTarget', id: did });
    if (ui.mode === 'fxa' && ui.fxa && ui.fxLegal && ui.fxLegal.includes(did)) {
      const k = ui.fxa;
      k.tg[k.slots[k.i]] = did;
      k.i++;
      return fxaAdvance();
    }
    if (ui.mode === 'attack' && ui.sel && +d.dest !== S.cur) {
      const id = ui.sel;
      ui.sel = null;
      return D({ t: 'attackDest', id });
    }
    return;
  }
  if (d.tab) {
    ui.tab = d.tab;
    ui.drawer = true;
    return render();
  }
  if (d.dbg) {
    ui.debug = !ui.debug;
    return render();
  }
  if (d.fxc !== undefined) return D({ t: 'fxConfirm', yes: d.fxc === '1' });
  if (d.fxm !== undefined) return D({ t: 'fxMode', i: +d.fxm });
  if (d.fxy) {
    ui.swPick = true;
    return render();
  }
  if (d.fxb) {
    ui.swPick = false;
    return render();
  }
  if (d.fxp) {
    ui.swPick = false;
    return D({ t: 'fxPass' });
  }
  if (d.fxo) {
    const k = S.fx.ask;
    ui.ord = (ui.ord || []).concat(+d.fxo);
    if (k && ui.ord.length >= k.items.length) {
      const ids = ui.ord;
      ui.ord = [];
      return D({ t: 'fxOrder', ids });
    }
    return render();
  }
  if (d.insp !== undefined) {
    ui.insp = ui.insp === d.insp ? null : d.insp;
    return render();
  }
  if (d.wact !== undefined) {
    const o = WINACT !== null ? GQ.legalResp(S, WINACT).filter(r => r.id === d.wact) : [];
    if (!o.length) return render();
    if (o.length > 1) {
      ui.menu = 'pick';
      return render();
    }
    ui.menu = null;
    return click1(o[0]);
  }
  if (d.fxskip !== undefined) {
    const k = ui.fxa;
    if (!k) return;
    k.i++;
    return fxaAdvance();
  }
  if (d.fxa) {
    const [id, abid] = d.fxa.split('|');
    return click1({ id, ab: abid });
  }
  if (d.id && S.fx.ask && ['target', 'discard'].includes(S.fx.ask.k) && !isAI(S.fx.ask.pi))
    return D({ t: 'fxTarget', id: d.id });
  if (ui.pile != null && d.id) return;
  {
    const pz = t.closest('.pilez');
    if (pz && (d.id || d.pile !== undefined)) {
      ui.pile = +pz.dataset.pile;
      ui.focusSel = '#pclose';
      return render();
    }
  }
  if (d.id && ui.mode === 'fxa' && ui.fxa) {
    const k = ui.fxa;
    k.tg[k.slots[k.i]] = d.id;
    k.i++;
    return fxaAdvance();
  }
  if (d.id && ui.mode === 'drop' && ui.dropFor && ui.fxLegal && ui.fxLegal.includes(d.id)) {
    const id = ui.dropFor;
    ui.dropFor = null;
    ui.mode = null;
    return D({ t: 'recruit', id, drop: d.id });
  }
  if (d.id) {
    const c = safeFind(d.id);
    if (ui.mode === 'attack' && d.id === ui.sel) {
      ui.mode = null;
      return render();
    }
    if (ui.mode && c && ui.sel) {
      if (ui.mode === 'rdy1') {
        ui.rest = d.id;
        ui.mode = 'rdy2';
        return render();
      }
      const a =
        ui.mode === 'rdy2'
          ? { t: 'capAbility', id: ui.sel, rest: ui.rest, target: d.id }
          : ui.mode === 'attack'
            ? (() => {
                const at = ui.sel;
                ui.sel = null;
                return { t: 'attack', id: at, target: d.id };
              })()
            : ui.mode === 'boost' || ui.mode === 'send'
              ? { t: 'capAbility', id: ui.sel, target: d.id }
              : { t: 'action', id: ui.sel, target: d.id };
      return D(a);
    }
    ui.sel = d.id;
    ui.menu = null;
    return render();
  }
  if (d.do === 'fxdecline') return D({ t: 'fxTarget', decline: true });
  if (d.do && t.getAttribute('aria-disabled') === 'true') {
    ui.msg = t.dataset.why || 'Not available right now';
    ui.err = true;
    return render();
  }
  if (d.do) {
    const a = { t: d.do };
    if (d.do === 'recruit' || d.do === 'attackDest' || d.do === 'charge') a.id = ui.sel;
    if (d.do === 'block') a.blocker = ui.sel;
    return D(a);
  }
  if ('mode' in d) {
    ui.mode = d.mode || null;
    return render();
  }
  if (d.adj) {
    const [p, k, v] = d.adj.split('|');
    return D({ t: 'adj', pi: +p, key: k, d: +v });
  }
  if (d.cry) {
    const [p, v] = d.cry.split('|');
    return D({ t: 'crystal', pi: +p, d: +v });
  }
  if (d.lock) return D({ t: 'lock', pi: +d.lock });
  if (d.ce) {
    const [k, v] = d.ce.split('|');
    return D({ t: 'card', id: ui.sel, k, v: v === 'true' ? true : v === 'false' ? false : +v });
  }
  if (d.ready) return D({ t: 'ready', id: ui.sel });
  if (d.move) return D({ t: 'move', id: ui.sel, zone: $('mv').value });
  if (d.g) {
    const g = d.g,
      pref = () => {
        applyPrefs();
        LS.set('gq.fs', ui.fs);
        LS.set('gq.cs', ui.cs);
        LS.set('gq.hc', ui.hc);
        render();
      };
    if (g === 'view') {
      try {
        const h = viewHash(d.to);
        if (location.hash !== h) location.hash = h;
      } catch (e) {}
      return goView(d.to);
    }
    if (g === 'cardfilter') {
      ui.cardFilter = d.f;
      return landSetGrid();
    }
    if (g === 'cardopen') return landOpen(d.k);
    if (g === 'cardclose') return landClose();
    if (g === 'cardnav') return landNav(+d.dir);
    if (g === 'fac') return landFac(d.f);
    if (g === 'keep') return;
    if (g === 'capflip') {
      const i = +d.pi;
      ui.capFlip[i] = !ui.capFlip[i];
      if (document.body.classList.contains('mob') && S.players[i].capz.length)
        ui.insp = S.players[i].capz[0].id; // on a phone, show the card itself
      render();
      if (d.cid && !document.body.classList.contains('mob')) showPv(d.cid, ui.pvx);
      else hidePv();
      return;
    }
    if (g === 'rnddeck') {
      /* a random deck for each player, picked separately, so a mirror match can come up (1 in 2 with two decks) */
      const ks = Object.keys(S.cfg.decks);
      [0, 1].forEach(i => {
        const r = document.querySelector(
          'input[name="d' + i + '"][value="' + ks[Math.floor(Math.random() * ks.length)] + '"]'
        );
        if (r) r.checked = true;
      });
      return suSync();
    }
    if (g === 'sound') {
      LS.set('gq.sound', !sfxOn());
      if (sfxOn()) SFX.play(['charge']); // a click is a tap, so this one is allowed to sound
      return render();
    }
    if (g === 'look') {
      LS.set('gq.look', lookNew() ? 'classic' : 'new');
      document.body.classList.toggle('mk', lookNew());
      return render();
    }
    if (g === 'errata') {
      LS.set('gq.errata', !errataOn());
      return render();
    }
    if (g === 'swp') {
      /* each player has their own switch (hotseat has one per player, otherwise it is just yours). It cycles Auto, Off, On, like Master Duel's switch. */
      const sd = t.dataset.seat === undefined ? swpSeats()[0] : +t.dataset.seat,
        nx = { auto: 'off', off: 'on', on: 'auto' }[ui.swp[sd]] || 'auto';
      ui.swp[sd] = nx;
      if (swpSeats().length === 1) {
        ui.swp[1 - sd] =
          nx; /* one human: the setting follows you into the next game whichever seat you get */
        LS.set('gq.swp', nx);
      }
      ui.swPick = false;
      const who = swpSeats().length > 1 ? S.players[sd].name + ': ' : '';
      ui.msg =
        who +
        {
          auto: 'Swift prompt Auto: you are asked when you can respond to what your opponent does. Hold Shift to be asked at every chance.',
          off: 'Swift prompt Off: you will not be asked, so Swift effects and Counter Attacks are skipped.',
          on: 'Swift prompt On: you are asked at every chance to use a Swift effect or Counter Attack, on your turn too.',
        }[nx];
      ui.err = false;
      return render();
    }
    if (g === 'drawer') {
      ui.drawer = !ui.drawer;
      ui.focusSel = ui.drawer ? '#dclose' : '#dtog';
      return render();
    }
    if (g === 'undo' && NET.on) {
      ui.msg = 'Undo is off in online games.';
      ui.err = true;
      return render();
    }
    if (g === 'undo') {
      if (!hist.length) return;
      FXQ.atk = null;
      S = JSON.parse(hist.pop());
      ui.msg = 'Undone';
      ui.err = false;
      ui.aiStop = false;
      return render();
    }
    if (g === 'new' || g === 'newgame2') {
      FXQ.atk = null;
      ui.start = true;
      if (S.winner !== null) ui.winDismissed = true;
      ui.focusSel = 'input[name="mode"]:checked';
      return render();
    }
    if (g === 'stk') {
      ui.stkOpen = !stkOpen();
      return render();
    }
    if (g === 'rematch') return rematch();
    if (g === 'dllog') return downloadLog();
    if (g === 'cplog') return copyLog();
    if (g === 'mull') {
      const take = d.take === '1';
      return D({
        t: 'mulligan',
        pi: S.cur,
        take,
        seed: take ? Math.floor(Math.random() * 4294967296) : undefined,
      });
    }
    if (g === 'concede') {
      // two presses: the first arms the button for 4 seconds, the second gives up the game
      if (!ui.cc) {
        ui.cc = true;
        setTimeout(() => {
          if (ui.cc) {
            ui.cc = false;
            render();
          }
        }, 4000);
        return render();
      }
      ui.cc = false;
      const me = localSeat();
      return me === null ? render() : D({ t: 'concede', pi: me });
    }
    if (g === 'rejoin') return netRejoin();
    if (g === 'forget') {
      ui.rejoin = null;
      try {
        localStorage.removeItem('gq.net');
      } catch (e) {}
      return render();
    }
    if (g === 'startgame') return startFromForm();
    if (g === 'cancelstart') {
      ui.start = false;
      return render();
    }
    if (g === 'dismisswin') {
      ui.winDismissed = true;
      ui.focusSel = '#dtog';
      return render();
    }
    if (g === 'artclear') {
      artClear();
      return;
    }
    if (g === 'pileclose') {
      ui.pile = null;
      ui.focusSel = '[data-pile]';
      return render();
    }
    if (g === 'pause') {
      ui.paused = !ui.paused;
      return render();
    }
    if (g === 'step') {
      clearTimeout(ui.t);
      return aiStep();
    }
    if (g === 'size+') {
      ui.fs = Math.min(24, ui.fs + 1);
      return pref();
    }
    if (g === 'size-') {
      ui.fs = Math.max(12, ui.fs - 1);
      return pref();
    }
    if (g === 'card+') {
      ui.cs = Math.min(1.5, +(ui.cs + 0.1).toFixed(1));
      return pref();
    }
    if (g === 'card-') {
      ui.cs = Math.max(0.8, +(ui.cs - 0.1).toFixed(1));
      return pref();
    }
    if (g === 'contrast') {
      ui.hc = !ui.hc;
      return pref();
    }
    if (g === 'deck') {
      try {
        D({ t: 'cfg', k: 'decks', v: JSON.parse($('dk').value) });
      } catch (x) {
        ui.msg = 'Bad deck JSON: ' + x.message;
        ui.err = true;
        render();
      }
      return;
    }
    if (g === 'aihand') {
      S.ai.show = !S.ai.show;
      return render();
    }
    if (g === 'save') {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })
      );
      a.download = 'grand-quest-state.json';
      a.click();
      return;
    }
    if (g === 'export') {
      $('io').value = JSON.stringify(S, null, 1);
      return;
    }
    if (g === 'load' && NET.on) {
      ui.msg = 'Loading a state is off in online games.';
      ui.err = true;
      return render();
    }
    if (g === 'load') {
      try {
        const n = GQ.migrate(JSON.parse($('io').value));
        if (!n.players || !n.cfg) throw Error('Not a valid state');
        hist.push(JSON.stringify(S));
        S = n;
        ui.msg = 'Loaded';
        ui.err = false;
        ui.aiStop = false;
        $('io').value = '';
      } catch (x) {
        ui.msg = 'Load failed: ' + x.message;
        ui.err = true;
      }
      return render();
    }
    if (g === 'tests') {
      ui.tests = runTests();
      return render();
    }
    if (g === 'drawman') return D({ t: 'draw' });
    if (g === 'phase') return D({ t: 'phase', v: 'main' });
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'mode' || t.name === 'd0' || t.name === 'd1') {
    suSync();
    return;
  }
  if (t.id === 'lay') {
    LS.set('gq.layout', t.value);
    applyLayout();
    return render();
  }
  if (t.id === 'spd') {
    ui.speed = t.value;
    LS.set('gq.speed', ui.speed);
    return render();
  }
  const k = t.dataset && t.dataset.cfg;
  if (k)
    D({
      t: 'cfg',
      k,
      v: t.type === 'checkbox' ? t.checked : t.tagName === 'SELECT' ? t.value : +t.value,
    });
});
// The Captain preview holds a Flip button, so it stays up while the mouse travels to it.
let pvT = 0;
document.addEventListener('mouseover', e => {
  if (document.body.classList.contains('mob')) return;
  const pv = $('pv');
  if (e.target.closest && e.target.closest('#pv')) {
    clearTimeout(pvT);
    return;
  }
  const t = e.target.closest && e.target.closest('.medal[data-pv],.slot[data-id],.gem[data-id]');
  const go = () => {
    if (t && !t.closest('#mull')) {
      ui.pvx = e.clientX;
      showPv(t.dataset.pv || t.dataset.id, e.clientX);
    } else hidePv();
  };
  clearTimeout(pvT);
  if (
    pv &&
    pv.classList.contains('cap') &&
    !(t && t.dataset.id === (pv.querySelector('[data-cid]') || {}).dataset?.cid)
  ) {
    pvT = setTimeout(go, 180);
  } else go();
});
document.addEventListener('mouseout', e => {
  const pv = $('pv');
  if (
    e.target.closest &&
    e.target.closest('#pv') &&
    !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('#pv'))
  ) {
    clearTimeout(pvT);
    hidePv();
  }
});
document.addEventListener('focusin', e => {
  if (document.body.classList.contains('mob')) return;
  if (e.target.closest && e.target.closest('#pv')) return;
  const t = e.target.closest && e.target.closest('.slot[data-id],.gem[data-id]');
  if (t) {
    const r = t.getBoundingClientRect();
    showPv(t.dataset.id, r.left + r.width / 2);
  } else hidePv();
});
document.addEventListener('mouseleave', hidePv);
document.addEventListener('dragover', e => {
  const d = e.target.closest && e.target.closest('#drop');
  if (d) {
    e.preventDefault();
    d.classList.add('over');
  }
});
document.addEventListener('dragleave', e => {
  const d = e.target.closest && e.target.closest('#drop');
  if (d) d.classList.remove('over');
});
document.addEventListener('drop', e => {
  const d = e.target.closest && e.target.closest('#drop');
  if (d) {
    e.preventDefault();
    artFiles(e.dataTransfer.files);
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'artin') artFiles(e.target.files);
});

// PAGE ADDRESSES. Every page has its own link: #/ (home), #/cards, #/play. The browser's back and forward buttons move between them.
const viewHash = v => (v === 'game' ? '#/play' : v === 'cards' ? '#/cards' : '#/');
const hashView = h =>
  /^#\/?cards/i.test(h) ? 'cards' : /^#\/?play|^#join=/i.test(h) ? 'game' : 'home';
const VIEW_TITLE = {
  home: 'Quest Fingering A',
  cards: 'Cards - Quest Fingering A',
  game: 'Quest Fingering A',
};
function goView(v) {
  ui.view = v;
  document.title = VIEW_TITLE[v];
  if (v === 'game') {
    document.body.classList.remove('landv');
    applyLayout();
  }
  scrollTo(0, 0);
  hidePv();
  render();
}
addEventListener('hashchange', () => {
  const v = hashView(location.hash);
  if (v !== ui.view) goView(v);
});
