// ERRATA OVERLAY. When a card's numbers or rules text change and the official image has not been redrawn yet, the
// old image can be patched on screen instead: the new value is drawn right over the printed one.
//
// To patch a card, add one line below, keyed by the card number ('-b' after the number is the Captain's flipped side):
//     'ST01-017': { cost: 4 },
//     'ST01-001-b': { str: 1300, tp: 2 },
//     'ST01-010': { cost: 5, text: '[Optional] [On Recruit] Choose 1 hire ... Destroy the chosen hire.' },
// Fields (all optional):  cost, str (Strength), tp (the printed TP), name, text (rules text; [Keywords] are coloured).
// Use the numbers as printed on a card (TP 1, not the scaled Treasure), and change the card itself in engine.js too:
// the build stops if an errata cost, str or tp disagrees with the engine, so the picture can never lie about the rules.
// When the new image arrives, put it in art-data.js and DELETE that card's line: nothing else is needed.
// Players can switch every patch off under Menu > Display > Errata overlay to see the original images.
const ERRATA = {
  // Mordanis: the printed banner reads "MORDANIS | CRIMSON KNIGHT" on both sides; the official list says "Crimson Knight, Mordanis".
  'ST01-001': {
    name: 'Crimson Knight, Mordanis',
    text: '[Main] [Once Per Turn] (1) Choose 1 hire in your Battleground: Give the chosen hire +200 strength until the end of this turn.\n[Descend] (5): Flip this card over and play it to your Battleground. Then, you cannot activate [Descend] for the duration of the game.',
  },
  'ST01-001-b': { name: 'Crimson Knight, Mordanis' },
  // Stat rule: Hires costing 5 or more are 100 Strength lower than the old curve (they already score 2 TP).
  // Goblin Brute also destroys one less step: 900 or less (was 1000).
  'ST01-010': {
    str: 900,
    text: "[Optional] [On Recruit] Choose 1 hire in your opponent's Battleground with 900 or less strength: Destroy the chosen hire.",
  },
  // Laval Sword Slash was redesigned into Fortification (same number ST01-014); the art still shows the old card.
  'ST01-014': {
    name: 'Fortification',
    trait: 'Knight',
    text: "[Main] Choose 1 red hire in your battleground: The chosen hire gains +100 strength and [Blocker] until your opponent's next end phase.",
  },
  // Removal is cheaper: Lava Slide costs 5 (was 7). Crush the Weak has no real art yet.
  'ST01-016': {
    cost: 5,
    text: "[Main] Choose up to 2 hires on your opponent's field with 1000 or less strength: Destroy the chosen hires.",
  },
  'ST01-011': { str: 1100 },
  // Laval Sword gives +300 Strength (the official list says +500). No art yet.
  'ST01-018': { text: '[Equip 2] - Red hire.\n\n[Permanent] The equipped card has +300 strength.' },
  'ST01-012': { str: 1000 },
};

// Where each printed field sits on the 450 x 629 image (left, top, width, height in %).
const ERR_AT = {
  cost: [3, 2, 12.9, 9.2],
  str: [74.4, 4.3, 20, 5.6],
  tp: [49.3, 93, 6.7, 4.8],
  name: [10.4, 59.6, 70, 5.2],
  trait: [4, 64.9, 72, 3.5],
  text: [6, 68.7, 88, 22.2],
};
const errataOn = () => LS.get('gq.errata', true) !== false;
// The overlay for card c, or '' when it has none (or the image is not showing).
function errataH(c) {
  const e = ERRATA[c.no + (c.flipped ? '-b' : '')];
  if (!e || !errataOn()) return '';
  const box = k =>
      `style="left:${ERR_AT[k][0]}%;top:${ERR_AT[k][1]}%;width:${ERR_AT[k][2]}%;height:${ERR_AT[k][3]}%"`,
    num = k => (e[k] !== undefined ? `<i class="ex ex-${k}" ${box(k)}>${esc(e[k])}</i>` : ''),
    kw = t =>
      esc(t)
        .replace(/\[([^\]]+)\]/g, (m, k) => {
          const l = k.toLowerCase();
          return `<b class="${l === 'once per turn' ? 'r' : /counter attack|auto/.test(l) ? 'g' : 'b'}">[${k}]</b>`;
        })
        .replace(/\n/g, '<br>');
  return `<div class="erx" aria-hidden="true">${num('cost')}${num('str')}${num('tp')}${e.trait !== undefined ? `<i class="ex ex-trait" ${box('trait')}>${esc(e.trait)}</i>` : ''}${e.name !== undefined ? `<i class="ex ex-name" ${box('name')}>${esc(e.name)}</i>` : ''}${e.text !== undefined ? `<i class="ex ex-text" ${box('text')}><span>${kw(e.text)}</span></i>` : ''}</div>`;
}
