// LANDING PAGE and CARD LIST. ui.view is 'home' (the landing page), 'cards' (every card) or 'game' (the simulator).
// render() hands the whole screen to landingRender() unless the view is 'game'.

const LAND_FIELDS = {
  cost: 'Cost',
  str: 'Strength',
  tp: 'TP',
  name: 'Name',
  trait: 'Trait',
  text: 'Rules text',
};
const LAND_TYPES = {
  hire: 'Hire',
  action: 'Action',
  sustainable: 'Sustainable',
  equipment: 'Equipment',
  cap: 'Captain',
  destination: 'Destination',
};
const LAND_FILTERS = [
  ['all', 'All'],
  ['red', 'Red'],
  ['yellow', 'Yellow'],
  ['blue', 'Blue'],
  ['hire', 'Hires'],
  ['action', 'Actions'],
  ['sustainable', 'Sustainables'],
  ['equipment', 'Equipment'],
  ['cap', 'Captain'],
  ['destination', 'Destination'],
  ['errata', 'With errata'],
];
// Colours the [Keywords] in rules text, as the card overlay does.
const landKw = t =>
  esc(t).replace(/\[([^\]]+)\]/g, (m, k) => {
    const l = k.toLowerCase();
    return `<b class="${l === 'once per turn' ? 'r' : /counter attack|auto/.test(l) ? 'g' : 'b'}">[${k}]</b>`;
  });
// Every real card of every deck, in card-number order, built from the engine's deck lists, so a card added to a deck appears
// here by itself (placeholders, numbered PH-, are left out). A Captain is two cards (front, then Descended).
// Each deck's Destination (GQ.DEF.destinations) is listed too, once it has a real number.
const LAND_DECKS = { mordanis: 'red', ciradyn: 'yellow', falwyn: 'blue' };
function landCards() {
  const out = [];
  Object.keys(LAND_DECKS).forEach(k => {
    const col = LAND_DECKS[k];
    (GQ.DEF.decks[k] || [])
      .map(e => ({ e, c: GQ.CARD[e.no] }))
      .filter(x => x.c && !/^PH-/.test(x.c.no))
      .forEach(({ e, c }) => {
        const n = e.n || 1;
        if (c.cap) {
          out.push({ card: Object.assign({}, c, { type: 'cap', col }), n, side: 'front' });
          out.push({
            card: Object.assign({}, c, { type: 'cap', col, flipped: true }),
            n,
            side: 'back',
          });
        } else out.push({ card: Object.assign({}, c, { col: c.col || col }), n });
      });
  });
  Object.keys(LAND_DECKS).forEach(k => {
    const d = GQ.DEF.destinations && GQ.DEF.destinations[k];
    if (d && !/^PH-/.test(d.no))
      out.push({
        n: 1,
        card: {
          no: d.no,
          name: d.name,
          col: d.col,
          type: 'destination',
          str: GQ.DEF.destMax,
          tp: GQ.DEF.threshold,
        },
      });
  });
  return out.sort((x, y) => x.card.no.localeCompare(y.card.no));
}
// The picture of a card (with the errata overlay), or a plain text face when the card has no art yet.
function landFace(c) {
  const k = artKeys(c).find(x => ART.map[x]),
    dis = c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name;
  if (k)
    return `<div class="gcard"><img class="art" alt="${esc(dis)}" src="${artSrc(k)}">${errataH(c)}</div>`;
  const stats =
    c.type === 'hire' || c.type === 'destination' || (c.cap && c.flipped)
      ? `<span>${c.str}</span>`
      : '';
  return `<div class="gcard noart"><div class="gh"><i>${c.cap || c.type === 'destination' ? '-' : c.cost}</i><b>${esc(dis)}</b></div><div class="gt">${LAND_TYPES[c.type] || ''}${c.tribe ? ' · ' + esc(c.tribe) : ''}</div><div class="gx">${landKw(landText(c))}</div><div class="gf">${stats}<em>no art yet</em></div></div>`;
}
const landText = c =>
  c.type === 'destination'
    ? ''
    : c.cap
      ? c.flipped
        ? c.btext
        : c.ftext
      : (c.armor ? '[Armor ' + c.armor + ']\n' : '') +
        (c.kw && c.kw.includes('blocker') ? '[Blocker]\n' : '') +
        (c.ab && c.type === 'hire' ? c.ab.map(a => a.text).join('\n') : c.text || '');
// The errata entry of a card (the Destination has none).
const landErr = c =>
  c.type === 'destination' ? undefined : ERRATA[c.no + (c.flipped ? '-b' : '')];
// ---- the new pages ----
const landKey = x => x.card.no + (x.card.cap ? (x.card.flipped ? '|b' : '|f') : '');
const landName = c => (c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name);
const landTypeName = c => (c.cap ? 'Captain' : LAND_TYPES[c.type] || c.type);
// Everything a card shows on its detail panel.
function landFacts(x) {
  const c = x.card,
    hire = c.type === 'hire',
    dest = c.type === 'destination',
    num = c.cap && c.flipped;
  return [
    ['Number', c.no + (c.cap ? (c.flipped ? '-b' : '-f') : '')],
    ['Type', landTypeName(c) + (c.timing ? ', ' + c.timing : '')],
    ['Colour', c.col ? c.col[0].toUpperCase() + c.col.slice(1) : '-'],
    ['Cost', c.cap || dest ? '-' : c.cost],
    c.cap && !c.flipped ? ['Descend', c.descend] : null,
    hire || num || dest ? ['Strength', c.str] : null,
    hire || num || dest ? ['TP', c.tp === undefined ? '10' : c.tp] : null,
    c.eq ? ['Equip cost', c.eq] : null,
    c.tribe ? ['Trait', c.tribe] : null,
    dest ? null : ['In the deck', '\u00d7' + x.n],
  ].filter(Boolean);
}
const landFiltered = () => {
  const f = ui.cardFilter || 'all',
    q = (ui.cardQ || '').trim().toLowerCase();
  return landCards().filter(x => {
    const c = x.card;
    if (
      !(f === 'all'
        ? true
        : f === 'errata'
          ? landErr(c)
          : f === 'red' || f === 'yellow' || f === 'blue'
            ? c.col === f
            : c.type === f)
    )
      return false;
    if (!q) return true;
    return [landName(c), c.no, landTypeName(c), c.tribe || '', c.col || '', landText(c)]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });
};
function landTile(x) {
  const c = x.card,
    er = landErr(c),
    hire = c.type === 'hire' || (c.cap && c.flipped) || c.type === 'destination',
    chips = [
      `<i class="chip ty">${landTypeName(c)}</i>`,
      c.cap || c.type === 'destination' ? '' : `<i class="chip">Cost ${c.cost}</i>`,
      hire ? `<i class="chip">Str ${c.str}</i>` : '',
      hire ? `<i class="chip">TP ${c.tp === undefined ? 10 : c.tp}</i>` : '',
    ].join('');
  return `<button class="gtile c-${c.col || 'x'} ${er ? 'has-err' : ''}" data-g="cardopen" data-k="${landKey(x)}" aria-label="${esc(landName(c))}, open details"><span class="gpic tilt">${er ? '<span class="gbadge">Errata</span>' : ''}${landFace(c)}<span class="foil"></span></span><span class="gmeta"><b>${esc(landName(c))}</b><span class="gchips">${chips}</span></span></button>`;
}
function landModalHtml() {
  if (!ui.cardOpen) return '';
  const list = landFiltered(),
    all = landCards(),
    x = all.find(y => landKey(y) === ui.cardOpen);
  if (!x) return '';
  const c = x.card,
    er = landErr(c),
    i = list.findIndex(y => landKey(y) === ui.cardOpen),
    facts = landFacts(x),
    eb = er
      ? `<div class="gerr" role="note"><b>Errata in the simulator</b><ul>${Object.keys(er)
          .map(
            f =>
              `<li>${LAND_FIELDS[f] || f}: <em>${f === 'text' ? 'rewritten' : esc(er[f])}</em></li>`
          )
          .join(
            ''
          )}</ul><span>${errataOn() ? 'The picture shows the old print; the new values are drawn over it.' : 'The overlay is off, so you see the original picture.'}</span></div>`
      : '';
  return `<div class="lmodal c-${c.col || 'x'}" role="dialog" aria-modal="true" aria-label="${esc(landName(c))}" data-g="cardclose"><div class="lpanel" data-g="keep">
  <button class="lx" data-g="cardclose" aria-label="Close">\u00d7</button>
  <div class="lbig tilt">${landFace(c)}<span class="foil"></span></div>
  <div class="linfo"><h2>${esc(landName(c))}</h2><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  ${landText(c) ? `<div class="gtext">${landKw(landText(c))}</div>` : ''}${eb}
  <div class="lnav">${i > 0 ? `<button data-g="cardnav" data-dir="-1">\u2039 Previous</button>` : '<span></span>'}${i >= 0 ? `<span class="lpos">${i + 1} / ${list.length}</span>` : ''}${i >= 0 && i < list.length - 1 ? `<button data-g="cardnav" data-dir="1">Next \u203a</button>` : '<span></span>'}</div></div></div></div>`;
}
const landCountText = () => {
  const all = landCards(),
    ne = all.filter(x => landErr(x.card)).length,
    cnt = c => new Set(all.filter(x => x.card.col === c).map(x => x.card.no)).size;
  return `${cnt('red')} red, ${cnt('yellow')} yellow and ${cnt('blue')} blue cards so far. ${ne ? ne + ' with an errata in the simulator.' : 'No card has an errata right now.'}`;
};
function landCardsHtml() {
  const f = ui.cardFilter || 'all',
    list = landFiltered();
  return `<div class="land lcards"><header class="lbar"><button data-g="view" data-to="home" class="lback" aria-label="Home">\u2039 Home</button><h2>Cards</h2>
  <input id="cq" type="search" placeholder="Search name, text, number" value="${esc(ui.cardQ || '')}" aria-label="Search cards" autocomplete="off">
  <div class="lfil" role="group" aria-label="Show">${LAND_FILTERS.map(([k, l]) => `<button data-g="cardfilter" data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
  <button data-g="errata" class="lerr" aria-pressed="${errataOn()}" title="Draws corrected numbers or text over card images that have not been redrawn yet">Errata overlay: ${errataOn() ? 'On' : 'Off'}</button></header>
  <p class="lnote" id="lcount">${landCountText()}</p>
  <div class="glist" id="glist">${list.map(landTile).join('') || '<p class="lnote">No cards match.</p>'}</div><div id="lmroot">${landModalHtml()}</div></div>`;
}
// Cards page updates that keep the search box focused and the scroll position.
function landSetGrid() {
  const g = document.getElementById('glist');
  if (!g) return render();
  const list = landFiltered();
  g.innerHTML = list.map(landTile).join('') || '<p class="lnote">No cards match.</p>';
  document
    .querySelectorAll('.lfil [data-f]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === (ui.cardFilter || 'all'))));
}
function landShowModal() {
  const r = document.getElementById('lmroot');
  if (!r) return;
  r.innerHTML = landModalHtml();
  document.body.classList.toggle('lmopen', !!ui.cardOpen);
  const b = r.querySelector('.lx');
  if (b) b.focus();
}
function landOpen(k) {
  ui.cardOpen = k;
  ui.cardOpener = document.activeElement;
  landShowModal();
}
function landClose() {
  ui.cardOpen = null;
  landShowModal();
  const o = ui.cardOpener;
  ui.cardOpener = null;
  if (o && o.focus && document.body.contains(o)) o.focus();
}
function landNav(d) {
  const list = landFiltered(),
    i = list.findIndex(y => landKey(y) === ui.cardOpen),
    n = list[i + d];
  if (n) {
    ui.cardOpen = landKey(n);
    /* swap only what is inside the open panel, so the window does not close and pop open again */
    const r = document.getElementById('lmroot'),
      oldM = r && r.querySelector('.lmodal'),
      oldP = oldM && oldM.querySelector('.lpanel');
    if (!oldP) return landShowModal();
    const t = document.createElement('div');
    t.innerHTML = landModalHtml();
    const newM = t.querySelector('.lmodal'),
      newP = t.querySelector('.lpanel');
    oldM.className = newM.className;
    oldP.innerHTML = newP.innerHTML;
    oldP.scrollTop = 0;
    const b = oldP.querySelector('.lnav button:not(:disabled)') || oldP.querySelector('.lx');
    const side = oldP.querySelector(d > 0 ? '[data-dir="1"]' : '[data-dir="-1"]');
    const f = side && !side.disabled ? side : b;
    if (f) f.focus();
  }
}
document.addEventListener('input', e => {
  if (e.target && e.target.id === 'cq') {
    ui.cardQ = e.target.value;
    landSetGrid();
  }
});
document.addEventListener('keydown', e => {
  if (ui.view !== 'cards' || !ui.cardOpen) return;
  if (e.key === 'Escape') landClose();
  else if (e.key === 'ArrowLeft') landNav(-1);
  else if (e.key === 'ArrowRight') landNav(1);
});

// ---- home ----
const LAND_FAC = {
  red: {
    deck: 'Mordanis',
    fan: ['st01-004', 'st01-001', 'st01-010'],
    line: 'Fire and fury. Hit hard, cut down what stands in the way.',
  },
  yellow: {
    deck: 'Ciradyn',
    fan: ['st02-003', 'st02-001', 'st02-002'],
    line: 'Wind and light. Let them swing, then punish what they left open.',
  },
};
const landFanHtml = f =>
  `<div class="fan fan-${f}" aria-hidden="true">${LAND_FAC[f].fan
    .map(
      (k, i) =>
        `<div class="fc fc${i}"><div class="fci tilt">${ART.map[k] ? `<img alt="" draggable="false" src="${artSrc(k)}">` : '<div class="gcard noart"></div>'}<span class="foil"></span></div></div>`
    )
    .join('')}</div>`;
const SVG_SWORDS =
  '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M14 4h6v6M19 19 5 5M10 4H4v6"/><path d="m8 16-3 3m11-3 3 3"/></svg>';
const SVG_CARDS =
  '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="11" height="15" rx="2" transform="rotate(-10 8 13)"/><rect x="9" y="4" width="11" height="15" rx="2" transform="rotate(8 14 11)"/></svg>';
function landHomeHtml() {
  const f = ui.fac || 'red',
    going = !ui.start && S.winner === null && S.turn > 1;
  return `<div class="land lhome fac-${f}" data-fac="${f}"><canvas id="embers" aria-hidden="true"></canvas>
  <div class="lglow" aria-hidden="true"></div>
  <header class="ltop"><span class="lmark"><i></i>Quest Fingering A</span><nav><button data-g="view" data-to="cards">Cards</button><button data-g="view" data-to="game">${going ? 'Resume' : 'Play'}</button></nav></header>
  <section class="lhero"><div class="lcopy"><h2 class="ltitle"><span>Grand</span><span>Quest</span></h2>
  <p class="lsub">A playtest simulator for the card game. Play the AI, a friend, or watch two AIs fight it out.</p>
  <div class="lfacs" role="group" aria-label="Featured deck">${Object.keys(LAND_FAC)
    .map(
      k =>
        `<button data-g="fac" data-f="${k}" aria-pressed="${f === k}" class="lf-${k}"><i></i><b>${LAND_FAC[k].deck}</b><small>${k[0].toUpperCase() + k.slice(1)} deck</small></button>`
    )
    .join('')}</div>
  <p class="lline" id="lline">${LAND_FAC[f].line}</p></div>
  <div class="lstage" id="lstage"><div class="lrig">${landFanHtml('red')}${landFanHtml('yellow')}</div></div></section>
  <nav class="ldoors" aria-label="Where to go"><button class="door play" data-g="view" data-to="game"><span class="dic">${SVG_SWORDS}</span><span class="dtx"><b>${going ? 'Back to the game' : 'Play'}</b><small>${going ? 'Pick up the game in progress.' : 'Against the AI, hotseat, AI versus AI or online.'}</small></span></button>
  <button class="door" data-g="view" data-to="cards"><span class="dic">${SVG_CARDS}</span><span class="dtx"><b>Cards</b><small>Every card made so far, with full text and errata.</small></span></button></nav></div>`;
}
function landFac(f) {
  ui.fac = f;
  const h = document.querySelector('.lhome');
  if (!h) return;
  h.classList.remove('fac-red', 'fac-yellow');
  h.classList.add('fac-' + f);
  h.dataset.fac = f;
  h.querySelectorAll('.lfacs [data-f]').forEach(b =>
    b.setAttribute('aria-pressed', String(b.dataset.f === f))
  );
  const l = document.getElementById('lline');
  if (l) l.textContent = LAND_FAC[f].line;
}
function landingRender() {
  hidePv();
  $('app').innerHTML = ui.view === 'cards' ? landCardsHtml() : landHomeHtml();
  document.body.classList.toggle('lmopen', ui.view === 'cards' && !!ui.cardOpen);
  document.title = ui.view === 'cards' ? 'Cards \u00b7 Quest Fingering A' : 'Quest Fingering A';
  if (typeof flairStart === 'function') flairStart();
}
