// DRAG TO PLAY. Mouse and pen only (touch keeps tap-and-menu so the hand can still scroll).
//   hand card  -> your Battleground / Camp / table: Recruit or play it;  -> your Crystal Keep: Charge it
//   your Hire  -> the enemy Destination or a Rested enemy Hire: Attack (the attack arrow follows the pointer instead of a ghost card)
// A drop does exactly what pressing the menu button would do, so every rule, message and prompt is the same.
(function () {
  let dg = null,
    quiet = 0;
  const SIDE = o => document.querySelector('.side.' + o);
  function info(el) {
    const id = el.dataset.id,
      f = typeof safeFind === 'function' ? safeFind(id) : null;
    if (!f || !f.c || ui.view !== 'game' || ui.start || S.winner !== null) return null;
    const hand = !!el.closest('.zone.hand'),
      bg = !!el.closest('.zone.field');
    if (!hand && !bg) return null;
    if (!el.closest('.side.me')) return null;
    return { id, hand, bg, c: f.c };
  }
  function zonesFor(d) {
    const me = SIDE('me'),
      opp = SIDE('opp');
    if (!me || !opp) return [];
    if (d.hand) {
      const z = [{ el: me.querySelector('.keepz'), k: 'charge' }];
      ['.field', '.camp'].forEach(
        q => me.querySelector(q) && z.push({ el: me.querySelector(q), k: 'play' })
      );
      return z;
    }
    const z = [
      { el: opp.querySelector('.dz'), k: 'dest', n: opp.querySelector('.dz').dataset.dest },
    ];
    opp
      .querySelectorAll('.field .slot[data-id]')
      .forEach(s => z.push({ el: s, k: 'hire', n: s.dataset.id }));
    return z;
  }
  function end(cancel) {
    if (!dg) return;
    const d = dg;
    dg = null;
    d.ghost && d.ghost.remove();
    if (d.bg) {
      const ar = document.getElementById('arrow');
      if (ar) ar.style.display = 'none';
    }
    document.body.classList.remove('dragging');
    document
      .querySelectorAll('.dropok,.dropover')
      .forEach(x => x.classList.remove('dropok', 'dropover'));
    d.src.classList.remove('dragsrc');
    if (!d.live || cancel) return;
    const hit = d.zones.find(z => z.el === d.over);
    quiet = Date.now() + 250; // the click that follows this release is not a click on the card
    if (!hit) return;
    ui.sel = d.id;
    ui.menu = null;
    ui.mode = null;
    render();
    const btn =
      hit.k === 'charge'
        ? `[data-charge="${d.id}"]`
        : hit.k === 'play'
          ? `[data-play="${d.id}"]`
          : `[data-atk="${d.id}"]`;
    const b = document.querySelector('#cardmenu ' + btn);
    if (!b) return;
    quiet = 0;
    b.click();
    if (hit.k === 'dest' || hit.k === 'hire') {
      const t = document.querySelector(
        hit.k === 'dest' ? `.dz[data-dest="${hit.n}"]` : `.slot[data-id="${hit.n}"]`
      );
      if (t && ui.mode === 'attack') t.click();
    }
    quiet = Date.now() + 250;
  }
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || e.pointerType === 'touch' || document.body.classList.contains('mob'))
      return;
    const el = e.target.closest && e.target.closest('.slot[data-id]');
    const d = el && info(el);
    if (!d) return;
    dg = {
      ...d,
      src: el,
      x: e.clientX,
      y: e.clientY,
      live: false,
      ghost: null,
      zones: [],
      over: null,
    };
  });
  document.addEventListener('pointermove', e => {
    if (!dg) return;
    if (!dg.live) {
      if (Math.hypot(e.clientX - dg.x, e.clientY - dg.y) < 9) return;
      dg.live = true;
      dg.zones = zonesFor(dg).filter(z => z.el);
      const r = dg.src.getBoundingClientRect();
      if (dg.bg) {
        /* an attacker: show the attack arrow from the Hire to the pointer, the same arrow as aiming from the menu */
        const ar = arrowEl();
        ar._from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        ar.style.display = 'block';
        MOUSE = { x: e.clientX, y: e.clientY };
      } else {
        const g = dg.src.cloneNode(true);
        g.removeAttribute('data-id');
        g.className += ' dragghost';
        g.style.cssText = `width:${r.width}px;height:${r.height}px;left:0;top:0;`;
        document.body.appendChild(g);
        dg.ghost = g;
        dg.ox = r.width / 2;
        dg.oy = r.height / 2;
        dg.src.classList.add('dragsrc');
      }
      document.body.classList.add('dragging');
      dg.zones.forEach(z => z.el.classList.add('dropok'));
      if (typeof hidePv === 'function') hidePv();
    }
    if (dg.ghost)
      dg.ghost.style.transform = `translate(${e.clientX - dg.ox}px,${e.clientY - dg.oy}px) rotate(3deg) scale(1.04)`;
    else {
      MOUSE = { x: e.clientX, y: e.clientY };
      /* the board can redraw mid-drag (turn banner, AI move): aim from the Hire's current position */
      const cur = document.querySelector('#board .slot[data-id="' + dg.id + '"]'),
        ar = arrowEl();
      if (cur) {
        const q = cur.getBoundingClientRect();
        ar._from = { x: q.left + q.width / 2, y: q.top + q.height / 2 };
      }
      arrowDraw();
    }
    const hov = document.elementFromPoint(e.clientX, e.clientY);
    const over = dg.zones.find(z => hov && z.el.contains(hov));
    const o = over ? over.el : null;
    if (o !== dg.over) {
      dg.over && dg.over.classList.remove('dropover');
      o && o.classList.add('dropover');
      dg.over = o;
    }
  });
  document.addEventListener('pointerup', () => end(false));
  document.addEventListener('pointercancel', () => end(true));
  document.addEventListener('keydown', e => e.key === 'Escape' && dg && end(true));
  document.addEventListener('dragstart', e => dg && e.preventDefault());
  document.addEventListener(
    'click',
    e => {
      if (Date.now() < quiet) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true
  );
})();
