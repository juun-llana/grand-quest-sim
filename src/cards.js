// CARDS: how one card is drawn (HTML), plus the hover preview.

// The small symbol for each card type.
const GLYPH = { hire: '⚔︎', action: '✦', sustainable: '⌂', equipment: '⚒︎', cap: '♛' };
// cardH(card, zoneKey, big) = the HTML of one card: its art or text face, Strength, damage, status marks.
const cardH = (c, key, big) => {
  if (key === 'keep')
    return `<div class="gem ${c.rested ? 'rest' : 'act'} ${c.type !== 'crystal' ? 'chg' : ''} ${ui.sel === c.id ? 'sel' : ''}" ${A(c, key)} title="${esc(c.type === 'crystal' ? 'Crystal' : c.name)} · ${c.id} · ${c.rested ? 'Rested' : 'Active'}"><span aria-hidden="true">${c.rested ? '◇' : '◆'}</span></div>`;
  const hire = c.type === 'hire',
    cap = key === 'cap',
    board = key === 'bg',
    field =
      key === 'bg' ||
      key === 'camp' /* the Battleground and the Camp show a card the same way: Active or Rested */,
    st = GQ.st(c),
    live = st - c.dmg,
    pct = hire ? Math.max(0, Math.round((live / st) * 100)) : 0,
    lk = S.players[c.o].locked;
  const art = artFor(artKeys(c)),
    cls = [
      'slot',
      'p' + c.o,
      field && c.rested ? 'rested' : '',
      ui.sel === c.id ? 'sel' : '',
      cap ? 'cap' : '',
      art && art.ok ? 'hasart' : '',
      key === 'hand' && !isAI(c.o) && S.winner === null && !ui.start && !playWhy(c)
        ? 'playable'
        : '',
      field && WINSET.has(c.id) ? 'swiftable' : '',
    ];
  if (board && hire) {
    const m = ui.mode,
      mine = c.o === S.cur;
    if (
      (m === 'action' && !mine) ||
      (m === 'attack' && !mine && c.rested) ||
      (m === 'boost' && mine && !c.cap) ||
      (m === 'rdy1' && mine && c.cost === 2 && !c.rested) ||
      (m === 'rdy2' && !mine && c.rested)
    )
      cls.push('tgt');
  }
  if (S.pending && c.o !== S.cur && board && GQ.hasKw(c, 'blocker') && !c.rested) cls.push('blk');
  if (S.pending && S.pending.att === c.id) cls.push('atk');
  if (ui.fxLegal && ui.fxLegal.includes(c.id) && !cls.includes('tgt')) cls.push('tgt');
  const pills = [],
    chips = [];
  if (field)
    pills.push(
      `<span class="pill ${c.rested ? 'r' : 'a'}">${c.rested ? 'RESTED' : 'ACTIVE'}</span>`
    );
  if (cap) pills.push(`<span class="pill ${lk ? 'lk' : 'a'}">${lk ? 'LOCKED' : 'READY'}</span>`);
  const bn = (c.bonus || 0) + (c.pb || 0) + (c.pc || 0) + (c.bb || 0);
  if (bn) chips.push(`<span class="chip up">${bn > 0 ? '+' : ''}${bn}</span>`);
  if (c.armor && board) chips.push(`<span class="chip sh">Armor ${c.armor}</span>`);
  if (c.dr)
    chips.push(
      `<span class="chip sh">${c.dr >= 1e6 ? 'no combat dmg' : '−' + c.dr + ' dmg'}</span>`
    );
  if (board && c.att) chips.push('<span class="chip">attacked</span>');
  if (board && S.cfg.summoningSickness && c.rec === S.turn && c.o === S.cur && hire)
    chips.push('<span class="chip bad">sick</span>');
  if (cap && c.used) chips.push('<span class="chip">used</span>');
  if (GQ.hasKw(c, 'blocker')) chips.push('<span class="chip">Blocker</span>');
  const eqs =
    board && hire ? S.players[c.o].camp.filter(q => q.type === 'equipment' && q.on === c.id) : [];
  const nm = cap ? capNm(c) : c.name,
    colc = c.col ? 'f-' + c.col : '';
  const frame = `<div class="frame"><div class="fh"><span class="cost">${cap ? '-' : c.cost}</span><span class="fn">${esc(nm)}</span></div><div class="fa" aria-hidden="true">${GLYPH[cap ? 'cap' : c.type] || '◆'}</div><div class="ft">${hire ? `<span class="fs">${live}${c.dmg || st !== c.str ? `<small>/${st}</small>` : ''}</span><span class="tp">${c.tp}<i>TP</i></span>` : cap ? `<span class="fs2">Descend ${c.dc}</span>` : `<span class="fs2">${esc(c.type === 'action' ? 'Action' : c.type)}</span>`}</div>${c.text && !hire && !cap ? `<div class="ftx">${esc(c.text)}</div>` : ''}</div>`;
  const ov = `<div class="ov">${pills.join('')}${hire ? `<div class="live">${live}${c.dmg || st !== c.str ? `<small>/${st}</small>` : ''}</div>` : ''}${c.dmg && hire ? `<div class="hp"><i style="width:${pct}%"></i></div>` : ''}${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}</div>`;
  const peeks = eqs
      .map((q, i) => `<div class="eqpeek" style="--i:${i + 1}">${cardH(q, 'att')}</div>`)
      .join(''),
    meds = eqs.length
      ? `<div class="meds">${eqs.map(q => `<span class="medal" data-pv="${q.id}" title="Equipped: ${esc(q.name)}" aria-label="Equipped: ${esc(q.name)}">⚒</span>`).join('')}</div>`
      : '';
  return `<div class="${cls.join(' ')}" ${A(c, key)} title="${esc(c.name)} · ${c.id}">${peeks}<div class="card ${colc} t-${cap ? 'cap' : c.type}">${art ? `<img class="art" alt="" draggable="false" src="${art.src}" onload="ARTOK('${art.k}',this)" onerror="ARTMISS('${art.k}',this)">${errataH(c)}` : ''}${frame}</div>${ov}${meds}</div>`;
};
// A pile of face-down cards with a count (deck, Wayside).
const pileH = n => {
  const a = artFor(['card-back']);
  return `<div class="slot back${a && a.ok ? ' hasart' : ''}" aria-hidden="true"><div class="card back">${a ? `<img class="art" alt="" src="${a.src}" onload="ARTOK('${a.k}',this)" onerror="ARTMISS('${a.k}',this)">` : ''}<div class="frame"><div class="fa">?</div></div></div><div class="cnt">${n}</div></div>`;
};
// One face-down card.
const backH = () => {
  const a = artFor(['card-back']);
  return `<div class="slot back${a && a.ok ? ' hasart' : ''}" aria-hidden="true"><div class="card back">${a ? `<img class="art" alt="" src="${a.src}" onload="ARTOK('${a.k}',this)" onerror="ARTMISS('${a.k}',this)">` : ''}<div class="frame"><div class="fa">?</div></div></div></div>`;
};
// A labelled zone (name + count + its cards). Equipment already attached to a Hire is not listed twice.
const zone = (n, l0, key, cls, extra) => {
  const l = key === 'camp' ? l0.filter(c => !(c.type === 'equipment' && c.on)) : l0;
  return `<div class="zone ${cls || ''}${l.length ? '' : ' zempty'}" role="group" aria-label="${esc(ui.zp)} ${esc(n)}, ${l.length} card${l.length === 1 ? '' : 's'}"><div class="zl">${n}<em>${l.length}</em>${extra || ''}</div><div class="cs">${l.length ? l.map(c => cardH(c, key)).join('') : '<span class="empty">empty</span>'}</div></div>`;
};
/* ---------- hover preview ---------- */
// Colour group for each keyword tag in card text (o = once / optional, p = passive, m = moment).
const KWT = {
  optional: 'o',
  'once per turn': 'o',
  'counter attack': 'c',
  swift: 'c',
  main: 'm',
  auto: 'm',
  permanent: 'p',
  equip: 'e',
  armor: 'p',
  blocker: 'p',
  'on attack': 'm',
  'your turn': 'o',
  "opponent's turn": 'o',
};
// Wraps keywords in card text with their tag.
const kwFmt = t =>
  esc(t).replace(/\[([^\]]+)\]/g, (m, k) => {
    const b = k.toLowerCase().replace(/\s*\d+$/, '');
    return `<span class="kwt k${KWT[b] || 'o'}">${k}</span>`;
  });
// The lines of the hover preview: current Strength, damage, modifiers and rules text.
const pvText = (c, f) => {
  const cap = c.cap || c.cn,
    st = GQ.st(c),
    l = [],
    hire = c.type === 'hire' && !cap,
    live = st - (c.dmg || 0),
    P = c.o !== undefined ? S.players[c.o] : null;
  const typ = cap
    ? 'Captain'
    : c.type === 'hire'
      ? 'Hire'
      : c.type === 'action'
        ? 'Action'
        : c.type === 'equipment'
          ? 'Equipment'
          : c.type === 'sustainable'
            ? 'Sustainable'
            : c.type;
  const dot = c.col ? `<i class="cdot c-${esc(c.col)}" title="${esc(c.col)}"></i>` : '';
  l.push(
    `<div class="pvh"><div class="pvn">${esc(cap ? capNm(c) : c.name)}</div><div class="pvs">${dot}<span class="ty">${typ}</span>${c.tribe ? `<span class="tb">${esc(c.tribe)}</span>` : ''}${f.z === 'bg' && c.rested ? '<span class="st rs">Rested</span>' : f.z === 'bg' && hire ? '<span class="st ac">Active</span>' : ''}${c.no ? `<span class="no">${esc(c.no)}</span>` : ''}</div></div>`
  );
  /* stat gems */
  const base = c.str,
    delta = st - base,
    sc = delta > 0 ? 'up' : delta < 0 ? 'dn' : '';
  const gem = (lab, val, cls, sub) =>
    `<div class="gm ${cls || ''}"><span class="gl">${lab}</span><span class="gv">${val}</span>${sub ? `<span class="gs">${sub}</span>` : ''}</div>`;
  const g = cap ? [] : [gem('Cost', c.cost)]; // a Captain has no cost (Descend is its cost)
  if (hire || (cap && c.flipped)) {
    g.push(
      gem(
        'Strength',
        live + (live !== st ? `<small>/${st}</small>` : ''),
        sc,
        delta ? `${base} base ${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : ''
      )
    );
    g.push(gem('TP', c.tp));
  } else if (cap) g.push(gem('Descend', c.dc, '', 'Crystals'));
  else if (c.type === 'equipment') g.push(gem('Equip', c.eq || 0, '', 'Crystals'));
  l.push(`<div class="pvg">${g.join('')}</div>`);
  if (hire && c.dmg)
    l.push(
      `<div class="pvhp"><i style="width:${Math.max(0, Math.round((live / st) * 100))}%"></i><span>${c.dmg} damage taken</span></div>`
    );
  const kws = [...(c.kw || [])];
  if (kws.length)
    l.push(
      `<div class="pvk">${kws.map(k => `<span class="kwt kp">${esc(k)}</span>`).join('')}</div>`
    );
  const para = t =>
    String(t)
      .split(/\n\n/)
      .forEach(x => l.push(`<p class="pt">${kwFmt(x)}</p>`));
  const tx = [];
  const keep = l.length;
  if (cap) {
    if (c.fx)
      para(
        capText(c, !!c.flipped) +
          (c.flipped || c.ftx ? '' : '. Descend: tap ' + c.dc + ' Crystals.')
      );
  } else if (c.text) para(c.text);
  else {
    if (c.armor)
      l.push(
        `<p class="pt">${kwFmt('[Armor ' + c.armor + '] During combat, this hire takes ' + c.armor + ' less combat damage.')}</p>`
      );
    if (c.type === 'action' && !c.eff) l.push('<p class="pt">Destroy one opposing Hire.</p>');
    GQ.abilities(c)
      .filter(a => a.text)
      .forEach(a => l.push(`<p class="pt">${kwFmt(a.text)}</p>`));
  }
  /* buffs */
  const B = [],
    n = (v, t, why) =>
      B.push(
        `<li class="${v > 0 ? 'up' : v < 0 ? 'dn' : ''}"><b>${v > 0 ? '+' : v < 0 ? '−' : ''}${v ? Math.abs(v) : ''}</b><span>${t}<em>${why || ''}</em></span></li>`
      );
  if (c.bonus) n(c.bonus, 'Strength', 'until the end of this turn');
  if (c.bb) n(c.bb, 'Strength', 'until the end of this battle');
  if (c.pc) n(c.pc, 'Strength', 'permanent counter');
  if (c.pb) n(c.pb, 'Strength', 'from a passive effect');
  if (c.dp) n(c.dp, 'combat damage', 'dealt in battle (does not change Strength)');
  if (c.dr)
    B.push(
      `<li class="sh"><b>⛨</b><span>${c.dr >= 1e6 ? 'Takes no combat damage' : 'Takes ' + c.dr + ' less damage'}<em>until the end of this turn</em></span></li>`
    );
  [...new Set([...(c.kwx || []), ...(c.kwo || [])])].forEach(k =>
    B.push(
      `<li class="up"><b>★</b><span>Gains ${esc(k)}<em>until the end of this turn</em></span></li>`
    )
  );
  [...new Set(c.kwp || [])].forEach(k =>
    B.push(`<li class="up"><b>★</b><span>Has ${esc(k)}<em>from a passive effect</em></span></li>`)
  );
  (c.rs || []).forEach(r =>
    B.push(`<li class="dn"><b>✕</b><span>Restricted: ${esc(r)}</span></li>`)
  );
  if (P) {
    if (hire || cap) {
      P.camp
        .filter(q => q.type === 'equipment' && q.on === c.id)
        .forEach(q =>
          B.push(
            `<li class="eq"><b>⚒</b><span>Equipped: ${esc(q.name)}<em>${esc((q.text || '').replace(/\n+/g, ' ').slice(0, 90))}</em></span></li>`
          )
        );
    }
    if (c.type === 'equipment' && c.on) {
      const w = safeFind(c.on);
      B.push(
        `<li class="eq"><b>⚒</b><span>Equipped to ${w ? esc(w.c.name) : 'a Hire'}</span></li>`
      );
    }
  }
  if (f.z === 'bg' && hire && S.cfg.summoningSickness && c.rec === S.turn && c.o === S.cur)
    B.push(
      `<li class="dn"><b>…</b><span>Just recruited<em>cannot attack this turn</em></span></li>`
    );
  if (c.used) B.push(`<li><b>✓</b><span>Ability used this turn</span></li>`);
  if (B.length)
    l.push(
      `<div class="pvb"><div class="bt">Buffs &amp; effects</div><ul>${B.join('')}</ul></div>`
    );
  return l.join('');
};
// Shows the big hover preview of a card next to the pointer.
function showPv(id, x) {
  const el = $('pv');
  if (!el) return;
  const f = safeFind(id);
  if (!f || f.c.type === 'crystal' || (f.z === 'hand' && isAI(f.pi) && !S.ai.show)) {
    el.className = '';
    return;
  }
  const c = f.z === 'capz' && ui.capFlip[f.pi] ? Object.assign({}, f.c, { flipped: true }) : f.c;
  /* A Captain's two sides have different text lengths: both are laid in the same grid cell and the other side is hidden, so the preview (and the Flip button) never changes size when flipping */
  const pvt =
    f.z === 'capz'
      ? `<div class="pvt pvst"><div class="${ui.capFlip[f.pi] ? 'ph' : ''}">${pvText(Object.assign({}, f.c, { flipped: false }), f)}</div><div class="${ui.capFlip[f.pi] ? '' : 'ph'}">${pvText(Object.assign({}, f.c, { flipped: true }), f)}</div></div>`
      : `<div class="pvt">${pvText(c, f)}</div>`;
  el.innerHTML = `<div class="pvc">${cardH(Object.assign({}, c, { rested: false, att: false }), 'pv')}</div>${pvt}${f.z === 'capz' ? `<button type="button" class="flipb pvf" data-g="capflip" data-pi="${f.pi}" data-cid="${f.c.id}" aria-pressed="${!!ui.capFlip[f.pi]}" title="Look at the other side of the Captain">Flip</button>` : ''}`;
  el.className =
    'on' + (f.z === 'capz' ? ' cap' : '') + (x !== undefined && x < innerWidth / 2 ? ' r' : '');
}
// Hides the hover preview.
const hidePv = () => {
  const el = $('pv');
  if (el) el.className = '';
};
