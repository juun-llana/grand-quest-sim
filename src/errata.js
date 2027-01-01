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
  'ST02-003': { str: 300, tp: 5 }, // Quickstep Scout: printed 400, errata 300
  'ST01-002': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-003': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-012': { tp: 10 }, // TP now printed as 10 on the card (was 2)
  'ST01-005': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-006': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-007': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-008': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-009': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-010': { tp: 10 }, // TP now printed as 10 on the card (was 2)
  'ST01-011': { tp: 10 }, // TP now printed as 10 on the card (was 2)
  'ST01-004': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST02-002': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST02-004': { tp: 5 }, // TP now printed as 5 on the card (was 1)
  'ST01-017': { cost: 2 }, // Lavalin Castle: printed 3, errata 2
  // Ciradyn (yellow) art arrived with older numbers and wording; these lines bring each picture to the current card.
  'ST02-005': {
    tp: 5,
    text: '[Optional] [On Rest] When your cards\u2019 effects switch this hire to rest mode (including as a cost), choose 1 yellow hire in your Battleground: The chosen hire gets +200 strength until the end of this turn.',
  }, // Klaudrake: new On Rest text
  'ST02-006': {
    cost: 2,
    str: 400,
    tp: 5,
    text: '[Optional] [On Rest] When your cards\u2019 effects switch this hire to rest mode (including as a cost), choose 1 rested hire with a cost of 5 or less in your opponent\u2019s Battleground: The chosen hire does not switch to active mode during your opponent\u2019s next Ready Phase.',
  }, // Thunder Roc: printed 3 / 700 / 2 TP, errata 2 / 400 / 1 TP
  'ST02-007': { tp: 5 }, // Skylight Chariot: printed 2 TP, errata 5
  'ST02-008': {
    tp: 5,
    text: '[Optional] [Once Per Turn] At the end of the battle that this card attacked a hire, rest a hire with a cost of 2 in your Battleground: Switch this card to active mode.',
  }, // Skyfall Dragon: printed 2 TP, errata 1 TP and new text
  'ST02-009': {
    str: 900,
    tp: 10,
    text: '[Optional] [On Recruit] Choose 1 rested hire with a cost of 5 or less in your opponent\u2019s Battleground: Destroy the chosen hire.',
  }, // Sunblade Knight: printed 1000 / 3 TP / cost 3 or less, errata 900 / 2 TP / cost 5 or less
  'ST02-010': {
    str: 1000,
    tp: 10,
    text: "[Permanent] [Opponent's Turn] If there are 2 or more rested hires in your opponent's Battleground, this card has +200 strength.",
  }, // Stratos Colossus: printed 1200 and +100, errata 1000 and +200
  'ST02-011': {
    cost: 6,
    str: 1200,
    tp: 10,
    text: "[Permanent] During your turn, this card has +100 strength for each rested card on your opponent's field.",
  }, // Stratos Winguard: printed 4 / 1000, errata 6 / 1200 and your turn only
  'ST02-012': {
    str: 1100,
    tp: 10,
    text: '[Swift] [Once Per Turn] During a battle, if there is 1 or more rest mode hire in your opponent\u2019s battleground, rest 1 hire in your Battleground with a cost of 2. Choose up to 1 hire in your opponent\u2019s Battleground: Switch the chosen hire to rest mode. Then, if it is your turn, draw 1 card.',
  }, // Stormlance Cavalier, Simeon: printed 1200 / 3 TP, errata 1100 / 2 TP and new text
  'ST02-013': { name: 'Defend the Weak' }, // printed as Stratos Shield
  'ST02-014': {
    name: 'Revitalization',
    cost: 1,
    text: '[Swift] Choose 1 hire with a cost of 2 in your Battleground: Switch the chosen hire to active mode. It cannot attack during this turn. Then, draw 1 card.',
  }, // printed as Force of the Wind, cost 2
  'ST02-016': { cost: 5 }, // Giant Thunderstorm: printed 7, errata 5
  'ST02-017': {
    text: '[Main] Rest this card: Recover 100 damage from your destination for each rested card on your opponent\u2019s field.',
  }, // Stratos Castle: new Main effect (printed a Field passive); errata 28 Dec replaced the +100 Strength boost with this heal
  'ST02-018': {
    text: '[Equip 2] - Yellow hire.\n\n[Permanent] The equipped card has +300 strength.',
  }, // Sunblade: printed +500, errata +300
};

// Where each printed field sits on the 450 x 629 image (left, top, width, height in %).
const ERR_AT = {
  cost: [3, 2, 12.9, 9.2],
  str: [74.4, 4.3, 20, 5.6],
  tp: [49.3, 93, 6.7, 4.8],
  name: [7.8, 59.6, 74, 5.2],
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
