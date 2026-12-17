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
};
const LAND_FILTERS = [
  ['all', 'All'],
  ['hire', 'Hires'],
  ['action', 'Actions'],
  ['sustainable', 'Sustainables'],
  ['equipment', 'Equipment'],
  ['cap', 'Captain'],
  ['errata', 'With errata'],
];
// Colours the [Keywords] in rules text, as the card overlay does.
const landKw = t =>
  esc(t).replace(/\[([^\]]+)\]/g, (m, k) => {
    const l = k.toLowerCase();
    return `<b class="${l === 'once per turn' ? 'r' : /counter attack|auto/.test(l) ? 'g' : 'b'}">[${k}]</b>`;
  });
// Every card of the red deck, in cost order, with the Captain as two cards (front, then Descended).
function landCards() {
  const deck = GQ.DEF.decks.mordanis,
    out = [];
  deck
    .map(e => ({ e, c: GQ.CARD[e.no] }))
    .filter(x => x.c)
    .sort((a, b) =>
      a.c.cap ? -1 : b.c.cap ? 1 : a.c.cost - b.c.cost || a.c.no.localeCompare(b.c.no)
    )
    .forEach(({ e, c }) => {
      if (c.cap) {
        out.push({ card: Object.assign({}, c, { type: 'cap' }), n: e.n || 1, side: 'front' });
        out.push({
          card: Object.assign({}, c, { type: 'cap', flipped: true }),
          n: e.n || 1,
          side: 'back',
        });
      } else out.push({ card: c, n: e.n || 1 });
    });
  return out;
}
// The picture of a card (with the errata overlay), or a plain text face when the card has no art yet.
function landFace(c) {
  const k = artKeys(c).find(x => ART.map[x]),
    dis = c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name;
  if (k)
    return `<div class="gcard"><img class="art" alt="${esc(dis)}" src="${ART.map[k]}">${errataH(c)}</div>`;
  const stats =
    c.type === 'hire' || c.cap
      ? `<span>${c.cap ? (c.flipped ? c.back : c.front) + ' bonus' : c.str}</span>`
      : '';
  return `<div class="gcard noart"><div class="gh"><i>${c.cost}</i><b>${esc(dis)}</b></div><div class="gt">${LAND_TYPES[c.type] || ''}${c.tribe ? ' · ' + esc(c.tribe) : ''}</div><div class="gx">${landKw(landText(c))}</div><div class="gf">${stats}<em>no art yet</em></div></div>`;
}
const landText = c =>
  c.cap
    ? c.flipped
      ? c.btext
      : c.ftext
    : c.ab && c.type === 'hire'
      ? c.ab.map(a => a.text).join('\n\n')
      : c.text || '';
// One row of the list: picture on the left, every fact on the right.
function landRow(x, filt) {
  const c = x.card,
    er = ERRATA[c.no + (c.flipped ? '-b' : '')],
    name = c.cap ? (c.flipped ? c.backName : c.frontName) || c.name : c.name,
    hire = c.type === 'hire',
    facts = [
      ['Number', c.no + (c.cap ? (c.flipped ? ' (Descended side)' : ' (front side)') : '')],
      ['Type', (LAND_TYPES[c.type] || c.type) + (c.timing ? ', ' + c.timing : '')],
      ['Colour', c.col ? c.col[0].toUpperCase() + c.col.slice(1) : c.cap ? 'Red' : '-'],
      [
        'Cost',
        c.cap && c.flipped
          ? 'Descend ' + c.descend
          : c.cap
            ? c.cost + ', Descend ' + c.descend
            : c.cost,
      ],
      hire || c.cap ? ['Strength', c.str] : null,
      hire || c.cap ? ['TP', c.tp === undefined ? '2' : c.tp] : null,
      c.eq ? ['Equip cost', c.eq] : null,
      c.tribe ? ['Trait', c.tribe] : null,
      ['In the deck', '×' + x.n],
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
  <div class="gtext">${landKw(landText(c))}</div>${eb}</div></article>`;
}
function landCardsHtml() {
  const f = ui.cardFilter || 'all',
    all = landCards(),
    list = all.filter(x =>
      f === 'all'
        ? true
        : f === 'errata'
          ? ERRATA[x.card.no + (x.card.flipped ? '-b' : '')]
          : x.card.type === f
    ),
    ne = all.filter(x => ERRATA[x.card.no + (x.card.flipped ? '-b' : '')]).length;
  return `<div class="land lcards"><header class="lbar"><button data-g="view" data-to="home">Home</button><h2>Cards</h2>
  <div class="lfil" role="group" aria-label="Show">${LAND_FILTERS.map(([k, l]) => `<button data-g="cardfilter" data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>
  <button data-g="errata" aria-pressed="${errataOn()}" title="Draws corrected numbers or text over card images that have not been redrawn yet">Errata overlay: ${errataOn() ? 'On' : 'Off'}</button></header>
  <p class="lnote">The red deck: Mordanis, the Captain, and 50 other cards. ${ne} card${ne === 1 ? '' : 's'} listed here ${ne === 1 ? 'has' : 'have'} an errata in the simulator: the rules are already changed and the picture is patched until new art arrives.</p>
  <div class="glist">${list.map(x => landRow(x)).join('') || '<p class="lnote">No cards match.</p>'}</div></div>`;
}
function landHomeHtml() {
  const fan = ['st01-004', 'st01-001', 'st01-010']
    .map((k, i) => (ART.map[k] ? `<img class="fan f${i}" alt="" src="${ART.map[k]}">` : ''))
    .join('');
  const going = !ui.start && S.winner === null && S.turn > 1;
  return `<div class="land lhome"><div class="lhero"><div class="ltitle"><h2>Grand Quest</h2><p>A playtest simulator for the card game. Try the red starter deck against a computer player, a friend, or watch two AIs play.</p></div><div class="lfan" aria-hidden="true">${fan}</div></div>
  <nav class="lopts" aria-label="Where to go"><button class="lopt play" data-g="view" data-to="game"><b>${going ? 'Back to the game' : 'Play'}</b><span>${going ? 'Pick up the game in progress.' : 'Start a game: against the AI, hotseat, AI versus AI or online.'}</span></button>
  <button class="lopt" data-g="view" data-to="cards"><b>Cards</b><span>Every card in the deck with its full text, and which ones carry an errata.</span></button></nav>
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
