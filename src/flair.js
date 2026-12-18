// FLAIR: the home page's ember / gale particles, the card pictures' pointer tilt and foil, the hero's parallax.
// Everything here is decoration: with "reduce motion" on, the particles are drawn once and nothing tilts.
(function () {
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let raf = 0,
    parts = [],
    mode = '',
    W = 0,
    H = 0,
    last = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const facOf = () => {
    const h = document.querySelector('.lhome');
    return (h && h.dataset.fac) || 'red';
  };
  function spawn(init) {
    const red = mode === 'red';
    if (red)
      return {
        x: rnd(0, W),
        y: init ? rnd(0, H) : H + rnd(4, 40),
        vx: rnd(-12, 12),
        vy: -rnd(22, 80),
        r: rnd(0.8, 2.8),
        ph: rnd(0, 6.3),
        a: rnd(0.45, 1),
        hot: Math.random(),
      };
    return {
      x: init ? rnd(0, W) : -rnd(20, 120),
      y: rnd(0, H),
      vx: rnd(140, 380),
      vy: -rnd(4, 30),
      l: rnd(24, 90),
      r: rnd(0.7, 1.8),
      a: rnd(0.25, 0.8),
    };
  }
  function fit(c) {
    const d = Math.min(2, devicePixelRatio || 1);
    W = c.clientWidth;
    H = c.clientHeight;
    c.width = W * d;
    c.height = H * d;
    c.getContext('2d').setTransform(d, 0, 0, d, 0, 0);
  }
  function fill() {
    mode = facOf();
    const n = Math.round(Math.max(28, Math.min(90, (W * H) / 15000)));
    parts = Array.from({ length: n }, () => spawn(true));
  }
  function draw(c, dt) {
    const g = c.getContext('2d'),
      red = mode === 'red',
      t = performance.now() / 1000;
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (red) {
        p.x += (p.vx + Math.sin(t * 1.3 + p.ph) * 14) * dt;
        p.y += p.vy * dt;
        const f = Math.max(0, Math.min(1, p.y / H)),
          al = p.a * Math.min(1, f * 1.6);
        g.fillStyle = `rgba(255,${Math.round(90 + p.hot * 130)},${Math.round(40 + p.hot * 60)},${al})`;
        g.shadowColor = 'rgba(255,110,50,0.9)';
        g.shadowBlur = 8;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, 6.283);
        g.fill();
        if (p.y < -10) parts[i] = spawn(false);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const f = Math.max(0, 1 - Math.abs(p.x / W - 0.5) * 1.7),
          al = p.a * f;
        g.strokeStyle = `rgba(255,236,150,${al})`;
        g.lineWidth = p.r;
        g.lineCap = 'round';
        g.shadowColor = 'rgba(255,217,74,0.8)';
        g.shadowBlur = 6;
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - p.l, p.y + p.l * 0.06);
        g.stroke();
        if (p.x - p.l > W) parts[i] = spawn(false);
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.shadowBlur = 0;
  }
  function loop(now) {
    const c = document.getElementById('embers');
    if (!c || typeof ui === 'undefined' || ui.view !== 'home' || document.hidden) {
      raf = 0;
      return;
    }
    if (c.clientWidth !== W || c.clientHeight !== H) fit(c);
    if (facOf() !== mode) fill();
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    draw(c, dt);
    raf = requestAnimationFrame(loop);
  }
  window.flairStart = function () {
    cancelAnimationFrame(raf);
    raf = 0;
    const c = document.getElementById('embers');
    if (!c) return;
    fit(c);
    fill();
    if (still()) draw(c, 0.016);
    else {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !raf) window.flairStart();
  });

  // pointer tilt + foil on every .tilt picture, parallax on the hero rig
  let cur = null;
  const reset = t => {
    if (!t) return;
    t.classList.remove('hot');
    t.style.removeProperty('--rx');
    t.style.removeProperty('--ry');
  };
  document.addEventListener('pointermove', e => {
    if (still()) return;
    const el = e.target && e.target.closest ? e.target : null,
      t = el && el.closest('.tilt'),
      stage = el && el.closest('.lstage');
    const stg = document.getElementById('lstage');
    if (stg) {
      const r = stg.getBoundingClientRect();
      if (stage) {
        stg.style.setProperty('--px', (((e.clientX - r.left) / r.width - 0.5) * 2).toFixed(3));
        stg.style.setProperty('--py', (((e.clientY - r.top) / r.height - 0.5) * 2).toFixed(3));
      } else {
        stg.style.setProperty('--px', 0);
        stg.style.setProperty('--py', 0);
      }
    }
    if (cur && cur !== t) reset(cur);
    cur = t || null;
    if (!t) return;
    const r = t.getBoundingClientRect(),
      px = (e.clientX - r.left) / r.width,
      py = (e.clientY - r.top) / r.height;
    t.style.setProperty('--ry', ((px - 0.5) * 18).toFixed(2) + 'deg');
    t.style.setProperty('--rx', ((0.5 - py) * 14).toFixed(2) + 'deg');
    t.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
    t.style.setProperty('--my', (py * 100).toFixed(1) + '%');
    t.style.setProperty('--bx', (px * 100).toFixed(1) + '%');
    t.style.setProperty('--by', (py * 100).toFixed(1) + '%');
    t.classList.add('hot');
  });
  const off = () => {
    reset(cur);
    cur = null;
    const stg = document.getElementById('lstage');
    if (stg) {
      stg.style.setProperty('--px', 0);
      stg.style.setProperty('--py', 0);
    }
  };
  document.addEventListener('pointerup', e => e.pointerType === 'touch' && off());
  document.addEventListener('pointercancel', off);
  document.documentElement.addEventListener('pointerleave', off);
})();
