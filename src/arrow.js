/* attack arrow: an arc from the attacker to the cursor */
// Where the pointer is (the arrow follows it).
let MOUSE = { x: innerWidth / 2, y: innerHeight / 2 };
// The arrow's SVG element (created on first use).
function arrowEl() {
  let a = document.getElementById('arrow');
  if (!a) {
    a = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    a.id = 'arrow';
    a.setAttribute('aria-hidden', 'true');
    a.innerHTML = '<path class="halo"/><path class="line"/><path class="head"/>';
    document.body.appendChild(a);
  }
  return a;
}
// Shows or hides the attack arrow depending on whether an attacker is selected.
function arrowSync() {
  document.body.classList.toggle('aim', ui.mode === 'attack');
  const a = arrowEl();
  if (ui.mode !== 'attack' || !ui.sel) {
    a.style.display = 'none';
    return;
  }
  const el = document.querySelector('#board .slot[data-id="' + ui.sel + '"]');
  if (!el) {
    a.style.display = 'none';
    return;
  }
  const r = el.getBoundingClientRect();
  a._from = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  a.style.display = 'block';
  arrowDraw();
}
// Draws the arc from the attacker to the pointer.
function arrowDraw() {
  const a = document.getElementById('arrow');
  if (!a || a.style.display === 'none' || !a._from) return;
  const p = a._from,
    q = MOUSE,
    dx = q.x - p.x,
    dy = q.y - p.y,
    d = Math.hypot(dx, dy) || 1,
    lift = Math.min(0.38 * d + 30, 260);
  const cx = (p.x + q.x) / 2,
    cy = Math.min(p.y, q.y) - lift + (d < 80 ? 0 : 0),
    ang = (Math.atan2(q.y - cy, q.x - cx) * 180) / Math.PI;
  const path = `M${p.x} ${p.y} Q${cx} ${cy} ${q.x} ${q.y}`;
  a.querySelector('.halo').setAttribute('d', path);
  a.querySelector('.line').setAttribute('d', path);
  a.querySelector('.head').setAttribute('d', 'M0 0 L-26 -13 L-20 0 L-26 13 Z');
  a.querySelector('.head').setAttribute('transform', `translate(${q.x} ${q.y}) rotate(${ang})`);
  const over = document.elementFromPoint(q.x, q.y),
    ok = over && over.closest && over.closest('.slot.tgt,.zone.dz.tgt,.dropover');
  a.classList.toggle('ok', !!ok);
}
document.addEventListener('mousemove', e => {
  MOUSE = { x: e.clientX, y: e.clientY };
  if (ui.mode === 'attack') arrowDraw();
});
document.addEventListener('contextmenu', e => {
  if (ui.mode) {
    e.preventDefault();
    ui.mode = null;
    ui.fxa = null;
    ui.rest = null;
    render();
  }
});
