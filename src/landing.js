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
// The Destinations are listed by hand until the engine has Destination cards: Volcanic Cavern is ST01-019 in the official list.
const LAND_DECKS = { mordanis: 'red', ciradyn: 'yellow' };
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
  out.push({
    n: 1,
    card: {
      no: 'ST01-019',
      name: 'Volcanic Cavern',
      col: 'red',
      type: 'destination',
      str: GQ.DEF.destMax,
      tp: GQ.DEF.threshold,
    },
  });
  return out.sort((x, y) => x.card.no.localeCompare(y.card.no));
}
// The picture of a card (with the errata overlay), or a plain text face when the card has no art yet.
function landFace(c) {
  const k = artKeys(c).find(x => ART.map[x]),
    dis = c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name;
  if (k)
    return `<div class="gcard"><img class="art" alt="${esc(dis)}" src="${ART.map[k]}">${errataH(c)}</div>`;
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
// One row of the list: picture on the left, every fact on the right.
function landRow(x, filt) {
  const c = x.card,
    er = landErr(c),
    name = c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name,
    hire = c.type === 'hire',
    dest = c.type === 'destination',
    facts = [
      ['Number', c.no + (c.cap ? (c.flipped ? '-b' : '-f') : '')],
      ['Type', (LAND_TYPES[c.type] || c.type) + (c.timing ? ', ' + c.timing : '')],
      ['Colour', c.col ? c.col[0].toUpperCase() + c.col.slice(1) : '-'],
      ['Cost', c.cap || dest ? '-' : c.cost],
      c.cap && !c.flipped ? ['Descend', c.descend] : null,
      hire || (c.cap && c.flipped) || dest ? ['Strength', c.str] : null,
      hire || (c.cap && c.flipped) || dest ? ['TP', c.tp === undefined ? '2' : c.tp] : null,
      c.eq ? ['Equip cost', c.eq] : null,
      c.tribe ? ['Trait', c.tribe] : null,
      dest ? null : ['In the deck', '×' + x.n],
    ].filter(Boolean);
  const eb = er
    ? `<div class="gerr" role="note"><b>Errata in the simulator</b><ul>${Object.keys(er)
        .map(
          f =>
            `<li>${LAND_FIELDS[f] || f}: <em>${f === 'text' ? 'rewritten' : esc(er[f])}</em></li>`
        )
        .join(
          ''
        )}</ul><span>${errataOn() ? 'The picture shows the old print; the new values are drawn over it.' : 'The overlay is off, so you see the original picture.'}</span></div>`
    : '';
  return `<article class="grow ${er ? 'has-err' : ''}" aria-label="${esc(name)}"><div class="gpic">${er ? '<span class="gbadge">Errata</span>' : ''}${landFace(c)}</div>
  <div class="ginfo"><h3>${esc(name)}</h3><dl>${facts.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
  ${landText(c) ? `<div class="gtext">${landKw(landText(c))}</div>` : ''}${eb}</div></article>`;
}
function landCardsHtml() {
  const f = ui.cardFilter || 'all',
    all = landCards(),
    list = all.filter(x =>
      f === 'all'
        ? true
        : f === 'errata'
          ? landErr(x.card)
          : f === 'red' || f === 'yellow'
            ? x.card.col === f
            : x.card.type === f
    ),
    ne = all.filter(x => landErr(x.card)).length,
    cnt = c => new Set(all.filter(x => x.card.col === c).map(x => x.card.no)).size,
    nr = cnt('red'),
    ny = cnt('yellow');
  return `<div class="land lcards"><header class="lbar"><button data-g="view" data-to="home">Home</button><h2>Cards</h2>
  <div class="lfil" role="group" aria-label="Show">${LAND_FILTERS.map(([k, l]) => `<button data-g="cardfilter" data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
  <button data-g="errata" aria-pressed="${errataOn()}" title="Draws corrected numbers or text over card images that have not been redrawn yet">Errata overlay: ${errataOn() ? 'On' : 'Off'}</button></header>
  <p class="lnote">Every card made so far: ${nr} red (the Mordanis deck) and ${ny} yellow (the Ciradyn deck, still being built). ${ne ? ne + ' card' + (ne === 1 ? '' : 's') + ' listed here ' + (ne === 1 ? 'has' : 'have') + ' an errata in the simulator: the rules are already changed and the picture is patched until new art arrives.' : 'No card has an errata right now.'}</p>
  <div class="glist">${list.map(x => landRow(x)).join('') || '<p class="lnote">No cards match.</p>'}</div></div>`;
}
function landHomeHtml() {
  const fan = ['st01-004', 'st01-001', 'st01-010']
    .map((k, i) => (ART.map[k] ? `<img class="fan f${i}" alt="" src="${ART.map[k]}">` : ''))
    .join('');
  const going = !ui.start && S.winner === null && S.turn > 1;
  return `<div class="land lhome"><div class="lhero"><div class="ltitle"><h2>Grand Quest</h2><p>A playtest simulator for the card game. Try the red starter deck against a computer player, a friend, or watch two AIs play.</p></div><div class="lfan" aria-hidden="true">${fan}</div></div>
  <nav class="lopts" aria-label="Where to go"><button class="lopt play" data-g="view" data-to="game"><b>${going ? 'Back to the game' : 'Play'}</b><span>${going ? 'Pick up the game in progress.' : 'Start a game: against the AI, hotseat, AI versus AI or online.'}</span></button>
  <button class="lopt" data-g="view" data-to="cards"><b>Cards</b><span>Every card made so far with its full text, and which ones carry an errata.</span></button></nav>
  <footer>Quest Fingering A</footer></div>`;
}
function landingRender() {
  hidePv();
  const old = document.querySelector('#app .land'),
    top = old ? old.scrollTop : 0;
  $('app').innerHTML = ui.view === 'cards' ? landCardsHtml() : landHomeHtml();
  const n = document.querySelector('#app .land');
  if (n) n.scrollTop = top;
  document.title = ui.view === 'cards' ? 'Cards · Quest Fingering A' : 'Quest Fingering A';
}
