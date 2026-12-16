// ANIMATIONS. Nothing here changes the game; it only decorates what render() already drew.
// fxNote() is called before the redraw, fxAfter() after it. FXQ (in ui-state.js) holds the queue.

/* Destination damage animation: the number counts down, the bar drains (with a red trail), the zone flashes, and the lost amount floats up */
// The Destination values at the previous redraw, to see what changed.
let LASTD = null;
/* Instant-recovery breach: the bar drains to 0 (red trail), then refills to full */
// Instant-recovery breach: the bar drains to 0 (red trail), then refills to full.
function breachFx(z, p, prev, cur) {
  const max = p.dest.max || 1,
    dv = z.querySelector('.dv'),
    fl = z.querySelector('.fl'),
    gh = z.querySelector('.gh');
  const cnt = (a, b, d0, dur) => {
    if (!dv) return;
    const t0 = performance.now() + d0;
    const step = t => {
      if (t < t0) {
        requestAnimationFrame(step);
        return;
      }
      const k = Math.min(1, (t - t0) / dur),
        e = 1 - Math.pow(1 - k, 3);
      dv.textContent = Math.round(a + (b - a) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    dv.textContent = a;
    requestAnimationFrame(step);
  };
  if (fl) {
    fl.style.transition = 'none';
    fl.style.width = (prev / max) * 100 + '%';
  }
  if (gh) {
    gh.style.transition = 'none';
    gh.style.display = 'block';
    gh.style.width = (prev / max) * 100 + '%';
  }
  void z.offsetWidth;
  if (fl) {
    fl.style.transition = 'width .45s cubic-bezier(.4,0,.8,.5)';
    fl.style.width = '0%';
  }
  if (gh) {
    gh.style.transition = 'width .6s ease .35s';
    gh.style.width = '0%';
  }
  cnt(prev, 0, 0, 450);
  setTimeout(() => {
    if (fl) {
      fl.style.transition = 'width .55s cubic-bezier(.2,.7,.2,1)';
      fl.style.width = (cur / max) * 100 + '%';
    }
    cnt(0, cur, 0, 550);
    z.classList.remove('hit');
    z.classList.add('heal');
    const g = document.createElement('span');
    g.className = 'dmgfx dm-g';
    g.textContent = '+' + cur;
    z.appendChild(g);
    setTimeout(() => g.remove(), 1100);
  }, 520);
  z.classList.add('hit');
  setTimeout(() => z.classList.remove('hit', 'heal'), 1200);
  const f = document.createElement('span');
  f.className = 'dmgfx dm-l';
  f.textContent = '\u2212' + prev;
  z.appendChild(f);
  setTimeout(() => f.remove(), 1100);
}
// Destination damage: the number counts down, the bar drains, the zone flashes.
function destFx() {
  const key = S.log[0] || '';
  if (!LASTD || LASTD.key !== key) {
    LASTD = { key, v: S.players.map(p => p.dest.cur), b: S.players.map(p => p.dest.brc || 0) };
    FXQ.dh = {};
    return;
  }
  const rm = matchMedia('(prefers-reduced-motion: reduce)').matches,
    zOf = i => document.querySelector('.side.p' + i + ' .dz');
  /* hold the OLD health on screen until the attack animation has landed, then play the drain */
  const freeze = (i, prev) => {
    const z = zOf(i),
      p = S.players[i];
    if (!z) return;
    const max = p.dest.max || 1,
      dv = z.querySelector('.dv'),
      fl = z.querySelector('.fl'),
      gh = z.querySelector('.gh');
    if (dv) dv.textContent = prev;
    if (fl) {
      fl.style.transition = 'none';
      fl.style.width = (prev / max) * 100 + '%';
    }
    if (gh) gh.style.display = 'none';
    const tg = z.querySelector('.tag.st');
    if (tg && prev > 0) tg.style.display = 'none';
  };
  const play = (i, prev, cur, breach) => {
    const z = zOf(i),
      p = S.players[i];
    if (!z) return;
    z.querySelectorAll('.tag.st').forEach(t => (t.style.display = ''));
    if (breach) {
      breachFx(z, p, prev, cur);
      return;
    }
    const max = p.dest.max || 1,
      dv = z.querySelector('.dv'),
      fl = z.querySelector('.fl'),
      gh = z.querySelector('.gh'),
      pp = (prev / max) * 100,
      np = (cur / max) * 100,
      loss = prev > cur;
    if (fl) {
      fl.style.transition = 'none';
      fl.style.width = pp + '%';
    }
    if (gh) {
      gh.style.transition = 'none';
      gh.style.display = loss ? 'block' : 'none';
      gh.style.width = pp + '%';
    }
    void z.offsetWidth;
    if (fl) {
      fl.style.transition = 'width .75s cubic-bezier(.2,.7,.2,1)';
      fl.style.width = np + '%';
    }
    if (gh && loss) {
      gh.style.transition = 'width .9s ease .5s';
      gh.style.width = np + '%';
    }
    if (dv) {
      const t0 = performance.now(),
        dur = 750;
      dv.textContent = prev;
      const step = t => {
        const k = Math.min(1, (t - t0) / dur),
          e = 1 - Math.pow(1 - k, 3);
        dv.textContent = Math.round(prev + (cur - prev) * e);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    z.classList.add(loss ? 'hit' : 'heal');
    setTimeout(() => z.classList.remove('hit', 'heal'), 800);
    const f = document.createElement('span');
    f.className = 'dmgfx ' + (loss ? 'dm-l' : 'dm-g');
    f.textContent = (loss ? '−' : '+') + Math.abs(cur - prev);
    z.appendChild(f);
    setTimeout(() => f.remove(), 1100);
  };
  FXQ.dh = FXQ.dh || {};
  S.players.forEach((p, i) => {
    const prev = LASTD.v[i],
      cur = p.dest.cur,
      pb = LASTD.b[i] || 0,
      bc = p.dest.brc || 0,
      z = zOf(i);
    LASTD.v[i] = cur;
    LASTD.b[i] = bc;
    const pend = FXQ.dh[i];
    if (pend && performance.now() < pend.start) {
      freeze(i, pend.prev);
    } /* re-rendered while waiting: keep showing the old value */
    if (!z || rm) return;
    const breach = bc > pb;
    if (!breach && prev === cur) return;
    const d = FXQ.hitT || 0;
    if (d > 0) {
      const from = pend && performance.now() < pend.start ? pend.prev : prev;
      FXQ.dh[i] = { prev: from, start: performance.now() + d };
      freeze(i, from);
      setTimeout(() => {
        if (FXQ.dh[i] && FXQ.dh[i].start <= performance.now() + 5) {
          const pr = FXQ.dh[i].prev;
          delete FXQ.dh[i];
          play(i, pr, S.players[i].dest.cur, breach);
        }
      }, d);
      FXQ.until = Math.max(FXQ.until, performance.now() + d + 1000);
    } else play(i, prev, cur, breach);
  });
}

/* ---------- combat lunge + Wayside flight animations (cosmetic only; skipped for Instant speed and reduced motion) ---------- */
const FXQ = { old: new Map(), pz: null, hide: new Set(), atk: null, until: 0, hold: new Map() };
// Hides a Wayside pile while a card is still flying to it, so it lands at the right moment.
const fxHold = (pi, d) => {
  FXQ.hold.set(pi, (FXQ.hold.get(pi) || 0) + d);
  const e = document.querySelector('.side.p' + pi + ' .pilez .pstack');
  if (e) e.style.visibility = FXQ.hold.get(pi) > 0 ? 'hidden' : '';
};
// Animation speed multiplier from the Speed setting.
const fxScale = () => ({ slow: 1.4, normal: 1, fast: 0.55, instant: 0 })[ui.speed] ?? 1;
// Are animations on (not instant, not paused)?
const fxOn = () =>
  !matchMedia('(prefers-reduced-motion: reduce)').matches && fxScale() > 0 && !ui.start;
// CSS selector for one card's slot on the board.
const fxSel = id => '#board .slot[data-id="' + id + '"]';
// Records where every card is on screen before a redraw, so we can animate to the new place.
function fxSnap() {
  FXQ.old = new Map();
  document.querySelectorAll('#board .slot[data-id]').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width < 4) return;
    const cs = getComputedStyle(el);
    const cd = el.querySelector('.card');
    FXQ.old.set(el.dataset.id, {
      r,
      html: el.outerHTML,
      w: el.offsetWidth,
      h: el.offsetHeight,
      cw: cd ? cd.offsetWidth : el.offsetWidth,
      ch: cd ? cd.offsetHeight : el.offsetHeight,
      fs: cs.fontSize,
      tf: cs.transform === 'none' ? '' : cs.transform,
    });
  });
}
// Records what action is about to happen (and the state before it) for feedback animations.
function fxSnapState(B, a) {
  try {
    if (['adj', 'crystal', 'lock', 'card', 'ready', 'move', 'end'].includes(a.t)) {
      FXQ.snap = null;
      return;
    }
    const m = new Map();
    B.players.forEach((p, i) =>
      ['bg', 'capz'].forEach(z =>
        p[z].forEach((c, ix) =>
          m.set(String(c.id), {
            ix,
            live: GQ.st(c) - (c.dmg || 0),
            st: GQ.st(c),
            pi: i,
            z,
            type: c.type,
            name: c.name,
            cap: !!c.cap,
          })
        )
      )
    );
    FXQ.snap = {
      m,
      tre: B.players.map(p => p.treasure),
      cur: B.cur,
      turn: B.turn,
      dest: B.players.map(p => p.dest.cur),
    };
  } catch (e) {
    FXQ.snap = null;
  }
}
// Called for every action: remembers attacks and snapshots for the animation that follows the redraw.
function fxNote(a, B) {
  fxSnapState(B, a);
  FXQ.redeal = a.t === 'mulligan' && a.take ? { pi: a.pi } : null;
  try {
    if (a.t === 'attack') FXQ.atk = { id: String(a.id), target: String(a.target) };
    else if (a.t === 'attackDest') {
      if (!S.pending) FXQ.atk = { id: String(a.id), target: 'dest' + (1 - B.cur) };
    } else if (a.t === 'block' && B.pending)
      FXQ.atk = { id: String(B.pending.att), target: String(a.blocker) };
    else if (a.t === 'decline' && B.pending)
      FXQ.atk = {
        id: String(B.pending.att),
        target: B.pending.target ? String(B.pending.target) : 'dest' + (1 - B.cur),
      };
  } catch (e) {
    FXQ.atk = null;
  }
}
// A temporary copy of a card used to animate it flying away.
function fxGhost(o) {
  const g = document.createElement('div');
  g.className = 'fxghost';
  g.style.cssText =
    'left:' +
    o.r.left +
    'px;top:' +
    o.r.top +
    'px;width:' +
    o.r.width +
    'px;height:' +
    o.r.height +
    'px';
  g.innerHTML = o.html;
  const el = g.firstElementChild;
  el.removeAttribute('data-id');
  el.style.cssText +=
    ';visibility:visible;--cw:' +
    (o.cw || o.w) +
    'px;--ch:' +
    (o.ch || o.h) +
    'px;width:' +
    o.w +
    'px;height:' +
    o.h +
    'px;font-size:' +
    o.fs +
    ';transform:translate(-50%,-50%) ' +
    o.tf;
  document.body.appendChild(g);
  return g;
}
// Centre point of a rectangle.
const fxC = r => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
// Expanding ring effect on card c.
function fxRing(c, k) {
  const mk = (sz, dur, col) => {
    const e = document.createElement('div');
    e.className = 'fxring';
    e.style.cssText =
      'left:' +
      (c.x - sz / 2) +
      'px;top:' +
      (c.y - sz / 2) +
      'px;width:' +
      sz +
      'px;height:' +
      sz +
      'px;border-color:' +
      col;
    document.body.appendChild(e);
    e.animate(
      [
        { transform: 'scale(.2)', opacity: 1 },
        { transform: 'scale(1.5)', opacity: 0 },
      ],
      { duration: dur * k, easing: 'cubic-bezier(.1,.7,.3,1)' }
    ).onfinish = () => e.remove();
  };
  mk(70, 380, '#ffe38a');
  mk(40, 260, '#fff');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * 6.283 + Math.random() * 0.5,
      d = 34 + Math.random() * 26,
      e = document.createElement('div');
    e.className = 'fxspk';
    e.style.cssText = 'left:' + (c.x - 3) + 'px;top:' + (c.y - 3) + 'px';
    document.body.appendChild(e);
    e.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        {
          transform: 'translate(' + Math.cos(a) * d + 'px,' + Math.sin(a) * d + 'px) scale(.2)',
          opacity: 0,
        },
      ],
      { duration: 340 * k, easing: 'ease-out' }
    ).onfinish = () => e.remove();
  }
}
// Where a departing card ends up: its owner's Wayside pile, or its new place on the field.
function fxPlace(d) {
  /* where a departing card ends up: its owner's Wayside pile, or its new place on the field (e.g. a Captain returning to the Captain zone) */
  if (d.pile !== undefined) {
    const pile = document.querySelector('.side.p' + d.pile + ' .pilez');
    return pile ? { r: pile.getBoundingClientRect(), pile: d.pile, rot: true } : null;
  }
  const el = document.querySelector(fxSel(d.id));
  return el ? { r: el.getBoundingClientRect(), el, rot: false } : null;
}
// The landing effect when a flying card arrives.
function fxLand(g, d, pl, k) {
  if (d.pile !== undefined) {
    fxHold(d.pile, -1);
    if (pl && pl.pile !== undefined) {
      const pile = document.querySelector('.side.p' + d.pile + ' .pilez');
      if (pile)
        pile.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }],
          { duration: 200 * k }
        );
    }
  } else {
    FXQ.hide.delete(d.id);
    const e = document.querySelector(fxSel(d.id));
    if (e) e.style.visibility = '';
  }
  g.remove();
}
// Hides the real card while its ghost flies.
function fxHoldOn(d) {
  if (d.pile !== undefined) fxHold(d.pile, 1);
  else {
    FXQ.hide.add(d.id);
    const e = document.querySelector(fxSel(d.id));
    if (e) e.style.visibility = 'hidden';
  }
}
// Animates a card flying from its old place to its new one.
function fxFly(id, d, delay, k) {
  const o = FXQ.old.get(id),
    pl = fxPlace(d);
  if (!o || !pl) return;
  const g = fxGhost(o),
    gc = fxC(o.r),
    pc = fxC(pl.r),
    sc = pl.rot ? Math.max(0.25, Math.min(0.9, (pl.r.height * 0.8) / o.r.height)) : 1,
    dur = 560 * k;
  const end =
    'translate(' +
    (pc.x - gc.x) +
    'px,' +
    (pc.y - gc.y) +
    'px) scale(' +
    sc +
    ')' +
    (pl.rot ? ' rotate(14deg)' : '');
  g.animate(
    [
      { transform: 'translate(0,0)', opacity: 1 },
      { transform: 'translate(-6px,0)', opacity: 1, offset: 0.08 },
      { transform: 'translate(5px,0)', opacity: 1, offset: 0.16 },
      { transform: 'translate(0,0)', opacity: 1, offset: 0.24 },
      { transform: end, opacity: pl.rot ? 0.85 : 1 },
    ],
    { duration: dur + 260 * k, delay, easing: 'ease-in', fill: 'both' }
  ).onfinish = () => fxLand(g, d, pl, k);
  FXQ.until = Math.max(FXQ.until, performance.now() + delay + dur + 260 * k);
  fxHoldOn(d);
}
// The attacker lunges at its target; returns how long that takes.
function fxLunge(at, dd, shake, k) {
  const o = FXQ.old.get(at.id);
  if (!o) return 0;
  let tr,
    tel = null;
  if (at.target.startsWith('dest')) {
    tel = document.querySelector('.side.p' + at.target.slice(4) + ' .dz');
    tr = tel && tel.getBoundingClientRect();
  } else {
    const to = FXQ.old.get(at.target);
    tel = shake ? document.querySelector(fxSel(at.target)) : null;
    /* aim at where the target stood BEFORE the action */ tr = to
      ? to.r
      : tel && tel.getBoundingClientRect();
  }
  if (!tr) return 0;
  const g = fxGhost(o),
    ac = fxC(o.r),
    tc = fxC(tr);
  let dx = tc.x - ac.x,
    dy = tc.y - ac.y;
  const L = Math.hypot(dx, dy) || 1,
    gap = Math.min(L * 0.82, Math.max(0, L - Math.min(o.r.height, tr.height) * 0.45));
  dx = (dx / L) * gap;
  dy = (dy / L) * gap;
  const ux = dx / (gap || 1),
    uy = dy / (gap || 1);
  const dur = 640 * k,
    hit = 0.42;
  FXQ.hide.add(at.id);
  const live = document.querySelector(fxSel(at.id));
  if (live) live.style.visibility = 'hidden';
  let kf = [
    { transform: 'translate(0,0) scale(1)' },
    { transform: 'translate(' + -ux * 14 + 'px,' + -uy * 14 + 'px) scale(1.04)', offset: 0.2 },
    {
      transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.1)',
      offset: hit,
      easing: 'cubic-bezier(.6,0,1,.6)',
    },
    { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(1.1)', offset: hit + 0.07 },
  ];
  let total = dur;
  const pl = dd ? fxPlace(dd) : null;
  if (pl) {
    const pc = fxC(pl.r),
      sc = pl.rot ? Math.max(0.25, Math.min(0.9, (pl.r.height * 0.8) / o.r.height)) : 1;
    kf.push({
      transform:
        'translate(' +
        (pc.x - ac.x) +
        'px,' +
        (pc.y - ac.y) +
        'px) scale(' +
        sc +
        ')' +
        (pl.rot ? ' rotate(14deg)' : ''),
      opacity: pl.rot ? 0.85 : 1,
    });
    total = dur + 520 * k;
    fxHoldOn(dd);
  } else kf.push({ transform: 'translate(0,0) scale(1)' });
  const a = g.animate(kf, { duration: total, easing: 'ease-in-out', fill: 'both' });
  FXQ.until = Math.max(FXQ.until, performance.now() + total);
  const T = total * (pl ? (hit * dur) / total : hit);
  setTimeout(() => {
    fxRing(tc, k);
    if (tel) {
      const sx = Math.abs(dx) >= Math.abs(dy) ? 1 : 0;
      tel.animate(
        [
          { transform: 'translate(0,0)', filter: 'brightness(1)' },
          {
            transform: sx
              ? 'translate(' + Math.sign(dx) * 7 + 'px,0)'
              : 'translate(0,' + Math.sign(dy) * 7 + 'px)',
            filter: 'brightness(1.9) saturate(.6)',
            offset: 0.25,
          },
          { transform: 'translate(0,0)', filter: 'brightness(1)' },
        ],
        { duration: 300 * k }
      );
    }
  }, T);
  a.onfinish = () => {
    FXQ.hide.delete(at.id);
    const l = document.querySelector(fxSel(at.id));
    if (l && !pl) l.style.visibility = '';
    if (pl) fxLand(g, dd, pl, k);
    else g.remove();
  };
  return T;
}
/* ---------- combat feedback: floating numbers, destroy bursts, breach shake, Treasure pop (cosmetic only) ---------- */
// A floating number (damage, +Strength) above card c.
function fxFloat(c, txt, cls, delay, k, big) {
  const e = document.createElement('div');
  e.className = 'fxnum ' + cls;
  e.textContent = txt;
  e.style.cssText =
    'left:' + c.x + 'px;top:' + c.y + 'px;font-size:' + (big || 1.5) + 'rem;visibility:hidden';
  document.body.appendChild(e);
  const a = e.animate(
    [
      { transform: 'translate(-50%,-10%) scale(.4)', opacity: 0, offset: 0 },
      { transform: 'translate(-50%,-60%) scale(1.25)', opacity: 1, offset: 0.18 },
      { transform: 'translate(-50%,-90%) scale(1)', opacity: 1, offset: 0.6 },
      { transform: 'translate(-50%,-190%) scale(.95)', opacity: 0, offset: 1 },
    ],
    { duration: 1100 * k, delay: delay, easing: 'ease-out', fill: 'both' }
  );
  setTimeout(() => {
    e.style.visibility = 'visible';
  }, delay);
  a.onfinish = () => e.remove();
}
// Burst of sparks when a Hire is destroyed.
function fxBoom(c, k, delay) {
  const mk = i => {
    const a = (i / 11) * 6.283 + Math.random() * 0.6,
      d = 26 + Math.random() * 44,
      s = 4 + Math.random() * 6,
      e = document.createElement('div');
    e.className = 'fxemb';
    e.style.cssText =
      'left:' +
      (c.x - s / 2) +
      'px;top:' +
      (c.y - s / 2) +
      'px;width:' +
      s +
      'px;height:' +
      s +
      'px;background:' +
      (i % 3 ? '#ff8a3c' : i % 2 ? '#ffd24d' : '#9aa3b2');
    document.body.appendChild(e);
    e.animate(
      [
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        {
          transform:
            'translate(' + Math.cos(a) * d + 'px,' + (Math.sin(a) * d - 14) + 'px) scale(.2)',
          opacity: 0,
        },
      ],
      { duration: 620 * k, delay, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'both' }
    ).onfinish = () => e.remove();
  };
  for (let i = 0; i < 11; i++) mk(i);
  const r = document.createElement('div');
  r.className = 'fxring';
  r.style.cssText =
    'left:' +
    (c.x - 45) +
    'px;top:' +
    (c.y - 45) +
    'px;width:90px;height:90px;border-color:#ff8a3c';
  document.body.appendChild(r);
  r.animate(
    [
      { transform: 'scale(.2)', opacity: 1 },
      { transform: 'scale(1.4)', opacity: 0 },
    ],
    { duration: 460 * k, delay, easing: 'ease-out', fill: 'both' }
  ).onfinish = () => r.remove();
}
// Shakes the board.
function fxShake(k, delay, mag) {
  const b = document.getElementById('board');
  if (!b) return;
  const m = mag || 7;
  setTimeout(() => {
    b.animate(
      [
        { transform: 'translate(0,0)' },
        { transform: 'translate(' + m + 'px,' + -m / 2 + 'px)' },
        { transform: 'translate(' + -m + 'px,' + m / 2 + 'px)' },
        { transform: 'translate(' + m * 0.6 + 'px,' + m * 0.4 + 'px)' },
        { transform: 'translate(' + -m * 0.5 + 'px,' + -m * 0.3 + 'px)' },
        { transform: 'translate(0,0)' },
      ],
      { duration: 420 * k, easing: 'ease-out' }
    );
    const f = document.createElement('div');
    f.className = 'fxflash';
    document.body.appendChild(f);
    f.animate([{ opacity: 0.0 }, { opacity: 0.55, offset: 0.2 }, { opacity: 0 }], {
      duration: 520 * k,
    }).onfinish = () => f.remove();
  }, delay);
}
/* keep an empty slot where a Hire died until its flight to the Wayside is over, then close the gap smoothly, so the row does not jump while the card is still leaving */
// Closes the gap smoothly when a Hire leaves the Battleground.
function fxGap(sn, dis, k) {
  const list = [];
  sn.m.forEach((o, id) => {
    if (o.z === 'bg' && dis.has(id) && FXQ.old.get(id)) list.push({ id, o });
  });
  list.sort((a, b) => a.o.ix - b.o.ix);
  const hold = Math.max(700 * k, FXQ.until - performance.now() + 60);
  list.forEach(({ id, o }) => {
    const cs = document.querySelector('.side.p' + o.pi + ' .zone.field .cs');
    if (!cs) return;
    const r = FXQ.old.get(id).r,
      g = document.createElement('div');
    g.className = 'fxgap';
    g.style.cssText = 'width:' + r.width + 'px;height:1px;flex:0 0 auto';
    const kids = [...cs.children].filter(
      e => !e.classList.contains('fxgap') && !e.classList.contains('empty')
    );
    cs.insertBefore(g, kids[o.ix] || null);
    setTimeout(() => {
      const a = g.animate(
        [
          { width: r.width + 'px', marginRight: '0px' },
          { width: '0px', marginRight: '-7px' },
        ],
        { duration: 280 * k, easing: 'ease-in-out', fill: 'forwards' }
      );
      a.onfinish = () => g.remove();
    }, hold);
  });
}
// Combat feedback: damage numbers, shake, destruction effects after an attack.
function fxFeedback(T, k, prev, dis) {
  const sn = FXQ.snap;
  FXQ.snap = null;
  if (!sn || sn.turn !== S.turn || sn.cur !== S.cur) return;
  fxGap(sn, dis, k);
  const el = id => document.querySelector(fxSel(id)),
    mid = r => ({ x: r.left + r.width / 2, y: r.top + r.height * 0.35 });
  sn.m.forEach((o, id) => {
    if (o.type !== 'hire' && !o.cap) return;
    const now = S.players[o.pi].bg.concat(S.players[o.pi].capz).find(c => String(c.id) === id);
    if (now) {
      const live = GQ.st(now) - (now.dmg || 0),
        dl = live - o.live,
        e = el(id);
      if (!dl || !e) return;
      const big = Math.min(2.4, 1.35 + Math.abs(dl) / 1500);
      fxFloat(
        mid(e.getBoundingClientRect()),
        (dl > 0 ? '+' : '−') + Math.abs(dl),
        dl > 0 ? 'up' : 'dn',
        T,
        k,
        big
      );
    } else if (dis.has(id) && o.z === 'bg') {
      const old = FXQ.old.get(id);
      if (!old) return;
      const c = mid(old.r);
      fxBoom({ x: c.x, y: c.y + old.r.height * 0.15 }, k, T);
      fxFloat(c, 'Destroyed', 'kill', T, k, 1.15);
    }
  });
  S.players.forEach((p, i) => {
    const dt = p.treasure - sn.tre[i];
    if (dt > 0) {
      const o = document.querySelector('.side.p' + i + ' .orbz'),
        r = o && o.getBoundingClientRect();
      if (r) {
        fxFloat(
          { x: r.left + r.width / 2, y: r.top + r.height * 0.3 },
          '+' + dt + ' Treasure',
          'tre',
          T + 250 * k,
          k,
          1.3
        );
        setTimeout(
          () =>
            o.animate(
              [
                { boxShadow: '0 0 0 0 rgba(255,210,77,0)', transform: 'scale(1)' },
                {
                  boxShadow: '0 0 26px 8px rgba(255,210,77,.9)',
                  transform: 'scale(1.06)',
                  offset: 0.35,
                },
                { boxShadow: '0 0 0 0 rgba(255,210,77,0)', transform: 'scale(1)' },
              ],
              { duration: 900 * k }
            ),
          T + 250 * k
        );
      }
    }
    const d0 = sn.dest[i];
    if (d0 > 0 && p.dest.cur === 0) fxShake(k, T, 9);
    else if (d0 !== p.dest.cur && T > 0) fxShake(k, T, 4);
  });
}
// Runs after every redraw: all the animations for what just changed.
function fxAfter() {
  FXQ.hitT = 0;
  fxTurnWatch();
  const now = new Map(),
    dis = new Map();
  S.players.forEach((p, i) => {
    ['bg', 'camp', 'capz'].forEach(z => p[z].forEach(c => now.set(String(c.id), { pi: i, z })));
    p.discard.forEach(c => dis.set(String(c.id), i));
  });
  const prev = FXQ.pz;
  FXQ.pz = now;
  FXQ.hide.forEach(id => {
    const e = document.querySelector(fxSel(id));
    if (e) e.style.visibility = 'hidden';
  });
  FXQ.hold.forEach((n, pi) => {
    if (n > 0) {
      const e = document.querySelector('.side.p' + pi + ' .pilez .pstack');
      if (e) e.style.visibility = 'hidden';
    }
  });
  /* the lunge waits until the attack actually goes through: while an On Attack choice, a confirm prompt, a response window or the effect stack is still open the combat has not happened yet, so the attack stays queued */
  let at = FXQ.atk;
  const fo = S.fx,
    open = !!(
      at &&
      fo &&
      (fo.ask ||
        fo.win ||
        fo.trig.length ||
        fo.placing ||
        fo.stack.length ||
        S.pending ||
        (fo.next && ['attackHire', 'attackDest', 'block'].includes(fo.next.k)))
    );
  if (open) at = null;
  else FXQ.atk = null;
  if (!fxOn() || !prev) {
    FXQ.snap = null;
    fxDraws(prev || new Map());
    return;
  }
  const k = fxScale();
  let T = 0;
  /* a card that left the field this action: Wayside, or another field zone (a Captain going back to the Captain zone) */
  const gone = id => {
    const p = prev.get(id);
    if (!p || !FXQ.old.has(id)) return null;
    if (dis.has(id)) return { pile: dis.get(id) };
    const n = now.get(id);
    return n && n.z !== p.z ? { id } : null;
  };
  if (at && FXQ.old.has(at.id)) {
    const tp = prev.get(at.target),
      tn = now.get(at.target),
      stay = !tp || (tn && tn.z === tp.z && tn.pi === tp.pi);
    T = fxLunge(at, gone(at.id), stay, k);
    if (at.target.startsWith('dest')) FXQ.hitT = T;
  }
  prev.forEach((p, id) => {
    if (at && at.id === id) return;
    const d = gone(id);
    if (d) fxFly(id, d, T, k);
  });
  fxFeedback(T, k, prev, dis);
  fxDraws(prev);
}
/* ---------- drawing cards: the opening deal, mulligan redraws and every later draw fly from the Deck to the hand (cosmetic only) ---------- */
FXQ.hands = null; // ids in each hand at the last redraw
FXQ.gid = null; // the game those ids belong to
FXQ.hideH = new Set(); // 'seat:id' of hand cards still in the air, kept hidden across redraws
FXQ.dealEnd = 0; // when the opening deal lands (the Keep / Mulligan buttons wait for it)
// Is the opening deal still in the air?
const fxDealing = () => performance.now() < FXQ.dealEnd;
// The slot of a card in a player's hand on screen (found by its place in the hand, so face-down hands work too).
function fxHandEl(pi, id) {
  const ix = S.players[pi].hand.findIndex(c => String(c.id) === String(id));
  return ix < 0
    ? null
    : document.querySelectorAll('.side.p' + pi + ' .hand .cs > .slot')[ix] || null;
}
// Keeps cards that are still flying hidden after a redraw rebuilt the hand.
function fxHideHand() {
  FXQ.hideH.forEach(key => {
    const [pi, id] = key.split(':'),
      e = fxHandEl(+pi, id);
    if (e) e.style.visibility = 'hidden';
  });
}
// Flies one card from the Deck to its place in the hand, starting after delay ms.
function fxDrawOne(pi, id, delay, k) {
  const el = fxHandEl(pi, id),
    dk = document.querySelector('.side.p' + pi + ' .deckp');
  if (!el || !dk) return 0;
  const key = pi + ':' + id,
    r = el.getBoundingClientRect(),
    dr = dk.getBoundingClientRect(),
    cd = el.querySelector('.card'),
    dur = 520 * k;
  if (r.width < 4) return 0;
  FXQ.hideH.add(key);
  el.style.visibility = 'hidden';
  const g = fxGhost({
      r,
      html: el.outerHTML,
      w: el.offsetWidth,
      h: el.offsetHeight,
      cw: cd ? cd.offsetWidth : el.offsetWidth,
      ch: cd ? cd.offsetHeight : el.offsetHeight,
      fs: getComputedStyle(el).fontSize,
      tf: '',
    }),
    c0 = fxC(dr),
    c1 = fxC(r),
    dx = c0.x - c1.x,
    dy = c0.y - c1.y,
    arc = Math.min(60, Math.abs(dy) * 0.25) * (dy < 0 ? 1 : -1);
  g.style.visibility = 'hidden';
  g.animate(
    [
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.55) rotate(-10deg)', opacity: 1 },
      {
        transform:
          'translate(' + dx * 0.55 + 'px,' + (dy * 0.55 + arc) + 'px) scale(.85) rotate(-4deg)',
        opacity: 1,
        offset: 0.5,
      },
      { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1 },
    ],
    { duration: dur, delay, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'both' }
  ).onfinish = () => {
    g.remove();
    FXQ.hideH.delete(key);
    const e = fxHandEl(pi, id);
    if (e) e.style.visibility = '';
  };
  setTimeout(() => (g.style.visibility = ''), delay);
  FXQ.until = Math.max(FXQ.until, performance.now() + delay + dur);
  return delay + dur;
}
// Flies a card that was in the hand back into the Deck (a mulligan shuffles the hand back).
function fxReturnOne(pi, id, delay, k) {
  const o = FXQ.old.get(String(id)),
    dk = document.querySelector('.side.p' + pi + ' .deckp');
  if (!o || !dk) return 0;
  const g = fxGhost(o),
    c0 = fxC(o.r),
    c1 = fxC(dk.getBoundingClientRect()),
    dur = 380 * k;
  g.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      {
        transform:
          'translate(' + (c1.x - c0.x) + 'px,' + (c1.y - c0.y) + 'px) scale(.5) rotate(8deg)',
        opacity: 0.4,
      },
    ],
    { duration: dur, delay, easing: 'ease-in', fill: 'both' }
  ).onfinish = () => g.remove();
  FXQ.until = Math.max(FXQ.until, performance.now() + delay + dur);
  return delay + dur;
}
// Called after every redraw: works out which cards were just drawn (or dealt) and animates them.
function fxDraws(prev) {
  if (ui.net && !NET.on) return; // an online room is still waiting for the other player: nothing is dealt yet
  const ids = S.players.map(p => p.hand.map(c => String(c.id))),
    before = FXQ.hands,
    newGame = FXQ.gid !== S.gid,
    redeal = FXQ.redeal;
  FXQ.hands = ids.map(a => new Set(a));
  FXQ.gid = S.gid;
  FXQ.redeal = null;
  if (!fxOn() || ui.start) {
    FXQ.hideH.clear();
    return;
  }
  fxHideHand();
  const k = fxScale(),
    ls = localSeat() === null ? 0 : localSeat(),
    order = [ls, 1 - ls],
    opening = newGame && S.turn === 1 && S.log.length <= 6;
  let seq = [],
    t0 = Math.max(0, FXQ.until - performance.now()),
    step = 190 * k;
  if (opening) {
    t0 = 250 * k;
    step = 150 * k;
    const most = Math.max(...ids.map(a => a.length));
    for (let n = 0; n < most; n++) order.forEach(pi => ids[pi][n] && seq.push([pi, ids[pi][n]]));
  } else if (before && !newGame) {
    if (redeal) {
      /* a mulligan: the old hand flies back into the Deck, then the new one is dealt */
      let ret = 0,
        n = 0;
      (before[redeal.pi] ? [...before[redeal.pi]] : []).forEach(id => {
        if (FXQ.old.has(id)) ret = Math.max(ret, fxReturnOne(redeal.pi, id, n++ * 70 * k, k));
      });
      t0 = Math.max(t0, ret + 80 * k);
      step = 150 * k;
      ids[redeal.pi].forEach(id => seq.push([redeal.pi, id]));
    } else
      order.forEach(pi =>
        ids[pi].forEach(id => {
          if (!before[pi].has(id) && !FXQ.old.has(id) && !prev.has(id)) seq.push([pi, id]);
        })
      );
  }
  let end = 0;
  seq.forEach(([pi, id], i) => (end = Math.max(end, fxDrawOne(pi, id, t0 + i * step, k))));
  if (opening || redeal) {
    FXQ.dealEnd = performance.now() + end;
    if (end) setTimeout(render, end + 30);
  }
}
/* ---------- turn banner: a band that opens across the screen at the start of every turn (cosmetic, never blocks input) ---------- */
// The 'Your turn' banner.
function fxBanner(pi, k) {
  if (ui.net) return;
  const old = document.getElementById('tbanner');
  if (old) old.remove();
  const nm = S.players[pi].name,
    txt = nm === 'You' ? 'Your turn' : nm + "'s turn",
    col = pi === 0 ? '#5ab0ff' : '#ff7d6e';
  const r = document.createElement('div');
  r.id = 'tbanner';
  r.setAttribute('aria-hidden', 'true');
  r.style.setProperty('--tc', col);
  r.innerHTML =
    '<div class="tb-band"><i class="tb-line top"></i><i class="tb-line bot"></i><i class="tb-sheen"></i><div class="tb-txt"><span class="tb-main">' +
    esc(txt) +
    '</span><span class="tb-sub">Turn ' +
    S.turn +
    '</span></div></div>';
  document.body.appendChild(r);
  const band = r.querySelector('.tb-band'),
    L = r.querySelectorAll('.tb-line'),
    sh = r.querySelector('.tb-sheen'),
    tx = r.querySelector('.tb-txt'),
    E = 'cubic-bezier(.2,.8,.2,1)',
    IN = 'cubic-bezier(.5,0,.8,.3)',
    T = 800 * k;
  const A = (el, kf, o) => el.animate(kf, Object.assign({ fill: 'both' }, o));
  const OUT = 'cubic-bezier(.55,0,.9,.4)';
  A(
    r,
    [
      { opacity: 0, easing: 'linear' },
      { opacity: 1, offset: 0.1, easing: 'linear' },
      { opacity: 1, offset: 0.8, easing: 'linear' },
      { opacity: 0 },
    ],
    { duration: T, easing: 'linear' }
  );
  A(
    band,
    [
      { transform: 'scaleY(.04)', opacity: 0, easing: E },
      { transform: 'scaleY(1)', opacity: 1, offset: 0.22, easing: 'linear' },
      { transform: 'scaleY(1)', opacity: 1, offset: 0.7, easing: OUT },
      { transform: 'scaleY(.04)', opacity: 0 },
    ],
    { duration: T, easing: 'linear' }
  );
  L.forEach(l =>
    A(
      l,
      [
        { transform: 'scaleX(0)', easing: E },
        { transform: 'scaleX(1)', offset: 0.34, easing: 'linear' },
        { transform: 'scaleX(1)', offset: 0.7, easing: OUT },
        { transform: 'scaleX(0)' },
      ],
      { duration: T, easing: 'linear' }
    )
  );
  A(
    tx,
    [
      { transform: 'translateX(-70px)', opacity: 0, filter: 'blur(8px)', easing: E },
      { transform: 'translateX(0)', opacity: 1, filter: 'blur(0)', offset: 0.32, easing: 'linear' },
      { transform: 'translateX(16px)', opacity: 1, filter: 'blur(0)', offset: 0.7, easing: OUT },
      { transform: 'translateX(90px)', opacity: 0, filter: 'blur(8px)' },
    ],
    { duration: T, easing: 'linear' }
  );
  A(
    sh,
    [
      { transform: 'translateX(-130%) skewX(-18deg)', opacity: 0, easing: 'ease-in-out' },
      { opacity: 0.9, offset: 0.3 },
      { transform: 'translateX(130%) skewX(-18deg)', opacity: 0 },
    ],
    { duration: T * 0.6, delay: T * 0.1, easing: 'linear' }
  );
  FXQ.until = Math.max(FXQ.until, performance.now() + T * 0.55);
  setTimeout(() => r.remove(), T + 60);
}
// Notices when the turn changes so the banner can show.
function fxTurnWatch() {
  if (ui.start || S.phase === 'mull') {
    FXQ.tk = null;
    return;
  }
  const key = S.turn + ':' + S.cur,
    prevTurn = FXQ.lt || 0;
  if (key === FXQ.tk) return;
  const first = FXQ.tk == null;
  FXQ.tk = key;
  FXQ.lt = S.turn;
  if (S.winner !== null || !fxOn()) return;
  if (first || S.turn > prevTurn) fxBanner(S.cur, fxScale());
}
