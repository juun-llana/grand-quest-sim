/* ================= RULES ENGINE v0.3 (pure; no DOM) ================= */
const GQ = (() => {
  /* ---- MAP OF THIS FILE ----
   1  utilities, config (DEF/CFGNOTE) and card data (decks)      add new decks / config switches here
   2  state: zones, card + player constructors, newGame          add new zones / card fields here
   3  core rules: destroy, damage, scoring, attacks, turn steps    vanilla rules; they only EMIT events
   4  effects engine (4a registry .. 4i settle)                    add keywords, costs, instructions, events here
   5  act(): the single action dispatcher (pure, throws on illegal)
   6  AI: fxAI (effect choices), aiH (Standard), aiSearch (Smart)
   7  save-state migration
   UI (below the engine): rendering, input, setup dialog, README, tests (runTests)
   Rule of thumb: card data describes WHAT; section 4 decides WHEN and WHETHER; sections 3 and 5 never contain card names. */
  /* ===== 1. UTILITIES, CONFIG, CARD DATA ===== */
  // Deep copy. act() always works on a copy, so the state it was given is never changed.
  const clone = s => JSON.parse(JSON.stringify(s));
  // A card's current Strength: printed Strength plus every kind of bonus
  // (until end of turn, passive, permanent counter, until end of battle).
  const st = c => c.str + (c.bonus || 0) + (c.pb || 0) + (c.pc || 0) + (c.bb || 0) + (c.bo || 0);
  // Damage a card deals in combat: Strength plus [Permanent] damage bonuses (Laval Sword).
  const pw = c => st(c) + (c.dp || 0);
  // The eight plain test Hires (cost 1 to 8, Strength 200 + 200 per cost) used by the generic decks.
  const HIRES8 = Array.from({ length: 8 }, (_, i) => i + 1).map(c => ({
    name: 'Hire ' + c,
    no: 'PH-HIRE-' + c, // placeholder, not a real card yet
    cost: c,
    str: 200 + 200 * c,
    n: 4,
  }));
  // RULE FOR EVERY CARD: it has a unique card number in its `no` field (ST01-004), and everything that needs
  // to point at a card (targeting, conditions, art, deck lists, tests) uses that number, never the name.
  // Add each new card to a deck list and the CARD registry checks it for you (missing or duplicate numbers fail at load).
  // HOW A CARD IS WRITTEN. A card is a plain object; the fields you will touch most:
  //   name, type ('hire' | 'action' | 'equipment' ...), cost, str (Strength), tp (Treasure Points),
  //   col (colour), tribe, no (card number), n (how many copies go in the deck), kw (keywords, e.g. ['blocker'])
  //   ab  = abilities. Each one: { id, kind: 'triggered' | 'activated' | 'passive', on: <event>, timing,
  //         optional, targets: {t1: <target rule>}, effect: [<instructions>], text }
  //   Actions put timing / tg (target slots) / eff (instructions) straight on the card instead of in ab.
  // The 'text' is only what the player reads. The instructions in effect / eff are what actually runs.
  // Instructions (op: draw, damage, destroy ...) are defined in section 4f (OPS); events and keywords in 4a.
  /* ST01-002 Cave Goblin (red): vanilla Hire, no effect text. Replaces the placeholder Hire 1 in the Mordanis deck. */
  const GOBLIN = {
    name: 'Cave Goblin',
    type: 'hire',
    cost: 1,
    str: 400,
    tp: 5,
    col: 'red',
    tribe: 'Goblin',
    no: 'ST01-002',
    n: 2, // cut from 4 to 2 to make room for Lavalin Castle
  };
  /* ST01-003 Dynamite Goblin (red): replaces the placeholder Hire 2 in the Mordanis deck. */
  const DYNAMITE = {
    name: 'Dynamite Goblin',
    type: 'hire',
    cost: 2,
    str: 500,
    tp: 5,
    col: 'red',
    tribe: 'Goblin',
    no: 'ST01-003',
    n: 4,
    ab: [
      {
        id: 'dynamite',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: { t1: { zone: 'dest' } },
        effect: [{ op: 'damage', to: 't1', n: 200 }],
        text: '[Optional] [On Recruit] Choose a Destination: Deal 200 damage to the chosen Destination.',
      },
    ],
  };
  // The old placeholder action card (kept for the generic decks and older saved games).
  // ST01-017 Lavalin Castle (red Sustainable, cost 2; printed 3, errata): lives in the Camp. When one of your cards gets +Strength from
  // one of your card effects, you may rest it to Recover that much damage on your Destination. It readies on your turn.
  const CASTLE = {
    name: 'Lavalin Castle',
    no: 'ST01-017',
    type: 'sustainable',
    cost: 2,
    col: 'red',
    n: 2,
    ab: [
      {
        id: 'castle',
        kind: 'triggered',
        on: 'strength',
        role: 'tgt',
        who: 'ally',
        optional: true,
        cond: [{ c: 'byYou' }],
        cost: [{ op: 'restSelf' }],
        effect: [{ op: 'destination', n: 'ev' }],
        text: "[Optional] When your card's strength is increased by your card's effect, rest this card: Recover damage from your destination equal to the increase in strength.",
      },
    ],
  };
  const DESTROY = { name: 'Destroy One Hire', no: 'PH-DESTROY', type: 'action', cost: 5, n: 4 };
  /* Mordanis kill spell: power decides what you can remove */
  const CRUSH = {
    name: 'Crush the Weak',
    no: 'ST01-015',
    type: 'action',
    cost: 3,
    n: 2,
    col: 'red',
    tribe: 'Knight',
    timing: 'main',
    text: "[Main] Choose 1 of your hires. Then, choose 1 of your opponent's hires with strength less than or equal to your chosen hire's: Destroy the chosen opponent's hire.",
    tg: {
      t1: { owner: 'you', zone: 'bg', type: 'hire' },
      t2: { owner: 'opp', zone: 'bg', type: 'hire', str: { maxOf: 't1' } },
    },
    eff: [{ op: 'destroy', to: 't2' }],
  };
  /* ST01-012 Burgin the Brute (red): [Armor 200] = during combat this hire takes 200 less combat damage. Replaces the placeholder Hire 6 (4 copies assumed). */
  const LAVABAT = {
    name: 'Lava Bat',
    type: 'hire',
    cost: 2,
    str: 500,
    tp: 5,
    col: 'red',
    tribe: 'Beast',
    no: 'ST01-004',
    n: 4,
    ab: [
      {
        id: 'lavabat',
        kind: 'activated',
        timing: 'swift',
        cost: [{ op: 'restSelf' }],
        targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', opt: true } },
        effect: [{ op: 'strength', n: 100, to: 't1' }],
        text: '[Swift] Switch this card to rest mode. Choose up to 1 hire in your Battleground: Give the chosen hire +100 strength until the end of this turn.',
      },
    ],
  };
  const BURGIN = {
    name: 'Burgin the Brute',
    type: 'hire',
    cost: 6,
    str: 1000,
    tp: 10,
    col: 'red',
    tribe: 'Human/Knight',
    no: 'ST01-012',
    n: 4,
    armor: 200,
    ab: [
      {
        id: 'burgin',
        kind: 'triggered',
        on: 'attack',
        role: 'src',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'you', zone: 'bg', type: 'hire' } },
        effect: [{ op: 'strength', n: 100, to: 't1' }],
        text: '[Optional] [On Attack] Choose 1 hire in your Battleground: Give the chosen hire +100 strength until the end of this turn.',
      },
    ],
  };
  /* ST01-005 Lavalin Mage (red): when one of YOUR card effects raises its strength, once per turn draw 1 then discard 1 (you choose). Replaces the placeholder Hire 3 (4 copies assumed). No art yet: shows the placeholder face. */
  const LAVALIN = {
    name: 'Lavalin Mage',
    type: 'hire',
    cost: 3,
    str: 700,
    tp: 5,
    col: 'red',
    tribe: 'Wizard',
    no: 'ST01-005',
    n: 4,
    ab: [
      {
        id: 'lavalin',
        kind: 'triggered',
        on: 'strength',
        role: 'tgt',
        who: 'self',
        once: 'turn',
        cond: [{ c: 'byYou' }],
        effect: [
          { op: 'draw', n: 1 },
          { op: 'discard', n: 1 },
        ],
        text: "[Auto] [Once Per Turn] When this card's strength is increased by one of your card effects: Draw 1 card and discard 1 card.",
      },
    ],
  };
  /* ST01-006 Laval Captain (red): [Optional] When your Destination is breached, rest this card: Recover all damage from your destination. Cost 4, Strength 900. Resting it is the limit (no separate once-per-turn wording). */
  const LAVALCAP = {
    name: 'Laval Captain',
    type: 'hire',
    cost: 4,
    str: 900,
    tp: 5,
    col: 'red',
    tribe: 'Human',
    no: 'ST01-006',
    n: 4,
    ab: [
      {
        id: 'lavalcap',
        kind: 'triggered',
        on: 'breach',
        role: 'tgt',
        who: 'ally',
        optional: true,
        cost: [{ op: 'restSelf' }],
        effect: [{ op: 'recover' }],
        text: '[Optional] When your Destination is breached, rest this card: Recover all damage from your destination.',
      },
    ],
  };
  /* ST01-007 Charhound (red): 800 Strength. [Auto] [Once Per Turn] When this card's strength is increased by one of your card effects: choose up to 1 Hire in your opponent's Battleground with 700 or less Strength and destroy it. (The old [Main] (1) +200 pump was removed.) */
  const CHARHOUND = {
    name: 'Charhound',
    type: 'hire',
    cost: 4,
    str: 800,
    tp: 5,
    col: 'red',
    tribe: 'Beast',
    no: 'ST01-007',
    n: 4,
    ab: [
      {
        id: 'charhound',
        kind: 'triggered',
        on: 'strength',
        role: 'tgt',
        who: 'self',
        once: 'turn',
        cond: [{ c: 'byYou' }],
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire', str: { max: 700 }, opt: true } },
        effect: [{ op: 'destroy', to: 't1' }],
        text: '[Auto] [Once Per Turn] When this card’s strength is increased by your card’s effect, choose up to 1 hire in your opponent’s Battleground with 700 or less strength: Destroy the chosen hire.',
      },
    ],
  };
  /* ST01-008 Crimson Squire, Karis (red): [Auto] when the strength of one of YOUR cards is increased by YOUR Mordanis Captain's effect, this card gains +200 until end of turn (not once-per-turn: the Captain's own ability already is). Cost 4 again, so it replaces the placeholder Hire 7 (4 copies assumed). No art yet. */
  const KARIS = {
    name: 'Crimson Squire, Karis',
    type: 'hire',
    cost: 4,
    str: 900,
    tp: 5,
    col: 'red',
    tribe: 'Human/Knight',
    no: 'ST01-008',
    n: 2,
    ab: [
      {
        id: 'karis',
        kind: 'triggered',
        on: 'strength',
        role: 'tgt',
        who: 'ally',
        cond: [{ c: 'evSrc', cap: true, no: 'ST01-001', owner: 'you' }],
        effect: [{ op: 'strength', n: 200, to: 'self' }],
        text: '[Auto] When your card\'s strength is increased by your "Mordanis" Captain\'s effect: This card gains +200 strength until the end of this turn.',
      },
    ],
  };
  /* ST01-009 Mountain Ogre (red): the first Blocker. [Blocker] lets it intercept a Destination attack (it Rests when it blocks); [Optional] [On Block]: +200 Strength until end of turn (the printed card). Cost 4 again, so it replaces the last placeholder, Hire 8 (4 copies assumed). No art yet. */
  const OGRE = {
    name: 'Mountain Ogre',
    type: 'hire',
    cost: 4,
    str: 900,
    tp: 5,
    col: 'red',
    tribe: 'Ogre',
    no: 'ST01-009',
    n: 2,
    kw: ['blocker'],
    ab: [
      {
        id: 'ogre',
        kind: 'triggered',
        on: 'block',
        role: 'src',
        who: 'self',
        optional: true,
        effect: [{ op: 'strength', n: 200, to: 'self' }],
        text: '[Optional] [On Block]: This hire gets +200 strength until the end of this turn.',
      },
    ],
  };
  /* ST01-010 Goblin Brute (red): [Optional] [On Recruit] destroy 1 opposing Hire with 900 or less Strength (Active or Rested). No placeholder Hire was left to replace, so its 4 copies are added to the Mordanis deck, which is now 44 cards (the plan is to grow decks toward 50). */
  const BRUTE = {
    name: 'Goblin Brute',
    type: 'hire',
    cost: 5,
    str: 900,
    tp: 10,
    col: 'red',
    tribe: 'Goblin',
    no: 'ST01-010',
    n: 4,
    ab: [
      {
        id: 'brute',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire', str: { max: 900 } } },
        effect: [{ op: 'destroy', to: 't1' }],
        text: "[Optional] [On Recruit] Choose 1 hire in your opponent's Battleground with 900 or less strength: Destroy the chosen hire.",
      },
    ],
  };
  /* ST01-011 Crimson Tactician, Salem (red): [Optional] when one of your cards gets +Strength from one of your effects, weaken an opposing Hire by 300 until end of turn. The boss card: 2 copies, so the Mordanis deck stays at 50. */
  const SALEM = {
    name: 'Crimson Tactician, Salem',
    type: 'hire',
    cost: 6,
    str: 1100,
    tp: 10,
    col: 'red',
    tribe: 'Human',
    no: 'ST01-011',
    n: 2,
    ab: [
      {
        id: 'salem',
        kind: 'triggered',
        on: 'strength',
        role: 'tgt',
        who: 'ally',
        optional: true,
        cond: [{ c: 'byYou' }],
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
        effect: [{ op: 'strength', n: -300, to: 't1' }],
        text: "[Optional] When your card's strength is increased by your card's effect, choose 1 hire in your opponent's Battleground: Give the chosen hire -300 strength until the end of this turn.",
      },
    ],
  };
  /* ST01-013 Blazing Parry (red Action): [Counter Attack] your attacked Hire in the Battleground (never a Destination, so it cannot be played against a Destination attack; and it is too late once a Blocker has blocked) gets +500 Strength until the end of this battle. The bonus ends after the battle's damage, so damage that is then at or above the Hire's own Strength destroys it. 4 copies assumed. */
  const BPARRY = {
    name: 'Blazing Parry',
    type: 'action',
    cost: 1,
    n: 4,
    col: 'red',
    no: 'ST01-013',
    timing: 'counter',
    text: '[Counter Attack]: Your defending hire gains +500 strength until the end of this battle.',
    eff: [{ op: 'strength', n: 500, to: 'defender', until: 'battle' }],
  };
  /* ST01-014 Fortification (red Action, Knight): [Main] choose 1 of your RED Hires: it gets +100 Strength and [Blocker] until the end of your opponent's next turn
     (their next end phase). The +100 is a card effect raising Strength, so it fires Mage, Charhound, Castle, Salem and Karis. Replaces Laval Sword Slash. */
  const FORT = {
    name: 'Fortification',
    type: 'action',
    cost: 2,
    n: 2,
    col: 'red',
    tribe: 'Knight',
    no: 'ST01-014',
    timing: 'main',
    text: "[Main] Choose 1 red hire in your battleground: The chosen hire gains +100 strength and [Blocker] until your opponent's next end phase.",
    tg: { t1: { owner: 'you', zone: 'bg', type: 'hire', col: 'red' } },
    eff: [
      { op: 'strength', n: 100, to: 't1', until: 'oppEnd' },
      { op: 'keyword', kw: 'blocker', to: 't1', until: 'oppEnd' },
    ],
  };
  /* ST01-016 Lava Slide (red Action, Flame): [Main] choose up to 2 Hires on your opponent's field with 1000 or less Strength: destroy them. "Up to 2" is modelled as one required target plus one optional, different second target. 2 copies; Crush the Weak was cut from 4 to 2 to keep the deck at 50. */
  const SLIDE = {
    name: 'Lava Slide',
    type: 'action',
    cost: 5,
    n: 2,
    col: 'red',
    tribe: 'Flame',
    no: 'ST01-016',
    timing: 'main',
    text: "[Main] Choose up to 2 hires on your opponent's field with 1000 or less strength: Destroy the chosen hires.",
    tg: {
      t1: { owner: 'opp', zone: 'bg', type: 'hire', str: { max: 1000 } },
      t2: { owner: 'opp', zone: 'bg', type: 'hire', str: { max: 1000 }, opt: true, distinct: 't1' },
    },
    eff: [
      { op: 'destroy', to: 't1' },
      { op: 'destroy', to: 't2' },
    ],
  };
  const SWORD = {
    name: 'Laval Sword',
    type: 'equipment',
    cost: 2,
    eq: 2,
    n: 2,
    col: 'red',
    tribe: 'Knight/Flame',
    no: 'ST01-018',
    eqTg: { col: 'red' },
    text: '[Equip 2] - Red hire.\n\n[Permanent] The equipped card has +300 strength.',
    ab: [
      {
        id: 'lavasword',
        kind: 'passive',
        mod: { op: 'strength', n: 300, to: 'attached' },
        text: '[Permanent] The equipped card has +300 strength.',
      },
    ],
  };
  const DECK_M = HIRES8.map(h =>
    h.cost === 1
      ? Object.assign({}, h, { n: 0 })
      : h.cost === 2
        ? Object.assign({}, h, { n: h.n - DYNAMITE.n })
        : h.cost === 3
          ? Object.assign({}, h, { n: h.n - LAVALIN.n })
          : h.cost === 4
            ? Object.assign({}, h, { n: h.n - LAVALCAP.n })
            : h.cost === 5
              ? Object.assign({}, h, { n: h.n - CHARHOUND.n })
              : h.cost === 7
                ? Object.assign({}, h, { n: 0 })
                : h.cost === 8
                  ? Object.assign({}, h, { n: 0 })
                  : h.cost === 6
                    ? Object.assign({}, h, { n: h.n - BURGIN.n })
                    : h
  )
    .filter(h => h.n > 0)
    .concat([
      GOBLIN,
      DYNAMITE,
      BURGIN,
      LAVALIN,
      LAVALCAP,
      CHARHOUND,
      KARIS,
      OGRE,
      BRUTE,
      SALEM,
      BPARRY,
      FORT,
      SLIDE,
      SWORD,
    ])
    .concat([
      CRUSH,
      LAVABAT,
      CASTLE,
      {
        name: 'Mordanis',
        cap: true,
        fx: 'boost',
        n: 1,
        cost: 6,
        str: 1200,
        tp: 5,
        front: 200,
        back: 300,
        descend: 5,
        no: 'ST01-001',
        frontName: 'Crimson Knight, Mordanis',
        backName: 'Crimson Knight, Mordanis',
        tribe: 'Human/Knight',
        ftext:
          '[Main] [Once Per Turn] (1) Choose 1 hire in your Battleground: Give the chosen hire +200 strength until the end of this turn.\n[Descend] (5): Flip this card over and play it to your Battleground. Then, you cannot activate [Descend] for the duration of the game.',
        btext:
          '[Main] [Once Per Turn] (1) Choose 1 hire in your Battleground: Give the chosen hire +300 strength until the end of this turn.',
      },
    ]);
  /* Ciradyn kill spell: punishes Hires that were left Rested */
  /* ST02-004 Radiant Fox (yellow Beast): [Optional] [On Recruit] Priority recruit 1 cost-2 Hire (not a Radiant Fox) from hand.
     NORMAL recruit = the Recruit action, paying the cost. PRIORITY recruit = recruiting without paying the cost (op 'priorityRecruit').
     Both are recruits: [On Recruit] abilities trigger and summoning sickness applies to either. */
  const FOX = {
    name: 'Radiant Fox',
    no: 'ST02-004',
    tribe: 'Beast',
    type: 'hire',
    cost: 2,
    str: 300,
    tp: 5,
    col: 'yellow',
    n: 4,
    ab: [
      {
        id: 'fox',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: {
          t1: {
            owner: 'you',
            zone: 'hand',
            type: 'hire',
            cost: { min: 2, max: 2 },
            notNo: 'ST02-004',
          },
        },
        effect: [{ op: 'priorityRecruit', to: 't1' }],
        text: '[Optional] [On Recruit]: Priority recruit 1 hire with a cost of 2, other than “Radiant Fox”, from your hand.',
      },
    ],
  };
  /* ST02-018 Sunblade (yellow Equipment, Knight): [Equip 2] - Yellow hire. [Permanent] +300 Strength. Same build as Laval Sword; 2 copies (two placeholder Initiates cut out to keep the deck at 40). */
  const SUNBLADE = {
    name: 'Sunblade',
    type: 'equipment',
    cost: 2,
    eq: 2,
    n: 2,
    col: 'yellow',
    tribe: 'Knight',
    no: 'ST02-018',
    eqTg: { col: 'yellow' },
    text: '[Equip 2] - Yellow hire.\n\n[Permanent] The equipped card has +300 strength.',
    ab: [
      {
        id: 'sunblade',
        kind: 'passive',
        mod: { op: 'strength', n: 300, to: 'attached' },
        text: '[Permanent] The equipped card has +300 strength.',
      },
    ],
  };
  /* ST02-002 Cloud Hatchling (yellow): vanilla cost-1 Hire. It replaces the placeholder cost-1 Hire (same 4 copies). */
  const CLOUD = {
    name: 'Cloud Hatchling',
    no: 'ST02-002',
    type: 'hire',
    cost: 1,
    str: 400,
    tp: 5,
    col: 'yellow',
    tribe: 'Beast',
    n: 2,
  };
  /* ST02-003 Quickstep Scout (yellow): cost-1 Hire, 300 Strength (errata, was 400), [Optional] [On Recruit] Rest 1 opposing Hire (no cost cap). 4 copies; the placeholder Hire 8 was cut out to keep the deck at 40. */
  /* ST02-007 Skylight Chariot (yellow Knight Hire, cost 4, 800, 1 TP): [Optional] [On Attack] rest 1 enemy hire. The printed 2 TP and "Switch ... to rest mode" were changed to 1 TP and "Rest the chosen hire" by the designer. 2 copies, added on top (the deck grows towards 50). */
  const CHARIOT = {
    name: 'Skylight Chariot',
    no: 'ST02-007',
    type: 'hire',
    cost: 4,
    str: 800,
    tp: 5,
    col: 'yellow',
    tribe: 'Knight',
    n: 4,
    ab: [
      {
        id: 'chariot',
        kind: 'triggered',
        on: 'attack',
        role: 'src',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
        effect: [{ op: 'rest', to: 't1' }],
        text: '[Optional] [On Attack] Choose 1 hire in your opponent\u2019s Battleground: Rest the chosen hire.',
      },
    ],
  };
  /* ST02-005 Klaudrake (yellow Dragon Hire, cost 2, 500, 1 TP): generalised by the designer from "Skyfall Dragon +200 attack" to: when THIS hire is rested by your own cards (an effect, or a rest paid as a cost; never by the opponent's cards, never by attacking), choose 1 yellow hire in your Battleground (itself allowed): +200 strength this turn. Not once per turn. 2 copies, added on top (deck grows towards 50). */
  const KLAUDRAKE = {
    name: 'Klaudrake',
    no: 'ST02-005',
    type: 'hire',
    cost: 2,
    str: 500,
    tp: 5,
    col: 'yellow',
    tribe: 'Dragon',
    n: 4,
    ab: [
      {
        id: 'klaudrake',
        kind: 'triggered',
        on: 'rest',
        role: 'src',
        who: 'self',
        optional: true,
        cond: [{ c: 'byYou' }],
        targets: { t1: { owner: 'you', zone: 'bg', type: 'hire', col: 'yellow' } },
        effect: [{ op: 'strength', n: 200, to: 't1' }],
        text: '[Optional] [On Rest] When your cards\u2019 effects switch this hire to rest mode (including as a cost), choose 1 yellow hire in your Battleground: The chosen hire gets +200 strength until the end of this turn.',
      },
    ],
  };
  /* ST02-006 Thunder Roc (yellow Beast Hire, cost 2, 400, 1 TP; printed 2 TP lowered to 1 by the designer): same trigger as Klaudrake (rested by YOUR cards, effect or cost, never the opponent's, never attacking). Choose 1 RESTED enemy hire with cost 5 or less (rested added by the designer): it does not switch to active mode during its owner's next Ready Phase. 2 copies, added on top (deck grows towards 50). */
  const ROC = {
    name: 'Thunder Roc',
    no: 'ST02-006',
    type: 'hire',
    cost: 2,
    str: 400,
    tp: 5,
    col: 'yellow',
    tribe: 'Beast',
    n: 4,
    ab: [
      {
        id: 'roc',
        kind: 'triggered',
        on: 'rest',
        role: 'src',
        who: 'self',
        optional: true,
        cond: [{ c: 'byYou' }],
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested', cost: { max: 5 } } },
        effect: [{ op: 'freeze', to: 't1' }],
        text: '[Optional] [On Rest] When your cards\u2019 effects switch this hire to rest mode (including as a cost), choose 1 rested hire with a cost of 5 or less in your opponent\u2019s Battleground: The chosen hire does not switch to active mode during your opponent\u2019s next Ready Phase.',
      },
    ],
  };
  /* ST02-008 Skyfall Dragon (yellow Dragon Hire, cost 4, 900, 1 TP): [Optional] at the end of a battle in which this card attacked a Hire, rest 1 of your ACTIVE hires with a cost of exactly 2 (the cost; counts as your card resting it, so Klaudrake and Thunder Roc react): switch this card to active mode. A Destination attack is not such a battle. 2 copies, added on top (deck grows towards 50). */
  const DRAGON = {
    name: 'Skyfall Dragon',
    no: 'ST02-008',
    type: 'hire',
    cost: 4,
    str: 900,
    tp: 5,
    col: 'yellow',
    tribe: 'Dragon',
    n: 2,
    ab: [
      {
        id: 'skyfall',
        kind: 'triggered',
        on: 'battleEnd',
        role: 'src',
        who: 'self',
        optional: true,
        once: 'turn',
        cost: [{ op: 'restTarget', to: 't1' }],
        targets: {
          t1: { owner: 'you', zone: 'bg', type: 'hire', is: 'active', cost: { min: 2, max: 2 } },
        },
        effect: [{ op: 'ready', to: 'self' }],
        text: '[Optional] [Once Per Turn] At the end of the battle that this card attacked a hire, rest a hire with a cost of 2 in your Battleground: Switch this card to active mode.',
      },
    ],
  };
  const RESTER = {
    name: 'Quickstep Scout',
    no: 'ST02-003',
    type: 'hire',
    cost: 1,
    str: 300,
    tp: 5,
    col: 'yellow',
    tribe: 'Human',
    n: 4,
    ab: [
      {
        id: 'rester',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
        effect: [{ op: 'rest', to: 't1' }],
        text: '[Optional] [On Recruit] Choose 1 hire in your opponent\u2019s Battleground: Rest the chosen hire.',
      },
    ],
  };
  /* ST02-016 Giant Thunderstorm (yellow Action, Thunder, cost 5, was 7): [Activate Main] choose up to 2 RESTED Hires with cost 5 or less on the opponent's field: destroy them.
     "Up to 2" = one required target plus one optional different one (same as Lava Slide). 2 copies; two placeholder Hire 7 were cut out to keep the deck at 40. */
  const STORM = {
    name: 'Giant Thunderstorm',
    type: 'action',
    cost: 5,
    n: 2,
    col: 'yellow',
    tribe: 'Thunder',
    no: 'ST02-016',
    timing: 'main',
    text: "[Activate Main] Choose up to 2 rested hires with a cost of 5 or less on your opponent's field: Destroy the chosen hires.",
    tg: {
      t1: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested', cost: { max: 5 } },
      t2: {
        owner: 'opp',
        zone: 'bg',
        type: 'hire',
        is: 'rested',
        cost: { max: 5 },
        opt: true,
        distinct: 't1',
      },
    },
    eff: [
      { op: 'destroy', to: 't1' },
      { op: 'destroy', to: 't2' },
    ],
  };
  /* ST02-013 Defend the Weak (yellow Action, cost 1): [Counter Attack] switch the attack target to a Rested Hire in your Battleground.
     It answers a Hire attack or a Destination attack, goes before any Blocker decision, and the new target must be a different Rested Hire of yours (so a Destination attack becomes a Hire attack). New card: it ADDS to the deck (the deck grows towards 50). */
  const STRATOS = {
    name: 'Defend the Weak',
    type: 'action',
    cost: 1,
    n: 4,
    col: 'yellow',
    no: 'ST02-013',
    timing: 'counter',
    cAny: true,
    text: '[Counter Attack]: Switch the attack target to a resting hire in your Battleground.',
    tg: { t1: { owner: 'you', zone: 'bg', type: 'hire', is: 'rested', notAtkTgt: true } },
    eff: [{ op: 'redirect', to: 't1' }],
  };
  /* ST02-014 Revitalization (yellow Action, cost 1; renamed from Revitalizing Wind on 26 December): [Swift] choose 1 Hire with a cost of 2 in your Battleground: switch it to active mode; it cannot attack during this turn; then draw 1 card. The mark (c.na = the turn number) lasts only for the turn it was set, so on your opponent's turn it changes nothing. 2 copies (was 4: cut to 2 on 26 December so that Severance fits and the deck stays at 50). */
  const WIND = {
    name: 'Revitalization',
    no: 'ST02-014',
    type: 'action',
    cost: 1,
    n: 2,
    col: 'yellow',
    timing: 'swift',
    text: '[Swift] Choose 1 hire with a cost of 2 in your Battleground: Switch the chosen hire to active mode. It cannot attack during this turn. Then, draw 1 card.',
    tg: { t1: { owner: 'you', zone: 'bg', type: 'hire', cost: { min: 2, max: 2 } } },
    eff: [
      { op: 'ready', to: 't1' },
      { op: 'noAttack', to: 't1' },
      { op: 'draw', n: 1 },
    ],
  };
  /* ST02-015 Severance: yellow Action, cost 4 (was 6), 2 copies, paired with Crush the Weak (ST01-015) which also has 2. */
  const SEVER = {
    name: 'Severance',
    no: 'ST02-015',
    type: 'action',
    cost: 4,
    n: 2,
    col: 'yellow',
    timing: 'main',
    text: "[Main] Choose 1 rested hire in your opponent's Battleground: Destroy the chosen hire.",
    tg: { t1: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested' } },
    eff: [{ op: 'destroy', to: 't1' }],
  };
  // The Ciradyn (yellow) deck. Still a placeholder: plain Hires, Radiant Fox, Severance, Initiates and its Captain.
  /* ST02-009 Sunblade Knight (yellow Knight Hire, cost 5, 900 Strength (lowered from 1000), 2 TP): [Optional] [On Recruit] destroy 1 RESTED Hire with cost 5 or less in the opponent's Battleground. 4 copies; they replace 4 placeholder Hires so the deck stays at 50. */
  const SBKNIGHT = {
    name: 'Sunblade Knight',
    no: 'ST02-009',
    type: 'hire',
    cost: 5,
    str: 900,
    tp: 10,
    col: 'yellow',
    tribe: 'Knight',
    n: 4,
    ab: [
      {
        id: 'sbknight',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: {
          t1: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested', cost: { max: 5 } },
        },
        effect: [{ op: 'destroy', to: 't1' }],
        text: '[Optional] [On Recruit] Choose 1 rested hire with a cost of 5 or less in your opponent\u2019s Battleground: Destroy the chosen hire.',
      },
    ],
  };
  /* ST02-012 Stormlance Cavalier, Simeon (yellow Knight/Human Hire, cost 6, 1100 Strength, 2 TP): [Swift] [Once Per Turn] during a battle, if the opponent has 1 or more Rested Hires (lowered from 2), rest 1 Active cost-2 Hire of yours (the cost): choose up to 1 opposing Hire and rest it; then, if it is your turn, draw 1 card. Both rests are your card's doing, so Klaudrake and Thunder Roc can react. 4 copies; they replace placeholder Hires so the deck stays at 50. */
  const SIMEON = {
    name: 'Stormlance Cavalier, Simeon',
    no: 'ST02-012',
    type: 'hire',
    cost: 6,
    str: 1100,
    tp: 10,
    col: 'yellow',
    tribe: 'Knight/Human',
    n: 2,
    ab: [
      {
        id: 'simeon',
        kind: 'activated',
        timing: 'swift',
        once: 'turn',
        cond: [
          { c: 'inBattle' },
          { c: 'count', spec: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested' }, min: 1 },
        ],
        cost: [{ op: 'restTarget', to: 't1' }],
        targets: {
          t1: { owner: 'you', zone: 'bg', type: 'hire', is: 'active', cost: { min: 2, max: 2 } },
          t2: { owner: 'opp', zone: 'bg', type: 'hire', opt: true },
        },
        effect: [
          { op: 'rest', to: 't2' },
          { op: 'if', cond: [{ c: 'yourTurn' }], then: [{ op: 'draw', n: 1 }] },
        ],
        text: '[Swift] [Once Per Turn] During a battle, if there is 1 or more rest mode hire in your opponent\u2019s battleground, rest 1 hire in your Battleground with a cost of 2. Choose up to 1 hire in your opponent\u2019s Battleground: Switch the chosen hire to rest mode. Then, if it is your turn, draw 1 card.',
      },
    ],
  };
  /* ST02-010 Stratos Colossus (yellow Giant/Thunder Hire, cost 5, 1000 Strength, 2 TP): [Blocker]. [Permanent] [Opponent's Turn]: while the opponent has 2 or more RESTED Hires in their Battleground, it has +200 Strength (so it defends at 1200). The bonus is a passive, recomputed all the time, so it only exists on the opponent's turn. 2 copies: they replace the 2 placeholder Hire 3s so the deck stays at 50 (a 4-copy set would need 2 real cards cut). */
  const COLOSSUS = {
    name: 'Stratos Colossus',
    no: 'ST02-010',
    type: 'hire',
    cost: 5,
    str: 1000,
    tp: 10,
    col: 'yellow',
    tribe: 'Giant/Thunder',
    kw: ['blocker'],
    n: 2,
    ab: [
      {
        id: 'colossus',
        kind: 'passive',
        mod: { op: 'strength', n: 200, to: 'self' },
        cond: [
          { c: 'oppTurn' },
          { c: 'count', spec: { owner: 'opp', zone: 'bg', type: 'hire', is: 'rested' }, min: 2 },
        ],
        text: "[Permanent] [Opponent's Turn] If there are 2 or more rested hires in your opponent's Battleground, this card has +200 strength.",
      },
    ],
  };
  /* ST02-011 Stratos Winguard (yellow Human Hire, cost 6, 1200 Strength, 2 TP): [Permanent] +100 Strength for each RESTED card on the opponent's field. "Field" is the Camp plus the Battleground (so rested Camp cards count, the Destination and the Captain's zone do not). A passive with a count (mod.per), recomputed all the time. ERRATA 26 Dec: it only applies during YOUR turn (cond yourTurn), because it was too strong on defense; on the opponent's turn it is plain 1200. No art yet, so no errata overlay is needed. */
  const WINGUARD = {
    name: 'Stratos Winguard',
    no: 'ST02-011',
    type: 'hire',
    cost: 6,
    str: 1200,
    tp: 10,
    col: 'yellow',
    tribe: 'Human',
    n: 4,
    ab: [
      {
        id: 'winguard',
        kind: 'passive',
        cond: [{ c: 'yourTurn' }],
        mod: {
          op: 'strength',
          n: 100,
          to: 'self',
          per: { owner: 'opp', zone: ['bg', 'camp'], is: 'rested' },
        },
        text: "[Permanent] During your turn, this card has +100 strength for each rested card on your opponent's field.",
      },
    ],
  };
  /* COPY RATIOS follow the red deck: each yellow card paired with a red one has the red card's copies (Cave Goblin 2 = Cloud Hatchling 2, Laval Sword 2 = Sunblade 2, Goblin Brute 4 = Sunblade Knight 4, Blazing Parry 4 = Defend the Weak 4, Lava Slide 2 = Giant Thunderstorm 2, Karis 2 = Skyfall Dragon 2, Salem 2 = Simeon 2, Mountain Ogre 2 = Stratos Colossus 2). The unpaired yellow cards are at 4. No slots are short of 50 are placeholder Hire 3s until more real cards arrive. */
  /* ST02-017 Stratos Castle (yellow Sustainable, cost 2, was 3): lives in the Camp. ERRATA 28 Dec: [Main] Rest this card: Recover 100 damage from your Destination for each rested card on your opponent's field (their Battleground and Camp). It readies at the start of your turn like every Camp card, so it is one use per turn cycle. The first version was a +100 Strength boost per rested enemy Hire (replaced). 2 copies (the red Castle has 2), they replace the 2 placeholder Hire 3s so the deck stays at 50. */
  const SCASTLE = {
    name: 'Stratos Castle',
    no: 'ST02-017',
    type: 'sustainable',
    cost: 2,
    col: 'yellow',
    n: 2,
    ab: [
      {
        id: 'scastle',
        kind: 'activated',
        timing: 'main',
        cost: [{ op: 'restSelf' }],
        effect: [
          {
            op: 'destination',
            n: 100,
            per: { owner: 'opp', zone: ['bg', 'camp'], is: 'rested' },
          },
        ],
        text: "[Main] Rest this card: Recover 100 damage from your destination for each rested card on your opponent's field.",
      },
    ],
  };
  const PH_FILL = { 3: 0, 5: 0, 6: 0 }; // placeholder Hires that only fill the deck up to 50 (cost: copies)
  const DECK_C = HIRES8.map(h => Object.assign({}, h, { n: PH_FILL[h.cost] || 0 })).concat([
    CLOUD,
    RESTER,
    CHARIOT,
    KLAUDRAKE,
    ROC,
    DRAGON,
    SBKNIGHT,
    SIMEON,
    COLOSSUS,
    WINGUARD,
    FOX,
    SEVER,
    SUNBLADE,
    STORM,
    STRATOS,
    WIND,
    SCASTLE,
    { name: 'Initiate', no: 'PH-INITIATE', cost: 2, str: 100, n: 0 },
    {
      name: 'Ciradyn',
      no: 'ST02-001',
      cap: true,
      fx: 'ward',
      n: 1,
      cost: 6,
      str: 1200,
      tp: 5,
      front: 0,
      back: 100,
      descend: 5,
      frontName: 'Gale Knight, Ciradyn',
      backName: 'Gale Knight, Ciradyn',
      tribe: 'Archangel/Knight',
      ftext:
        "[Main] [Once Per Turn] (1) Choose 1 rested hire in your opponent's Battleground: The chosen hire does not deal combat damage this turn.\n[Descend] (5): Flip this card over and play it to your Battleground. Then, you cannot activate [Descend] for the duration of the game.",
      btext:
        "[Main] [Once Per Turn] (1) Choose 1 rested hire in your opponent's Battleground: Until the end of this turn, the chosen hire does not deal combat damage and gets -100 strength.",
    },
  ]);
  /* ST03-002 Snapping Sea Turtle (blue): vanilla cost-1 Hire, 400 Strength, 1 TP, Sea Creature. 2 copies (like Cave Goblin and Cloud Hatchling); it takes 2 of the 6 placeholder cost-1 Hires, so the deck stays at 50. */
  const TURTLE = {
    name: 'Snapping Sea Turtle',
    no: 'ST03-002',
    type: 'hire',
    cost: 1,
    str: 400,
    tp: 5,
    col: 'blue',
    tribe: 'Sea Creature',
    n: 2,
  };
  /* ST03-003 Trident Cadet (blue Human/Knight Hire, cost 1, 300 Strength, 1 TP): [Optional] [On Recruit] send 1 opposing Hire with cost 2 or less to its owner's Camp; it returns Active at the start of your next Ready Phase (same return as Falwyn). 4 copies (unpaired), replacing the last 4 placeholder cost-1 Hires. */
  const CADET = {
    name: 'Trident Cadet',
    no: 'ST03-003',
    type: 'hire',
    cost: 1,
    str: 300,
    tp: 5,
    col: 'blue',
    tribe: 'Human/Knight',
    n: 4,
    ab: [
      {
        id: 'cadet',
        kind: 'triggered',
        on: 'recruit',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'opp', zone: 'bg', type: 'hire', cost: { max: 2 } } },
        effect: [{ op: 'camp', to: 't1' }],
        text: "[Optional] [On Recruit] Choose 1 hire in your opponent's Battleground with a cost of 2 or less: Send the chosen hire to its owner's camp. At the beginning of your next Ready Phase, return the hire to its owner's Battleground.",
      },
    ],
  };
  /* ST03-004 Coral Snake (blue Sea Creature Hire, cost 2, 500 Strength, 1 TP): [Auto] When this card moves from your Camp to your Battleground: draw 1 card, then put 1 card from your hand on the bottom of your deck. Triggers on the return from the Camp (event 'fromCamp'), whoever sent it there. 4 copies (unpaired). */
  const SNAKE = {
    name: 'Coral Snake',
    no: 'ST03-004',
    type: 'hire',
    cost: 2,
    str: 500,
    tp: 5,
    col: 'blue',
    tribe: 'Sea Creature',
    n: 4,
    ab: [
      {
        id: 'snake',
        kind: 'triggered',
        on: 'fromCamp',
        who: 'self',
        effect: [{ op: 'draw', n: 1 }, { op: 'bottom' }],
        text: '[Auto] When this card moves from your Camp to your Battleground: Draw 1 card, then place 1 card from your hand on the bottom of your deck.',
      },
    ],
  };
  /* Submerge (blue Action, cost 4, number still to come: PH-SUBMERGE): [Main] choose 1 Hire in the opponent's Battleground: send it to its owner's Camp. It has no return clause, so the Hire stays there (hard removal; a card in the Camp can still be a target of future blue effects). Any Hire, Active or Rested, any cost. Opponent only, because with no way back, sending your own Hire away would only be a misplay (one-line change in tg to allow both). 2 copies like Severance and Crush the Weak. */
  const SUBMERGE = {
    name: 'Submerge',
    no: 'PH-SUBMERGE',
    type: 'action',
    cost: 4,
    n: 2,
    col: 'blue',
    timing: 'main',
    text: "[Main] Choose 1 hire in your opponent's Battleground: Send the chosen hire to its owner's camp.",
    tg: { t1: { owner: 'opp', zone: 'bg', type: 'hire' } },
    eff: [{ op: 'camp', to: 't1', stay: true }],
  };
  /* Blue dual removal (placeholder PH-DUAL, name and number still to come): blue Action, cost 5, 2 copies (pairs with Lava Slide and Giant Thunderstorm). [Main] choose up to 2 Hires with cost 5 or less in the opponent's Battleground (Active or Rested): the FIRST chosen goes to its owner's Camp for good (same as Submerge), the SECOND to the bottom of its owner's deck. With only one chosen, it goes to the Camp. */
  const DUAL = {
    name: 'Dual Removal',
    no: 'PH-DUAL',
    type: 'action',
    cost: 5,
    n: 2,
    col: 'blue',
    timing: 'main',
    text: "[Main] Choose up to 2 hires with a cost of 5 or less in your opponent's Battleground: Send the first chosen hire to its owner's camp and place the second chosen hire on the bottom of its owner's deck.",
    tg: {
      t1: { owner: 'opp', zone: 'bg', type: 'hire', cost: { max: 5 } },
      t2: { owner: 'opp', zone: 'bg', type: 'hire', cost: { max: 5 }, opt: true, distinct: 't1' },
    },
    eff: [
      { op: 'camp', to: 't1', stay: true },
      { op: 'deckBottom', to: 't2' },
    ],
  };
  /* ST03-010 Bluestream Cadet, Pelagos (blue Human/Knight Hire, cost 4, 900 Strength, 1 TP): [Auto] When this card enters your Battleground (recruited, Priority recruited, or back from the Camp): choose 1 - draw 1 card then discard 1 card, or switch this card to active mode. The second option only does something if the card is Rested (a Hire enters Active in the sim today). 2 copies (a named Hire, like Salem and Simeon). */
  const PELAGOS = {
    name: 'Bluestream Cadet, Pelagos',
    no: 'ST03-010',
    type: 'hire',
    cost: 4,
    str: 900,
    tp: 5,
    col: 'blue',
    tribe: 'Human/Knight',
    n: 2,
    ab: [
      {
        id: 'pelagos',
        kind: 'triggered',
        on: 'enter',
        who: 'self',
        modes: [
          {
            text: 'Draw 1 card, then discard 1 card.',
            effect: [
              { op: 'draw', n: 1 },
              { op: 'discard', n: 1 },
            ],
          },
          { text: 'Switch this card to active mode.', effect: [{ op: 'ready', to: 'self' }] },
        ],
        text: '[Auto] When this card enters your Battleground: Choose 1 - Draw 1 card, then discard 1 card. - Switch this card to active mode.',
      },
    ],
  };
  /* ST03-012 Renshar, Falwyn's Vanguard (blue Human/Knight Hire, cost 6, 1100 Strength, 2 TP): [Optional] at the end of this card's attack (a Hire or a Destination attack, blocked or not), choose 1 Hire in your Camp with cost 5 or less: exchange the positions of this card and the chosen card (the chosen Hire takes Renshar's place and Renshar goes to the Camp; each keeps its own Rested or Active state). At the start of your next Ready Phase he returns to your Battleground (Active, no summoning sickness, no On Recruit). 2 copies (a named Hire, like Simeon). */
  const RENSHAR = {
    name: "Renshar, Falwyn's Vanguard",
    no: 'ST03-012',
    type: 'hire',
    cost: 6,
    str: 1100,
    tp: 10,
    col: 'blue',
    tribe: 'Human/Knight',
    n: 2,
    ab: [
      {
        id: 'renshar',
        kind: 'triggered',
        on: 'attackEnd',
        who: 'self',
        optional: true,
        targets: { t1: { owner: 'you', zone: 'camp', type: 'hire', cost: { max: 5 } } },
        effect: [{ op: 'exchange', to: 't1' }],
        text: "[Optional] At the end of this card's attack, choose 1 hire in your Camp with a cost of 5 or less: Exchange the positions of this card and the chosen card. At the start of your next Ready Phase, return this card to your Battleground.",
      },
    ],
  };
  /* ST03-014 Tricky Current (blue Action, cost 3, 4 copies): [Main] choose 1 of your Hires: move it from your Camp to your Battleground, or from your Battleground to your Camp. It has no return clause, so a Hire sent to the Camp this way stays there until moved back. It is blue's way of filling your own Camp (for Renshar) and of bringing a Camp Hire in without paying its cost. 4 copies (unpaired), replacing 4 placeholder cost-3 Hires. */
  const CURRENT = {
    name: 'Tricky Current',
    no: 'ST03-014',
    type: 'action',
    cost: 3,
    n: 4,
    col: 'blue',
    timing: 'main',
    text: '[Main] Choose 1 of your hires: Move the chosen hire from your Camp to your Battleground or your Battleground to your Camp.',
    tg: { t1: { owner: 'you', zone: ['bg', 'camp'], type: 'hire' } },
    eff: [{ op: 'moveCamp', to: 't1' }],
  };
  /* BLUE DECK (Falwyn, ST03-001: blue is the third starter deck). Everything but the Captain is a PLACEHOLDER for now: the real blue cards get their numbers later. The copies below add up to 50. */
  const BLUE_FILL = { 1: 0, 2: 4, 3: 4, 4: 4, 5: 6, 6: 4, 7: 3, 8: 3 }; // placeholder Hires: cost: copies
  const DECK_B = HIRES8.map(h => Object.assign({}, h, { n: BLUE_FILL[h.cost] || 0 })).concat([
    TURTLE,
    CADET,
    SNAKE,
    SUBMERGE,
    DUAL,
    PELAGOS,
    RENSHAR,
    CURRENT,
    {
      name: 'Falwyn',
      no: 'ST03-001',
      cap: true,
      fx: 'send',
      n: 1,
      cost: 6,
      str: 1200,
      tp: 5,
      front: 0,
      back: 100,
      descend: 5,
      frontName: 'Marine Knight, Falwyn',
      backName: 'Marine Knight, Falwyn',
      tribe: 'Human/Knight',
      ftext:
        "[Main] [Once Per Turn] (1) Choose 1 hire with a cost of 3 or less: Send the chosen hire to its owner's Camp. During your next Ready step, return that hire to its owner's Battleground.\n[Descend] (5): Flip this card over and play it to your Battleground. Then, you cannot activate [Descend] for the duration of the game.",
      btext:
        "[Main] [Once Per Turn] (1) Choose 1 hire with a cost of 3 or less: Send the chosen hire to its owner's Camp. During your next Ready step, return that hire to its owner's Battleground. If it is your hire, it gets +100 strength until the end of that turn.",
    },
  ]);
  // CARD REGISTRY: every card, looked up by its CARD NUMBER (CARD['ST01-004'] is Lava Bat).
  // The number is the one permanent identity of a card. Names can change; numbers never do.
  // Always refer to a card by number in rules, targeting, art, saved decks and tests.
  // Loading fails loudly if a card has no number, or two different cards share one.
  // Numbers starting 'PH-' are placeholders for cards that do not exist yet; 'TEMP-' means a number is missing.
  const CARD = {};
  [DESTROY].concat(DECK_M, DECK_C, DECK_B).forEach(e => {
    if (!e.no) throw Error('Card without a card number: ' + e.name);
    const o = CARD[e.no];
    if (o && o.name !== e.name)
      throw Error('Card number ' + e.no + ' is used by both ' + o.name + ' and ' + e.name);
    if (!o) CARD[e.no] = e;
  });
  // The card number for a card name (only used to upgrade old saved games that predate card numbers).
  // Numbers that were renumbered (Crush the Weak got ST01-015, pushing Lava Slide, Castle and Sword up one): old saves are fixed by name.
  const RENUM = new Set([
    'PH-CIRADYN',
    'PH-FOX',
    'TEMP-CRUSH',
    'ST01-015',
    'ST01-016',
    'ST01-017',
    'ST01-018',
  ]);
  const noOfName = nm => (Object.values(CARD).find(e => e.name === nm) || {}).no;
  // DEF = the default rule settings. Every New game starts from these; CFGNOTE (just below) explains each one.
  // The 'PROVISIONAL' ones are rules the designer has not finalised yet.
  const DEF = {
    threshold: 40,
    tpScale: 1,
    destMax: 2000,
    blockRecip: true,
    summoningSickness: true,
    oneAttack: false,
    attackRests: true,
    autoPay: true,
    handSize: 5,
    draw: 1,
    aetherGain: 1,
    startCrystals: 0,
    p2Energy: 0,
    atkSafe: false,
    flatTp: false,
    bgCap: 0,
    instRecover: false,
    breachDraw: true,
    p1Rested: 0,
    p2Treasure: 0,
    fxPause: false,
    fxAutoOrder: false,
    fxAutoTarget: false,
    tpDiv: 4,
    tpRound: 'ceil',
    aetherDeck: 0,
    autoDraw: true,
    mulligan: false,
    firstDraw: false,
    decks: { mordanis: DECK_M, ciradyn: DECK_C, falwyn: DECK_B },
    // Each deck's Destination card. Data only for now: its Strength still comes from destMax above. Blue is still a placeholder (PH-).
    destinations: {
      mordanis: { no: 'ST01-019', name: 'Volcanic Cavern', col: 'red' },
      ciradyn: { no: 'ST02-019', name: 'Solar Expanse', col: 'yellow' },
      falwyn: { no: 'PH-DEST-BLUE', name: 'Blue Destination', col: 'blue' },
    },
    deckSel: ['mordanis', 'mordanis'],
  };
  // Plain-English help text for each setting in DEF. The New game box and the Debug menu show these.
  const CFGNOTE = {
    p2Energy:
      'Player 2 starts with this many one-time energy markers (the New game box gives 1; 0 = off). A marker counts as 1 extra Active Crystal for any Crystal payment, is only used when the Active Crystals are not enough, and is gone once spent',
    tpScale:
      'Unit for Treasure: every Hire/Captain TP (printed or cost-based, or 1 with Flatten TP) is multiplied by this, and Winning Treasure is entered in the same units (default 1: card TP is printed as 5 or 10, a 10 TP Hire scores 10 and the default goal 40 = 8 circles of 5). Applies on New game. Effect amounts that add or spend Treasure are in these units',
    instRecover:
      'On = when an attack takes a Destination to 0 it breaches, scores, and the Destination is restored to full immediately (no Destination ever sits at 0, so there is no free follow-up hit). Off (default) = it stays at 0 and the next unblocked attack scores and restores it',
    breachDraw:
      'On = the player whose Destination is breached (taken to 0) draws 1 card, every time it happens (an attack or effect damage that takes it to 0). Off = no draw. On by default',
    flatTp:
      'On = every Hire and Captain scores exactly 1 TP, whatever its printed or cost-based TP (applies on New game). Off (default) = normal TP',
    atkSafe:
      'On = a Hire that attacks a Hire takes no damage; only the defender is damaged. Off (default) = both Hires deal damage to each other at once',
    fxPause:
      'Effects: always give players priority in Effect Windows, even when they have no legal response (step-through / debugging)',
    fxAutoOrder:
      'Effects: do not ask a player to order their simultaneous triggers (uses emission order)',
    fxAutoTarget:
      'Effects: auto-pick the first legal target for triggered abilities instead of asking',
    p2Treasure:
      'Treasure Player 2 starts with (a balance lever for the first-player advantage; applies to New game)',
    firstDraw: 'Let the first player draw on their first turn (off = they skip that draw)',
    mulligan:
      'Opening mulligan: before turn 1 each player (first player first) may shuffle their hand back and draw a fresh hand, once per game',
    autoDraw: 'Run the draw step automatically at the start of each turn (off = press the button)',
    threshold: 'Winning Treasure (reached by any scoring Destination attack, including a breach)',
    destMax:
      'Destination maximum Strength (applies to New game; edit a live one with the Destination buttons)',
    blockRecip:
      'PROVISIONAL a Blocker also deals its Strength to the attacker (simultaneous). Blocking always stops the attack',
    summoningSickness:
      'Summoning sickness: a Hire cannot attack the turn it is recruited (turn off to let new Hires attack)',
    p1Rested:
      'PROVISIONAL how many of Player 1 starting Crystals begin Rested (they refresh on Player 1 next turn)',
    tpDiv: 'TP divisor when a deck entry has no explicit tp (applies on New game)',
    tpRound: 'TP rounding, ceil or floor (applies on New game)',
    oneAttack:
      'Limit each Hire to one attack per turn (OFF: a Hire is not limited; an attacker Rests, so it only attacks again if something switches it back to active mode)',
    attackRests: 'PROVISIONAL normal attackers Rest',
    autoPay: 'Rest Keep Crystals automatically when paying a cost (off = manual, logged)',
    handSize: 'PROVISIONAL opening hand',
    draw: 'PROVISIONAL cards drawn per turn',
    aetherGain: 'PROVISIONAL Aether gained per turn',
    startCrystals: 'Crystals from outside the game that start in the Keep',
    aetherDeck:
      'Aether deck size. 0 (default) = no Aether deck: nobody gains Aether each turn. Only a card effect can still add Aether',
  };
  /* ===== 2. STATE ===== */
  const ZONES = ['hand', 'deck', 'discard', 'bg', 'camp', 'keep', 'capz', 'exile'];
  // Fisher-Yates shuffle, in place.
  // rnd defaults to Math.random. A mulligan passes a seeded generator so both players of an online game shuffle identically.
  function shuffle(a, rnd = Math.random) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // Makes one card object with a fresh id ('c1', 'c2' ...). o = owner seat (0 or 1).
  function mk(s, o, name, cost, str, type, tp, blk) {
    return {
      id: 'c' + s.nid++,
      o,
      name,
      type: type || 'hire',
      cost,
      str,
      tp: tp || 0,
      blk: !!blk,
      rested: false,
      dmg: 0,
      bonus: 0,
      att: false,
      rec: -1,
    };
  }
  // Makes a Captain from a deck entry marked cap:true. A Captain has a front and a back side;
  // the back is what you get after it Descends.
  function mkCap(s, o, e) {
    const nm = e.name || 'Mordanis',
      c = mk(
        s,
        o,
        nm,
        e.cost === undefined ? 6 : e.cost,
        e.str || 1200,
        'cap',
        s.cfg.tpScale * (s.cfg.flatTp ? 5 : e.tp === undefined ? 10 : e.tp)
      );
    Object.assign(c, {
      cap: true,
      no: e.no,
      cn: nm,
      rush: e.rush !== false,
      fx: e.fx || 'boost',
      b1: e.front === undefined ? 200 : e.front,
      b2: e.back || 300,
      bd: e.backDr === undefined ? 100 : e.backDr,
      dc: e.descend || 5,
      flipped: false,
      used: false,
      fn: e.frontName,
      bn: e.backName,
      tribe: e.tribe,
      ftx: e.ftext,
      btx: e.btext,
    });
    return c;
  }
  // The deck list seat o is playing (chosen in the New game box).
  const deckOf = (s, o) =>
    s.cfg.decks[s.cfg.deckSel[o]] || s.cfg.decks.mordanis || Object.values(s.cfg.decks)[0];
  // Builds and shuffles a seat's starting library: every card in their deck list except the Captain.
  // One real card (a fresh copy with its rules text attached) built from a deck entry. Used for a starting library and by the Sage AI to imagine cards it has not seen.
  function mkEntry(s, o, e) {
    return fxAttach(
      s,
      mk(
        s,
        o,
        e.name,
        e.cost,
        e.str || 0,
        e.type || 'hire',
        s.cfg.tpScale *
          (s.cfg.flatTp && (e.type || 'hire') === 'hire'
            ? 5
            : e.tp === undefined
              ? 5 *
                (s.cfg.tpRound === 'floor'
                  ? Math.floor(e.cost / s.cfg.tpDiv)
                  : Math.ceil(e.cost / s.cfg.tpDiv))
              : e.tp),
        e.blk
      ),
      e
    );
  }
  function starter(s, o) {
    const d = [];
    deckOf(s, o).forEach(e => {
      if (e.cap) return;
      for (let i = 0; i < e.n; i++) d.push(mkEntry(s, o, e));
    });
    return shuffle(d);
  }
  // An empty player: no Treasure, empty zones, a full Destination, starting Crystals in the Keep.
  function blankPlayer(name, cfg) {
    return {
      name,
      treasure: 0,
      energy: 0,
      hand: [],
      deck: [],
      discard: [],
      bg: [],
      camp: [],
      keep: [],
      charged: false,
      dest: { cur: cfg.destMax, max: cfg.destMax },
      ae: { pool: 0, deck: cfg.aetherDeck },
      capz: [],
      exile: [],
      locked: false,
    };
  }
  // An empty game built from the rule settings. cfg overrides DEF; a bad number falls back to the default.
  function blank(cfg) {
    const c = Object.assign({}, DEF, cfg || {});
    c.decks = clone(c.decks);
    c.deckSel = [0, 1].map(i =>
      c.deckSel && c.decks[c.deckSel[i]] ? c.deckSel[i] : Object.keys(c.decks)[0]
    );
    c.threshold = Math.max(1, Math.floor(+c.threshold || DEF.threshold));
    c.tpScale = Math.max(1, Math.floor(+c.tpScale || DEF.tpScale));
    c.destMax = Math.max(1, Math.floor(+c.destMax || DEF.destMax));
    c.p2Treasure = Math.max(0, Math.min(c.threshold - 1, Math.floor(+c.p2Treasure || 0)));
    const s = {
      gid: Math.random().toString(36).slice(2),
      cfg: c,
      nid: 1,
      turn: 1,
      cur: 0,
      phase: 'draw',
      pending: null,
      winner: null,
      log: [],
      fx: newFx(),
      players: [blankPlayer('Player 1', c), blankPlayer('Player 2', c)],
    };
    s.players.forEach((p, i) => {
      Object.assign(p.dest, { id: 'dest' + i, o: i, type: 'dest', name: 'Destination' });
      for (let k = 0; k < c.startCrystals; k++) p.keep.push(mk(s, i, 'Crystal', 0, 0, 'crystal'));
    });
    return s;
  }
  // A new game ready to play: decks built and shuffled, Captains placed, opening hands dealt,
  // then Player 1's first turn begins.
  function newGame(cfg) {
    const s = blank(cfg);
    s.players.forEach((p, i) => {
      p.deck = starter(s, i);
      deckOf(s, i)
        .filter(e => e.cap)
        .forEach(e => p.capz.push(fxAttach(s, mkCap(s, i, e), e)));
      p.dk = s.cfg.deckSel[i];
      const dd = s.cfg.destinations && s.cfg.destinations[p.dk];
      if (dd) Object.assign(p.dest, { dno: dd.no, dnm: dd.name });
      for (let k = 0; k < s.cfg.handSize; k++) p.hand.push(p.deck.pop());
    });
    s.players[0].keep.slice(0, s.cfg.p1Rested).forEach(c => (c.rested = true));
    s.players[1].treasure = s.cfg.p2Treasure;
    s.players[1].energy = Math.max(0, Math.floor(+s.cfg.p2Energy || 0));
    L(
      s,
      'Game start. ' +
        s.players[0].name +
        ' goes first. Decks: ' +
        s.cfg.deckSel.join(' vs ') +
        '. Win at ' +
        s.cfg.threshold +
        ' Treasure;' +
        (s.cfg.p2Treasure ? ' Player 2 starts with ' + s.cfg.p2Treasure + ' Treasure;' : '') +
        ' Destinations ' +
        s.cfg.destMax +
        '; summoning sickness ' +
        (s.cfg.summoningSickness ? 'on' : 'off') +
        '.'
    );
    if (s.players[1].energy)
      L(
        s,
        s.players[1].name +
          ' starts with ' +
          s.players[1].energy +
          ' one-time energy marker(s): counts as 1 extra Crystal, once'
      );
    if (s.cfg.mulligan) {
      // Opening mulligan: the game waits (phase 'mull') while the first player, then the second, keeps or mulligans.
      // s.cur is the player who is deciding; s.mull.first is who really goes first.
      s.phase = 'mull';
      s.mull = { first: s.cur, d: [null, null] };
      L(
        s,
        'Opening hands dealt. ' + s.players[s.cur].name + ' decides first: keep or mulligan (once).'
      );
      return s;
    }
    if (s.cfg.autoDraw) beginMain(s);
    return s;
  }
  // A small seeded random generator (mulberry32): the same seed always gives the same shuffle.
  const seeded = seed => {
    let t = seed >>> 0;
    return () => {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  };
  // The opening mulligan decision of the player whose choice it is (s.cur). take = true: shuffle the hand back and draw a
  // new one of the same size (no penalty). a.seed makes the shuffle repeatable so online games stay identical.
  function mulligan(s, a) {
    if (s.phase !== 'mull') E('There is no mulligan to take now');
    const pi = s.cur,
      p = s.players[pi];
    if (a.pi !== undefined && a.pi !== pi) E("It is the other player's choice");
    if (a.take) {
      if (typeof a.seed !== 'number') E('A mulligan needs a random seed');
      p.deck.push(...p.hand.splice(0));
      shuffle(p.deck, seeded(a.seed));
      for (let k = 0; k < s.cfg.handSize; k++) p.hand.push(p.deck.pop());
    }
    s.mull.d[pi] = a.take ? 'mulligan' : 'keep';
    L(s, (a.take ? 'Mulligan: new hand drawn for ' : 'Keep: opening hand kept by ') + p.name);
    if (pi === s.mull.first) {
      s.cur = 1 - pi;
      L(s, s.players[s.cur].name + ' decides: keep or mulligan (once).');
    } else {
      s.cur = s.mull.first;
      s.phase = 'draw';
      s.mull = null;
      if (s.cfg.autoDraw) beginMain(s);
    }
  }
  /* ===== 3. CORE RULES (vanilla: no card names, effects only via emit()) ===== */
  // Adds a line to the game log (the Log tab shows it).
  // Adds a line to the game log. seat (optional) is the player the line is really about, kept in s.lseat by line number
  // for the game record, because the line itself starts with the name of the player whose turn it is.
  const L = (s, m, seat) => {
    s.log.push('T' + s.turn + ' ' + s.players[s.cur].name + ': ' + m);
    if (seat !== undefined) (s.lseat = s.lseat || {})[s.log.length - 1] = seat;
  };
  // Rejects an illegal move: throws an Error whose message is shown to the player.
  const E = m => {
    throw new Error(m);
  };
  // Finds a card anywhere by id. Returns { pi (owner), z (zone), i (position), c (the card) }.
  function find(s, id) {
    for (let pi = 0; pi < 2; pi++)
      for (const z of ZONES) {
        const i = s.players[pi][z].findIndex(c => c.id === id);
        if (i >= 0) return { pi, z, i, c: s.players[pi][z][i] };
      }
    E('Card not found: ' + id);
  }
  // Takes a card out of whatever zone it is in and returns where it was.
  function remove(s, id) {
    const f = find(s, id);
    s.players[f.pi][f.z].splice(f.i, 1);
    return f;
  }
  // A Descended Captain that an effect sends away (Camp, hand, deck bottom ...) leaves the field like a destroyed one: it goes back to the Captain zone and can never Descend again this game.
  function capLeaves(x, c, why) {
    FL(x, c.name + ' ' + why + ' and goes back to the Captain zone');
    destroy(x.s, c.id);
  }
  // Destroys a card: it goes to the Wayside and loses its damage and bonuses.
  // A Captain instead returns to the Captain zone and can never Descend again this game.
  // Emits the 'destroyed' event so abilities can react.
  function destroy(s, id) {
    const f = remove(s, id),
      c = f.c;
    c.dmg = 0;
    c.rested = false;
    c.frz = false;
    c.bonus = 0;
    c.bb = 0;
    c.pc = 0;
    c.kwx = [];
    c.bo = 0;
    c.kwo = [];
    if (c.cap) {
      Object.assign(c, { flipped: false, type: 'cap', name: c.cn || 'Captain', dr: 0 });
      s.players[c.o].capz.push(c);
      s.players[c.o].locked = true;
      L(
        s,
        (c.cn || 'Captain') +
          ' left the field: returns to the Captain zone; it can never Descend again this game'
      );
    } else {
      s.players[c.o].discard.push(c);
      L(s, c.name + ' (' + id + ') destroyed', c.o);
    }
    emit(s, 'destroyed', { src: c.id, pi: c.o, ghost: { c, z: f.z, pi: f.pi } });
  }
  // Game option breachDraw: the owner of a Destination that was just breached draws 1 card.
  function breachDraw(s, pi) {
    if (!s.cfg.breachDraw) return;
    const p = s.players[pi],
      c = p.deck.pop();
    if (c) {
      p.hand.push(c);
      L(s, p.name + ' drew 1 card (their Destination was breached); deck ' + p.deck.length);
    } else L(s, p.name + ' deck empty (breach draw)');
  }
  /* Effect damage to a Destination: never scores and never goes below 0. Any damage to a breached (0) Destination restores it to full. */
  function destEffectDamage(s, pi, n, x) {
    const d = s.players[pi].dest,
      nm = s.players[pi].name + ' Destination',
      m = n || 0;
    if (d.cur === 0) {
      d.cur = d.max;
      d.brc = (d.brc || 0) + 1;
      FL(
        x,
        m +
          ' damage to the breached ' +
          nm +
          ': it recovers to ' +
          d.max +
          ' (effect damage never scores)'
      );
      return;
    }
    const b = d.cur;
    d.cur = Math.max(0, d.cur - m);
    if (d.cur === 0) {
      breachDraw(s, pi);
      if (s.cfg.instRecover) {
        d.cur = d.max;
        d.brc = (d.brc || 0) + 1;
        FL(
          x,
          m +
            ' damage takes the ' +
            nm +
            ' (' +
            b +
            ') to 0 and it recovers immediately to ' +
            d.max +
            '; no TP'
        );
      } else FL(x, m + ' damage takes the ' + nm + ' (' + b + ') to 0: breached, no TP');
    } else FL(x, m + ' damage to the ' + nm + ' (' + d.cur + '/' + d.max + '); no TP');
  }
  // Deals n damage to a Hire (reduced by its damage reduction and, for combat damage, its Armor).
  // Emits 'damage'. The Hire is destroyed once its damage reaches its Strength.
  function dealt(s, c, n, src, combat) {
    const e = Math.max(0, n - (c.dr || 0) - (combat ? c.armor || 0 : 0));
    // [Armor X]: X less COMBAT damage (effect damage ignores it)
    c.dmg += e;
    emit(s, 'damage', { src, tgt: c.id, n: e });
    if (c.dmg >= st(c)) destroy(s, c.id);
  }
  // How many Crystals a player can spend right now (Active ones in the Keep plus any energy marker).
  function availCry(p) {
    return p.keep.filter(k => !k.rested).length + (p.energy || 0);
  }
  // Rests n Active Crystals (energy markers are used up last).
  function spendCry(s, p, n) {
    const a = p.keep.filter(k => !k.rested),
      u = Math.min(n, a.length);
    a.slice(0, u).forEach(k => (k.rested = true));
    const r = n - u;
    if (r > 0) {
      p.energy = (p.energy || 0) - r;
      L(s, p.name + ' spent the one-time energy marker');
    }
  }
  // Pays a card's Crystal cost, or just logs a reminder when automatic payment is off.
  function pay(s, p, c) {
    if (s.cfg.autoPay) {
      const av = availCry(p);
      if (c.cost > av) E('Not enough Active Crystals (' + av + ' of ' + c.cost + ')');
      spendCry(s, p, c.cost);
      L(s, 'rested ' + c.cost + ' Crystal(s) in the Keep');
    } else L(s, 'MANUAL PAYMENT: pay cost ' + c.cost + ' yourself');
  }
  // The draw step, then the Main phase starts.
  function beginMain(s) {
    const p = s.players[s.cur];
    // The first player does not draw on their first turn (the resource gain below still happens).
    const skip = s.turn === 1 && !s.cfg.firstDraw;
    for (let i = 0; i < (skip ? 0 : s.cfg.draw); i++) {
      const c = p.deck.pop();
      if (c) {
        p.hand.push(c);
        L(s, p.name + ' drew 1 (turn draw); deck ' + p.deck.length);
      } else L(s, p.name + ' deck empty (turn draw)');
    }
    if (skip) L(s, p.name + ' skips the draw on the first turn');
    if (p.ae.deck > 0) {
      const g = Math.min(s.cfg.aetherGain, p.ae.deck);
      p.ae.deck -= g;
      p.ae.pool += g;
    }
    s.phase = 'main';
    L(s, 'draw step; Main begins');
  }
  /* Falwyn's Camp trip. The Hire leaves the Battleground (its damage and until-end-of-turn bonuses are gone, it keeps being Rested or Active) and sits in its owner's Camp, tagged with who sent it (c.ret = seat). It is not in the Battleground, so Battleground-only effects cannot touch it, but it still counts as a card on its owner's field. */
  /* Leaving the Battleground for the Camp (or the deck) wipes damage and every temporary status: strength bonuses, the Blocker bonus, damage reduction, "does not deal combat damage", "does not ready" and until-end-of-turn keywords. The Rested or Active state is kept. */
  function clearTemp(c) {
    Object.assign(c, {
      dmg: 0,
      bonus: 0,
      bb: 0,
      pc: 0,
      dr: 0,
      bo: 0,
      att: false,
      nd: false,
      frz: false,
      kwx: [],
      kwo: [],
    });
  }
  function sendToCamp(s, c, by) {
    remove(s, c.id);
    clearTemp(c);
    c.ret = by;
    s.players[c.o].camp.push(c);
  }
  /* In the Ready step of the player who sent them, Hires that went to a Camp come back to their owner's Battleground: Active, no summoning sickness, and no On Recruit (it is a move, not a recruit). If Falwyn is on his Descended side, his controller's own Hires come back with +100 strength until the end of the turn. */
  function returnFromCamp(s) {
    for (const q of s.players)
      for (const c of q.camp.filter(x => x.ret === s.cur && x.type === 'hire')) {
        const owner = s.players[c.o];
        remove(s, c.id);
        Object.assign(c, { rested: false, rec: -1, ret: undefined, frz: false });
        owner.bg.push(c);
        L(s, c.name + " returns from the Camp to its owner's Battleground");
        emit(s, 'fromCamp', { src: c.id, pi: c.o });
        emit(s, 'enter', { src: c.id, pi: c.o });
        const fw = s.players[s.cur].bg.find(x => x.cap && x.fx === 'send' && x.flipped);
        if (fw && c.o === s.cur && fw.b2 > 0) {
          c.bonus = (c.bonus || 0) + fw.b2;
          L(s, c.name + ' +' + fw.b2 + ' Strength until end of turn');
          emit(s, 'strength', { src: fw.id, tgt: c.id, pi: s.cur, n: fw.b2 });
        }
      }
  }
  // Start of the current player's turn: they win if they already have the winning Treasure,
  // otherwise their Crystals and Hires Ready, and the draw step is queued.
  function startTurn(s) {
    const p = s.players[s.cur];
    if (p.treasure >= s.cfg.threshold && s.winner === null) {
      s.winner = s.cur;
      L(
        s,
        '*** ' + p.name + ' WINS: ' + p.treasure + ' Treasure at the beginning of their turn ***'
      );
      return;
    }
    p.keep.forEach(c => (c.rested = false));
    p.bg.forEach(c => {
      if (c.frz) {
        /* Thunder Roc: this Hire does not switch to active mode in this Ready step (once) */
        c.frz = false;
        if (c.rested) L(s, c.name + ' stays Rested (it does not ready this turn)');
        return;
      }
      if (c.rested) emit(s, 'ready', { src: c.id });
      c.rested = false;
    });
    // Camp cards (Sustainables, Equipment) ready too: everything readies at the start of its controller's turn
    p.camp.forEach(c => {
      if (c.rested) emit(s, 'ready', { src: c.id });
      c.rested = false;
    });
    returnFromCamp(s);
    s.phase = 'draw';
    L(s, 'Ready step done');
    emit(s, 'turnStart', { pi: s.cur });
    s.fx.next = { k: 'begin', win: true };
    settle(s);
  }
  // Throws if this Hire is not allowed to attack (Rested, restricted, already attacked, summoning sick).
  function canAtk(s, c) {
    if (c.rested) E('Rested Hire cannot attack');
    if ((c.rs || []).includes('attack')) E('A restriction prevents this Hire from attacking');
    if (c.na === s.turn) E('This Hire cannot attack during this turn');
    if (s.cfg.oneAttack && c.att) E('Already attacked this turn');
    if (s.cfg.summoningSickness && c.rec >= s.turn)
      E('Summoning sickness: recruited this turn, cannot attack yet');
  }
  // The Active Blockers a player could use against an attack.
  const blockers = q =>
    q.bg.filter(c => hasKw(c, 'blocker') && !c.rested && !(c.rs || []).includes('block'));
  // Gives the attacking card's Treasure Points to the player and emits 'score'.
  function score(s, p, c) {
    p.treasure += c.tp;
    emit(s, 'score', { src: c.id, pi: s.cur, n: c.tp });
    if (p.treasure >= s.cfg.threshold)
      L(
        s,
        p.name +
          ' has ' +
          p.treasure +
          ' Treasure (goal ' +
          s.cfg.threshold +
          '): wins at the beginning of their next turn'
      );
  }
  /* Unblocked Destination attack, exactly per v0.3 pseudocode. */
  // Resolves an unblocked attack on a Destination: damage, breach at 0, scoring, restoring the Destination.
  // (c is the attacker, p the attacking player, o the defender.)
  function resolve(s, p, o, c) {
    const d = o.dest,
      sh = d.bb || 0;
    d.bb = 0;
    if (sh > 0 && pw(c) <= sh) {
      L(
        s,
        c.name +
          ' attacks ' +
          o.name +
          ' Destination, which has +' +
          sh +
          ' Strength this battle: the attack (' +
          pw(c) +
          ') is stopped, nothing happens'
      );
      return;
    }
    if (sh > 0) {
      const A = pw(c) - sh;
      L(
        s,
        o.name +
          ' Destination has +' +
          sh +
          ' Strength this battle: ' +
          c.name +
          ' deals only ' +
          A +
          ' instead of ' +
          pw(c)
      );
      c = { name: c.name, id: c.id, tp: c.tp, str: A };
    }
    if (d.cur === 0) {
      score(s, p, c);
      d.cur = d.max;
      L(
        s,
        c.name + ' follow-up scored +' + c.tp + ' TP; Destination restored immediately to ' + d.max
      );
    } else {
      const b = d.cur;
      d.cur = Math.max(0, d.cur - pw(c));
      if (d.cur === 0) {
        emit(s, 'breach', { src: c.id, pi: s.cur, tgt: o.dest.id });
        score(s, p, c);
        breachDraw(s, 1 - s.cur);
        if (s.cfg.instRecover) {
          d.cur = d.max;
          d.brc = (d.brc || 0) + 1;
          L(
            s,
            c.name +
              ' BREACHED ' +
              o.name +
              ' Destination (' +
              b +
              '→0) and scored +' +
              c.tp +
              ' TP; Destination restored immediately to ' +
              d.max
          );
        } else
          L(
            s,
            c.name +
              ' BREACHED ' +
              o.name +
              ' Destination (' +
              b +
              '→0) and scored +' +
              c.tp +
              ' TP; it remains at 0'
          );
      } else
        L(
          s,
          c.name +
            ' dealt ' +
            (b - d.cur) +
            ' to ' +
            o.name +
            ' Destination (' +
            d.cur +
            '/' +
            d.max +
            '); no TP'
        );
    }
  }
  /* ======================================================================
   4. EFFECTS ENGINE  -  data-driven, opt-in
   The engine is inert (s.fx.on === false) until a card carries abilities, so vanilla
   games behave exactly as before.  Card data DESCRIBES effects; this section owns
   timing, legality and resolution.  Sub-sections:
     4a registry   EVENTS, KEYWORDS, COSTS (pre-colon), OPS (post-colon instructions)
     4b cards      abilities(c), sources(s), zone rules
     4c targets    specs, legal targets, conditions
     4d events     emit() records triggers; processTriggers() places them (turn player first)
     4e abilities  activate(): validate -> pay pre-colon costs NOW -> push post-colon entry
     4f stack      resolveStack(): continuous LIFO, nothing added until it empties
     4g windows    one generic response window (priority, passes, deferred game action)
     4h passives   recalc() continuous modifiers, sba() state-based checks
     4i settle()   the single driver that advances triggers / windows / deferred actions
   ====================================================================== */
  /* ---- 4a registry ---- */
  const EVENTS = [
    'recruit',
    'attack',
    'battle',
    'destroyed',
    'rest',
    'ready',
    'turnStart',
    'turnEnd',
    'damage',
    'score',
    'breach',
    'strength',
    'block',
    'fromCamp',
    'enter',
    'attackEnd',
  ];
  const KEYWORDS = {
    blocker: {
      text: 'May intercept an eligible Destination attack. Blocking is not universal.',
      status: 'implemented',
    },
    armor: {
      text: '[Armor X]: during combat this hire takes X less combat damage (effect damage is not reduced).',
      param: 'X',
      status: 'implemented',
    },
    power: {
      text: 'Strength-related mechanic, at most three levels.',
      max: 3,
      status: 'declared, rules TBD',
    },
    arsenal: { text: 'Equipment mechanic.', status: 'declared, rules TBD' },
    reload: { text: 'Equipment mechanic.', status: 'declared, rules TBD' },
  };
  // True if the card has keyword k from any source (printed, temporary or passive).
  const hasKw = (c, k) =>
    !!c &&
    ((c.kw || []).includes(k) ||
      (c.kwx || []).includes(k) ||
      (c.kwo || []).includes(k) ||
      (c.kwp || []).includes(k) ||
      (k === 'blocker' && !!c.blk));
  // A fresh effects-engine state (stack, triggers, window and prompts). The engine stays off
  // (fx.on false) until a card with abilities is in the game.
  const newFx = () => ({
    on: false,
    seq: 1,
    stack: [],
    trig: [],
    win: null,
    ask: null,
    placing: null,
    next: null,
    resolving: false,
    busy: false,
    pend: null,
  });
  // Log line for the effect that is resolving (indented).
  const FL = (x, m) => L(x.s, '   ' + m);
  // Which player an instruction affects: the controller, or the opponent when who is 'opp'.
  const who = (x, i) => (i.who === 'opp' ? 1 - x.ctrl : x.ctrl);
  /* Attach data-driven card text (keywords, abilities, action/equipment effects) to a card object. */
  function fxAttach(s, c, e) {
    if (!e) return c;
    if (e.kw) {
      c.kw = e.kw.slice();
      if (e.kw.includes('blocker')) c.blk = true;
    }
    if (e.col) c.col = e.col;
    if (e.tribe) c.tribe = e.tribe;
    if (e.no) c.no = e.no;
    if (e.armor) c.armor = e.armor;
    if (e.eq !== undefined) c.eq = e.eq;
    if (e.eqTg) c.eqTg = clone(e.eqTg);
    if (e.cAny) c.cAny = true;
    if (e.text) c.text = e.text;
    if (e.ab && e.ab.length) {
      c.ab = clone(e.ab);
      s.fx.on = true;
    }
    if (e.eff) {
      c.eff = clone(e.eff);
      c.tg = clone(e.tg || {});
      c.timing = e.timing || 'main';
      if (e.cond) c.cond = clone(e.cond);
      s.fx.on = true;
    }
    if (c.type === 'sustainable' || c.type === 'equipment') s.fx.on = true;
    return c;
  }
  /* ---- 4b cards ---- */
  const FXZ = {
    hire: ['bg'],
    cap: ['capz'],
    action: ['hand'],
    sustainable: ['camp'],
    equipment: ['camp'],
    dest: ['dest'],
  };
  // Every ability a card currently has, as a uniform list. Actions and Equipment are turned into
  // abilities here, so the rest of the engine treats all cards the same.
  function abilities(c) {
    if (!c.ab && !c.eff && c.type !== 'sustainable' && c.type !== 'equipment') return [];
    const a = (c.ab || []).slice();
    if (c.type === 'action' && c.eff)
      a.push({
        id: 'play',
        kind: 'activated',
        timing: c.timing || 'main',
        zone: ['hand'],
        cost: [{ op: 'payCost' }, { op: 'discardSelf' }],
        targets: c.tg || {},
        effect: c.eff,
        text: c.text,
        cond: c.cond,
        cAny: c.cAny,
      });
    if (c.type === 'sustainable')
      a.push({
        id: 'play',
        kind: 'activated',
        timing: 'main',
        zone: ['hand'],
        cost: [{ op: 'payCost' }, { op: 'moveSelf', to: 'camp' }],
        effect: [],
      });
    if (c.type === 'equipment') {
      a.push({
        id: 'play',
        kind: 'activated',
        timing: 'main',
        zone: ['hand'],
        cost: [{ op: 'payCost' }, { op: 'moveSelf', to: 'camp' }],
        effect: [],
        text: 'Play to your Camp',
      });
      a.push({
        id: 'equip',
        kind: 'activated',
        timing: c.eqTiming || 'main',
        zone: ['camp'],
        cond: [{ c: 'unattached' }],
        targets: { t1: Object.assign({ zone: 'bg', owner: 'you', type: 'hire' }, c.eqTg || {}) },
        cost: [{ op: 'payEquip' }],
        effect: [{ op: 'attach', to: 't1' }],
        text: 'Equip (cost ' + (c.eq || 0) + ')',
      });
    }
    return a;
  }
  // Can this ability be used from zone z? (Hires from the Battleground, Equipment from the Camp ...)
  const zoneOK = (c, z, ab) =>
    (ab.zone || FXZ[c.type] || ['bg']).includes(z) &&
    (ab.id === 'equip' || !(c.type === 'equipment' && z === 'camp' && !c.on));
  // Every card whose abilities are in play right now (Battleground, Camp, Captain zone),
  // plus 'ghost' cards that just left the field and may still have a last trigger.
  function sources(s, ghost) {
    const r = [];
    for (let pi = 0; pi < 2; pi++) {
      const p = s.players[pi];
      for (const z of ['bg', 'camp', 'capz'])
        for (const c of p[z]) if (!ghost || c.id !== ghost.c.id) r.push({ c, z, pi });
      r.push({ c: p.dest, z: 'dest', pi });
    }
    if (ghost) r.push(ghost);
    return r;
  }
  // find() that also understands Destinations ('dest0', 'dest1').
  function fxFind(s, id) {
    if (typeof id === 'string' && id.startsWith('dest')) {
      const pi = +id.slice(4);
      return { pi, z: 'dest', c: s.players[pi].dest };
    }
    return find(s, id);
  }
  // fxFind() that returns null instead of throwing when the card is gone.
  const tryFind = (s, id) => {
    try {
      return fxFind(s, id);
    } catch (e) {
      return null;
    }
  };
  /* ---- 4c targets & conditions ---- */
  // Does card c fit target rule sp? (owner, zone, type, Strength limits, rested ...)
  function specOK(sp, ctrl, srcId, c, pi, s, ch) {
    const w = sp.owner || 'any';
    if ((w === 'you' && pi !== ctrl) || (w === 'opp' && pi === ctrl)) return false;
    if (sp.type && sp.type !== 'any' && c.type !== sp.type) return false;
    // a Descended Captain is a Hire for targeting (if destroyed it goes back to the Captain zone)
    if (sp.not === 'self' && c.id === srcId) return false;
    for (const k of [].concat(sp.is || [])) {
      if (
        (k === 'rested' && !c.rested) ||
        (k === 'active' && c.rested) ||
        (k === 'damaged' && !(c.dmg > 0)) ||
        (k === 'captain' && !c.cap) ||
        (k === 'notCaptain' && c.cap)
      )
        return false;
    }
    if (
      sp.cost &&
      ((sp.cost.min !== undefined && c.cost < sp.cost.min) ||
        (sp.cost.max !== undefined && c.cost > sp.cost.max))
    )
      return false;
    if (
      sp.str &&
      ((sp.str.min !== undefined && st(c) < sp.str.min) ||
        (sp.str.max !== undefined && st(c) > sp.str.max))
    )
      return false;
    /* relative Strength: str:{maxOf:'t1'} = Strength no greater than the card chosen for slot t1 (minOf: no less) */
    if (sp.str && (sp.str.maxOf || sp.str.minOf)) {
      const ref = sp.str.maxOf || sp.str.minOf,
        f = ch && ch[ref] !== undefined && s ? tryFind(s, ch[ref]) : null;
      if (!f) return false;
      if (sp.str.maxOf && st(c) > st(f.c)) return false;
      if (sp.str.minOf && st(c) < st(f.c)) return false;
    }
    if (sp.distinct && ch && ch[sp.distinct] === c.id)
      return false; /* distinct:'t1' = not the card already chosen for slot t1 */
    // target rules name cards by CARD NUMBER (never by name): notNo = not these cards, no = only these
    if (sp.notAtkTgt && s && s.fx.win && s.fx.win.after && s.fx.win.after.target === c.id)
      return false; /* notAtkTgt: not the card the declared attack is already aimed at */
    if (sp.notNo && [].concat(sp.notNo).includes(c.no)) return false;
    if (sp.no && ![].concat(sp.no).includes(c.no)) return false;
    if (sp.col && c.col !== sp.col) return false;
    if (sp.kw && !hasKw(c, sp.kw)) return false;
    return true;
  }
  // All cards that fit target rule sp.
  function cardsBy(s, ctrl, srcId, sp, ch) {
    const out = [];
    for (let pi = 0; pi < 2; pi++)
      for (const z of [].concat(sp.zone || 'bg')) {
        const l = z === 'dest' ? [s.players[pi].dest] : s.players[pi][z] || [];
        for (const c of l) if (specOK(sp, ctrl, srcId, c, pi, s, ch)) out.push({ c, z, pi });
      }
    return out;
  }
  // The ids of the legal targets for a target rule.
  const legalIds = (s, ctrl, srcId, sp, ch) => cardsBy(s, ctrl, srcId, sp, ch).map(f => f.c.id);
  // A target slot can depend on an earlier one ('their Strength is at most your first pick's').
  const depOf = sp => sp.str && (sp.str.maxOf || sp.str.minOf);
  /* is there any way to fill slot k (including slots it depends on)? */
  function anyLegal(s, pi, srcId, ab, k, tg) {
    const sp = ab.targets[k],
      d = depOf(sp);
    if (!d) return legalIds(s, pi, srcId, sp, tg).length > 0;
    return legalIds(s, pi, srcId, ab.targets[d], tg).some(
      id => legalIds(s, pi, srcId, sp, Object.assign({}, tg, { [d]: id })).length > 0
    );
  }
  // Checks an ability's conditions (your turn, opponent's turn, a count of cards ...).
  function cond(s, ctrl, c, cn, ev) {
    for (const k of [].concat(cn || [])) {
      if (k.c === 'yourTurn' && s.cur !== ctrl) return false;
      if (k.c === 'oppTurn' && s.cur === ctrl) return false;
      if (k.c === 'count') {
        const n = cardsBy(s, ctrl, c.id, k.spec || {}).length;
        if ((k.min !== undefined && n < k.min) || (k.max !== undefined && n > k.max)) return false;
      }
      if (k.c === 'treasure') {
        const t = s.players[k.who === 'opp' ? 1 - ctrl : ctrl].treasure;
        if ((k.min !== undefined && t < k.min) || (k.max !== undefined && t > k.max)) return false;
      }
      if (k.c === 'ctrlStr' && !s.players[ctrl].bg.some(h => h.type === 'hire' && st(h) >= k.n))
        return false;
      if (k.c === 'unattached' && c.on) return false;
      /* "During a battle": an attack (on a Hire or on a Destination) has been declared and its combat has not happened yet, or a Blocker has just blocked. */
      if (k.c === 'inBattle') {
        const w = s.fx.win,
          af = w && w.after;
        if (!af || !['attackHire', 'attackDest', 'block'].includes(af.k)) return false;
      }
      if (k.c === 'byYou' && (!ev || ev.pi !== ctrl)) return false;
      if (k.c === 'evSrc') {
        const f = ev && ev.src !== undefined && tryFind(s, ev.src);
        if (
          !f ||
          (k.cap && !f.c.cap) ||
          (k.no && f.c.no !== k.no) ||
          (k.owner === 'you' && f.c.o !== ctrl)
        )
          return false;
      }
      if (k.c === 'self') {
        const f = tryFind(s, c.id);
        if (!f) return false;
        const ok =
          k.is === 'rested'
            ? f.c.rested
            : k.is === 'active'
              ? !f.c.rested
              : k.is === 'damaged'
                ? f.c.dmg > 0
                : true;
        if (!ok) return false;
      }
    }
    return true;
  }
  /* ---- 4d events & triggers ---- */
  // Does event ev trigger ability ab on card c? (right event, right owner, conditions met)
  function evMatch(s, c, ab, ev) {
    const w = ab.who || 'self',
      role = ab.role || 'any',
      ids = role === 'src' ? [ev.src] : role === 'tgt' ? [ev.tgt] : [ev.src, ev.tgt];
    if (w === 'self') return ids.includes(c.id);
    if (w === 'any') return true;
    const subj =
      role === 'tgt' ? ev.to : role === 'src' ? ev.so : ev.so !== undefined ? ev.so : ev.to;
    if (subj === undefined) return false;
    return w === 'ally' ? subj === c.o : subj !== c.o;
  }
  // Announces that something happened (recruit, attack, damage, destroyed ...).
  // Any ability waiting for that event is queued as a pending trigger.
  function emit(s, type, ev) {
    const fx = s.fx;
    if (!fx.on) return;
    ev = Object.assign({ type, turn: s.turn }, ev || {});
    const own = id => {
      const f = id && tryFind(s, id);
      return f ? f.c.o : ev.ghost && ev.ghost.c.id === id ? ev.ghost.c.o : undefined;
    };
    ev.so = own(ev.src);
    ev.to = own(ev.tgt);
    const gh = ev.ghost;
    delete ev.ghost;
    for (const { c, z, pi } of sources(s, gh))
      for (const ab of abilities(c)) {
        if (
          ab.kind !== 'triggered' ||
          ab.on !== type ||
          !zoneOK(c, z, ab) ||
          !evMatch(s, c, ab, ev)
        )
          continue;
        if (ab.cond && !cond(s, pi, c, ab.cond, ev)) continue;
        if (ab.once === 'turn' && c.ul && c.ul[ab.id] === s.turn) continue;
        if (
          ab.cost &&
          ab.cost.length &&
          !ab.cost.every(k => COSTS[k.op] && COSTS[k.op].can(costCtx(s, pi, c, undefined), k))
        )
          continue;
        if (ab.once === 'turn' && !ab.optional) {
          c.ul = c.ul || {};
          c.ul[ab.id] = s.turn;
        }
        fx.trig.push({ tid: fx.seq++, src: c.id, ab: ab.id, ctrl: pi, ev, ch: {} });
      }
  }
  // Rests a card and announces it.
  /* restC(s, c, by): 'by' is the player whose CARD (an effect, or a cost being paid) rests c; it is left out when the game itself rests it (attacking, blocking). The 'rest' event carries it as ev.pi, so a trigger with cond byYou only fires for rests caused by its controller's cards. */
  const restC = (s, c, by) => {
    if (!c.rested) {
      c.rested = true;
      emit(s, 'rest', by === undefined ? { src: c.id } : { src: c.id, pi: by });
    }
  };
  /* Place pending triggers on the stack: turn player first; a player with several chooses their order
   (resolution order); targets are chosen as each is placed.  Returns true when it needs an answer. */
  function processTriggers(s) {
    const fx = s.fx;
    for (let g = 0; g < 200; g++) {
      if (!fx.placing) {
        if (!fx.trig.length) return false;
        const pi = fx.trig.some(t => t.ctrl === s.cur) ? s.cur : 1 - s.cur,
          mine = fx.trig.filter(t => t.ctrl === pi);
        if (mine.length > 1 && !s.cfg.fxAutoOrder) {
          fx.ask = {
            k: 'order',
            pi,
            items: mine.map(t => ({
              tid: t.tid,
              name: (tryFind(s, t.src) || { c: { name: t.src } }).c.name,
              ab: t.ab,
            })),
          };
          return true;
        }
        fx.trig = fx.trig.filter(t => t.ctrl !== pi);
        fx.placing = { pi, q: mine.slice().reverse() };
      }
      const pl = fx.placing;
      if (!pl.q.length) {
        fx.placing = null;
        continue;
      }
      const t = pl.q[0],
        f = tryFind(s, t.src),
        ab = f && abilities(f.c).find(x => x.id === t.ab);
      if (!ab) {
        pl.q.shift();
        continue;
      }
      const slots = Object.keys(ab.targets || {});
      let need = null,
        dead = false;
      for (const k of slots) {
        if (t.ch[k] !== undefined) continue;
        const sp = ab.targets[k],
          lg = legalIds(s, t.ctrl, t.src, sp, t.ch);
        if (!lg.length) {
          if (!sp.opt) {
            dead = true;
            break;
          }
          continue;
        }
        if (ab.optional) {
          need = { k, legal: lg };
          break;
        }
        if (sp.opt && !s.cfg.fxAutoTarget) {
          need = { k, legal: lg, opt: true };
          break;
        } /* 'up to one': the player is always asked and may choose 0 */
        if (lg.length === 1 || s.cfg.fxAutoTarget) t.ch[k] = lg[0];
        else {
          need = { k, legal: lg };
          break;
        }
      }
      if (dead) {
        L(s, '[fx] ' + f.c.name + ': trigger has no legal target; it does not go on the stack');
        pl.q.shift();
        continue;
      }
      if (ab.optional && !t.cf) {
        fx.ask = { k: 'confirm', pi: t.ctrl, tid: t.tid, name: f.c.name, text: ab.text || '' };
        return true;
      }
      /* "Choose 1 -" abilities (Pelagos): the player picks one mode before it goes on the stack */
      if (ab.modes && t.mode === undefined) {
        if (s.cfg.fxAutoTarget) t.mode = 0;
        else {
          fx.ask = {
            k: 'mode',
            pi: t.ctrl,
            tid: t.tid,
            name: f.c.name,
            modes: ab.modes.map(m => m.text),
          };
          return true;
        }
      }
      if (need) {
        fx.ask = {
          k: 'target',
          pi: t.ctrl,
          tid: t.tid,
          slot: need.k,
          legal: need.legal,
          name: f.c.name,
          optional: !!need.opt,
        };
        return true;
      }
      pl.q.shift();
      /* an Optional once-per-turn ability is used up only now that it is being activated; a trigger cost is paid now */
      if (ab.once === 'turn' && ab.optional) {
        if (f.c.ul && f.c.ul[ab.id] === s.turn) continue;
        f.c.ul = f.c.ul || {};
        f.c.ul[ab.id] = s.turn;
      }
      if (ab.cost && ab.cost.length) {
        const cx = costCtx(s, t.ctrl, f.c, t.ch);
        if (!ab.cost.every(k => COSTS[k.op] && COSTS[k.op].can(cx, k))) {
          L(
            s,
            '[fx] ' +
              f.c.name +
              ': cost can no longer be paid; the trigger does not go on the stack'
          );
          continue;
        }
        ab.cost.forEach(k => {
          COSTS[k.op].pay(cx, k);
          FL(cx, '[cost paid] ' + k.op);
        });
      }
      pushEntry(s, f.c, ab, t.ctrl, t.ch, t.ev, 'trigger', t.mode);
      openWin(s, 'trigger');
    }
    return false;
  }
  /* ---- 4e abilities (activated) ---- */
  // The target slots an ability asks for.
  const slotSpecs = ab => ab.targets || {};
  // Puts an ability on the stack to resolve, remembering the chosen targets.
  function pushEntry(s, c, ab, ctrl, tg, ev, kind, mode) {
    const fx = s.fx,
      ts = {};
    if (fx.win && kind !== 'trigger') fx.win.resp = true;
    Object.keys(slotSpecs(ab)).forEach(k => (ts[k] = slotSpecs(ab)[k]));
    const e = {
      eid: fx.seq++,
      src: c.id,
      name: c.name,
      ab: ab.id,
      kind,
      ctrl,
      eff: clone(ab.modes ? ab.modes[mode || 0].effect : ab.effect || []),
      tg: Object.assign({}, tg),
      ts: clone(ts),
      ev: ev || {},
      txt: ab.modes ? ab.modes[mode || 0].text : ab.text || '',
    };
    fx.stack.push(e);
    L(
      s,
      '[stack] ' +
        (kind === 'trigger' ? 'trigger: ' : '') +
        c.name +
        (ab.text ? ' - ' + ab.text : '') +
        ' (stack ' +
        fx.stack.length +
        ')'
    );
    return e;
  }
  // Opens an Effect Window: both players, starting with the current player, may respond
  // before the game moves on. reason says what opened it ('attack', 'recruited', 'end' ...).
  function openWin(s, reason) {
    const fx = s.fx;
    if (!fx.win) fx.win = { pi: s.cur, passes: 0, reason };
    else {
      fx.win.pi = s.cur;
      fx.win.passes = 0;
    }
    if (fx.next && fx.next.win && !fx.win.after) {
      fx.win.after = fx.next;
      fx.next = null;
    }
  }
  // Is it the right moment for this ability? (Main: your turn, nothing pending. Swift: inside a window.)
  function timingOK(s, pi, ab) {
    const fx = s.fx,
      w = fx.win;
    if (ab.timing === 'main')
      return !w && !fx.stack.length && pi === s.cur && s.phase === 'main' && !s.pending && !fx.ask;
    if (ab.timing === 'swift')
      return !!w || (pi === s.cur && s.phase === 'main' && !s.pending && !fx.ask);
    if (ab.timing === 'counter') return ab.cAny ? !!atkOpen(s, pi) : !!defCard(s, pi);
    return false;
  }
  /* [Counter Attack]: only the defender, and only while the declared attack is still the last thing that happened: the window opened by the attack (a Hire attack or a Destination attack) with no response put on the stack yet. A Blocker blocking, or any response, replaces the attack as the last action, so it is too late. The defending card is the attacked Hire, or the Destination when a Destination is attacked. */
  function defCard(s, pi) {
    const w = s.fx.win,
      af = w && w.after;
    if (!af || pi === s.cur || s.fx.ask || w.resp) return null;
    if (af.k === 'attackHire') {
      const f = tryFind(s, af.target);
      return f && f.z === 'bg' && f.pi === pi && f.c.type === 'hire' ? f : null;
    }
    return null;
  }
  /* A Counter Attack with cAny (Defend the Weak) may also answer a Destination attack: the window opened by ANY declared attack, still with nothing put on the stack, and only for the player being attacked. */
  function atkOpen(s, pi) {
    const w = s.fx.win,
      af = w && w.after;
    if (!af || pi === s.cur || s.fx.ask || w.resp) return null;
    if (af.k === 'attackDest') return af;
    if (af.k === 'attackHire') {
      const f = tryFind(s, af.target);
      return f && f.z === 'bg' && f.pi === pi ? af : null;
    }
    return null;
  }
  // The bundle of facts the cost and instruction functions receive.
  const costCtx = (s, pi, c, tg) => ({ s, ctrl: pi, src: c.id, tg: tg, ev: {} });
  // Checks the targets the player picked (or picks the only legal ones) and throws if they are illegal.
  function chooseTargets(s, pi, c, ab, given, strict) {
    const tg = {};
    for (const k of Object.keys(slotSpecs(ab))) {
      const sp = ab.targets[k],
        lg = legalIds(s, pi, c.id, sp, tg);
      if (given && given[k] !== undefined) {
        if (!lg.includes(given[k])) E('Illegal target for ' + k);
        tg[k] = given[k];
      } else if (!sp.opt) {
        if (strict) E('Choose a target for ' + k);
        if (!anyLegal(s, pi, c.id, ab, k, tg)) return null;
      }
    }
    return tg;
  }
  // The 'activate' action: use an ability. Validates it, pays the costs before the colon NOW,
  // then puts the part after the colon on the stack.
  function activate(s, a) {
    const fx = s.fx,
      w = fx.win;
    if (fx.ask) E('Answer the pending Effect choice first');
    const pi = w ? w.pi : s.cur,
      f = fxFind(s, a.id),
      c = f.c;
    if (f.pi !== pi) E('You do not control that card, or it is not your priority');
    const ab = abilities(c).find(x => x.id === a.ab && x.kind === 'activated');
    if (!ab) E('No such activated ability');
    if (!zoneOK(c, f.z, ab)) E('That card is not in a zone where the ability works');
    if (!timingOK(s, pi, ab))
      E(
        ab.timing === 'main'
          ? 'Main abilities: only in your Main Phase with an empty Effect Stack'
          : 'Swift abilities: only in your Main Phase or an open Effect Window'
      );
    if (ab.once === 'turn' && c.ul && c.ul[ab.id] === s.turn) E('Already used this turn');
    if (ab.cond && !cond(s, pi, c, ab.cond)) E('Activation condition not met');
    const tg = chooseTargets(s, pi, c, ab, a.targets, true),
      x = costCtx(s, pi, c, tg);
    L(s, '[activate] ' + c.name + (ab.text ? ': ' + ab.text : ''), pi);
    for (const k of ab.cost || []) {
      const op = COSTS[k.op];
      if (!op) E('Unknown cost ' + k.op);
      if (!op.can(x, k)) E('Cannot pay cost: ' + k.op);
      op.pay(x, k);
      FL(x, '[cost paid] ' + k.op);
    }
    if (ab.once === 'turn') {
      c.ul = c.ul || {};
      c.ul[ab.id] = s.turn;
    }
    pushEntry(s, c, ab, pi, tg, {}, 'ability');
    if (!fx.win) fx.win = { pi, passes: 0, reason: 'ability' };
    fx.win.passes = 0;
    fx.win.pi = 1 - pi;
  }
  // Everything player pi could do right now as a response: Swift abilities, Counter Attacks,
  // playable Actions. The screen uses this to decide whether to show the 'Activate an effect?' prompt.
  function legalResp(s, pi) {
    if (!s.fx.on || s.winner !== null) return [];
    const out = [],
      p = s.players[pi];
    const cand = sources(s)
      .filter(q => q.pi === pi)
      .concat(p.hand.map(c => ({ c, z: 'hand', pi })));
    for (const { c, z } of cand)
      for (const ab of abilities(c)) {
        if (ab.kind !== 'activated' || !zoneOK(c, z, ab) || !timingOK(s, pi, ab)) continue;
        if (ab.once === 'turn' && c.ul && c.ul[ab.id] === s.turn) continue;
        if (ab.cond && !cond(s, pi, c, ab.cond)) continue;
        if (chooseTargets(s, pi, c, ab, null, false) === null) continue;
        const x = costCtx(s, pi, c, undefined);
        if (!(ab.cost || []).every(k => COSTS[k.op] && COSTS[k.op].can(x, k))) continue;
        out.push({ id: c.id, ab: ab.id, name: c.name, text: ab.text || '' });
      }
    return out;
  }
  /* Costs = everything BEFORE the colon: performed immediately and completely, never undone. */
  const selfF = x => tryFind(x.s, x.src);
  // The card chosen for target slot k.
  const tgtF = (x, k) => {
    const id = x.tg && x.tg[k];
    return id ? tryFind(x.s, id) : null;
  };
  // COSTS = everything written BEFORE the colon on a card. Each has can(x) (is it payable?) and pay(x)
  // (do it). Add a new kind of cost here.
  const COSTS = {
    restSelf: {
      can: x => {
        const f = selfF(x);
        return !!f && !f.c.rested && f.z !== 'hand';
      },
      pay: x => restC(x.s, selfF(x).c, x.ctrl),
    },
    restTarget: {
      can: (x, k) =>
        !x.tg ||
        (() => {
          const f = tgtF(x, k.to);
          return !!f && !f.c.rested;
        })(),
      pay: (x, k) => restC(x.s, tgtF(x, k.to).c, x.ctrl),
    },
    crystals: {
      can: (x, k) => availCry(x.s.players[x.ctrl]) >= (k.n || 1),
      pay: (x, k) => {
        spendCry(x.s, x.s.players[x.ctrl], k.n || 1);
      },
    },
    aether: {
      can: (x, k) => x.s.players[x.ctrl].ae.pool >= (k.n || 1),
      pay: (x, k) => {
        x.s.players[x.ctrl].ae.pool -= k.n || 1;
      },
    },
    payCost: {
      can: x => {
        const f = selfF(x);
        return !!f && (!x.s.cfg.autoPay || availCry(x.s.players[x.ctrl]) >= f.c.cost);
      },
      pay: x => pay(x.s, x.s.players[x.ctrl], selfF(x).c),
    },
    discardSelf: {
      can: x => {
        const f = selfF(x);
        return !!f && f.z === 'hand';
      },
      pay: x => {
        const f = selfF(x);
        remove(x.s, f.c.id);
        x.s.players[f.c.o].discard.push(f.c);
      },
    },
    moveSelf: {
      can: x => !!selfF(x),
      pay: (x, k) => {
        const f = selfF(x);
        remove(x.s, f.c.id);
        x.s.players[f.c.o][k.to || 'camp'].push(f.c);
      },
    },
    payEquip: {
      can: x => {
        const f = selfF(x);
        return !!f && availCry(x.s.players[x.ctrl]) >= (f.c.eq || 0);
      },
      pay: x => {
        const f = selfF(x);
        spendCry(x.s, x.s.players[x.ctrl], f.c.eq || 0);
      },
    },
    exileSelf: {
      can: x => !!selfF(x),
      pay: x => {
        const f = selfF(x);
        remove(x.s, f.c.id);
        x.s.players[f.c.o].exile.push(f.c);
      },
    },
  };
  /* ---- 4f effect stack & resolver ---- */
  /* Resolve a target reference: 'self' | 'tN' (chosen) | 'evSrc' | 'evTgt' | {all:spec}. Only still-valid cards are returned. */
  function refs(x, r) {
    const s = x.s;
    r = r || 'self';
    if (r.all) {
      return cardsBy(s, x.ctrl, x.src, r.all);
    }
    if (r === 'self' || r === 'src') {
      const f = selfF(x);
      return f && ['bg', 'camp', 'capz', 'hand'].includes(f.z) ? [f] : [];
    }
    if (r === 'defender') {
      const w = x.s.fx.win,
        af = w && w.after;
      if (!af) return [];
      if (af.k === 'attackHire') {
        const f = tryFind(x.s, af.target);
        return f && f.z === 'bg' && f.pi === x.ctrl ? [f] : [];
      }
      return [];
    }
    if (r === 'evSrc' || r === 'evTgt') {
      const f = x.ev && tryFind(s, x.ev[r === 'evSrc' ? 'src' : 'tgt']);
      return f && f.z === 'bg' ? [f] : [];
    }
    const id = x.tg && x.tg[r];
    if (!id) return [];
    const f = tryFind(s, id);
    if (!f) return [];
    const sp = x.e && x.e.ts && x.e.ts[r];
    if (sp && !sp.nocheck && !cardsBy(s, x.ctrl, x.src, sp, x.tg).some(q => q.c.id === id))
      return [];
    return [f];
  }
  // Runs fn on every target of an instruction; logs when there is nothing to hit.
  function eachTgt(x, i, fn) {
    const l = refs(x, i.to);
    if (!l.length) {
      FL(x, i.op + ': no valid target, this instruction does nothing');
      return;
    }
    l.forEach(f => fn(f.c, f));
  }
  // OPS = the instructions an effect can run (everything AFTER the colon). One function each:
  // draw, aether, treasure, destination, strength, discard, recover, noDamage, damage, destroy,
  // play, rest, ready, bounce, exile, keyword, attach, if. Add a new instruction here.
  const OPS = {
    draw: (x, i) => {
      const p = x.s.players[who(x, i)];
      for (let k = 0; k < (i.n || 1); k++) {
        const c = p.deck.pop();
        if (!c) {
          FL(x, 'deck empty');
          break;
        }
        p.hand.push(c);
      }
      FL(x, p.name + ' drew ' + (i.n || 1));
    },
    aether: (x, i) => {
      const p = x.s.players[who(x, i)];
      p.ae.pool = Math.max(0, p.ae.pool + (i.n || 1));
      FL(x, p.name + ' aether pool ' + (i.n >= 0 ? '+' : '') + (i.n || 1));
    },
    treasure: (x, i) => {
      const p = x.s.players[who(x, i)];
      p.treasure = Math.max(0, p.treasure + (i.n || 1));
      FL(x, p.name + ' Treasure ' + (i.n >= 0 ? '+' : '') + (i.n || 1));
    },
    destination: (x, i) => {
      const d = x.s.players[who(x, i)].dest;
      // n: 'ev' = the amount from the event that triggered this (the Strength increase, for Lavalin Castle)
      let n = i.n === 'ev' ? (x.ev && x.ev.n) || 0 : i.n || 0;
      /* per: the amount is n for each card matching the spec, counted once when the effect resolves (Stratos Castle) */
      if (i.per) n *= cardsBy(x.s, x.ctrl, null, i.per).length;
      d.cur = Math.max(0, Math.min(d.max, d.cur + n));
      FL(x, 'Destination now ' + d.cur + '/' + d.max);
    },
    strength: (x, i0) => {
      /* per: a count (like a passive's per): the amount is n for each card matching the spec, counted once when the effect resolves */
      const i = i0.per ? { ...i0, n: i0.n * cardsBy(x.s, x.ctrl, null, i0.per).length } : i0;
      return eachTgt(x, i, (c, f) => {
        if (f && f.z === 'dest') {
          c.bb = (c.bb || 0) + i.n;
          FL(
            x,
            'Destination ' + (i.n >= 0 ? '+' : '') + i.n + ' Strength until the end of this battle'
          );
          return;
        }
        if (i.until === 'perm') c.pc = (c.pc || 0) + i.n;
        else if (i.until === 'battle') c.bb = (c.bb || 0) + i.n;
        else if (i.until === 'oppEnd') c.bo = (c.bo || 0) + i.n;
        else c.bonus = (c.bonus || 0) + i.n;
        FL(
          x,
          c.name +
            ' ' +
            (i.n >= 0 ? '+' : '') +
            i.n +
            ' Strength' +
            (i.until === 'perm'
              ? ' (permanent counter)'
              : i.until === 'battle'
                ? ' until the end of this battle'
                : i.until === 'oppEnd'
                  ? " until the end of your opponent's next turn"
                  : ' until end of turn')
        );
        if (i.n > 0) emit(x.s, 'strength', { src: x.src, tgt: c.id, pi: x.ctrl, n: i.n });
      });
    },
    /* bottom (Coral Snake): choose 1 card in your hand and put it on the bottom of your deck. Uses the discard prompt (k 'discard') with bottom:true. */
    bottom: (x, i) => {
      const pi = who(x, i),
        p = x.s.players[pi];
      if (!p.hand.length) {
        FL(x, p.name + ' has no card to put on the bottom of the deck');
        return;
      }
      if (p.hand.length === 1) {
        const c = p.hand.splice(0)[0];
        p.deck.unshift(c);
        FL(x, p.name + ' puts ' + c.name + ' on the bottom of the deck');
        return;
      }
      x.s.fx.ask = {
        k: 'discard',
        bottom: true,
        pi,
        n: 1,
        legal: p.hand.map(c => c.id),
        name: x.e ? x.e.name : 'effect',
      };
      FL(x, p.name + ' must put 1 card from hand on the bottom of the deck');
    },
    discard: (x, i) => {
      const pi = who(x, i),
        p = x.s.players[pi],
        n = i.n || 1;
      if (!p.hand.length) {
        FL(x, p.name + ' has no card to discard');
        return;
      }
      if (p.hand.length <= n) {
        const all = p.hand.splice(0);
        all.forEach(c => p.discard.push(c));
        FL(x, p.name + ' discards ' + all.map(c => c.name).join(', '));
        return;
      }
      x.s.fx.ask = {
        k: 'discard',
        pi,
        n: 1,
        legal: p.hand.map(c => c.id),
        name: x.e ? x.e.name : 'effect',
      };
      FL(x, p.name + ' must discard 1 card');
    },
    recover: (x, i) => {
      const p = x.s.players[who(x, i)],
        d = p.dest;
      if (d.cur >= d.max) {
        FL(x, p.name + ' Destination is already at full health');
        return;
      }
      const z = d.cur === 0;
      d.cur = d.max;
      if (z) d.brc = (d.brc || 0) + 1;
      FL(x, p.name + ' Destination recovers to ' + d.max);
    },
    noAttack: (x, i) =>
      eachTgt(x, i, c => {
        c.na = x.s.turn;
        FL(x, c.name + ' cannot attack during this turn');
      }),
    noDamage: (x, i) =>
      eachTgt(x, i, c => {
        c.dr = 1e9;
        FL(x, c.name + ' takes no combat damage this turn');
      }),
    damage: (x, i) =>
      eachTgt(x, i, (c, f) => {
        if (f && f.z === 'dest') {
          destEffectDamage(x.s, f.pi, i.n, x);
          return;
        }
        FL(x, c.name + ' is dealt ' + i.n);
        dealt(x.s, c, i.n, x.src);
      }),
    destroy: (x, i) => eachTgt(x, i, c => destroy(x.s, c.id)),
    priorityRecruit: (x, i) =>
      eachTgt(x, i, (c, f) => {
        if (!f || f.z !== 'hand' || c.type !== 'hire') return;
        remove(x.s, c.id);
        c.rec = x.s.turn;
        c.rested = false;
        x.s.players[c.o].bg.push(c);
        FL(x, x.s.players[c.o].name + ' priority recruits ' + c.name + ' from hand (no cost paid)');
        emit(x.s, 'recruit', { src: c.id, pi: c.o });
        emit(x.s, 'enter', { src: c.id, pi: c.o });
      }),
    /* redirect (Defend the Weak): the declared attack now hits the chosen card (a Rested Hire of the defender); a Destination attack becomes a Hire attack. */
    redirect: (x, i) =>
      eachTgt(x, i, c => {
        const w = x.s.fx.win,
          af = w && w.after;
        if (!af || (af.k !== 'attackHire' && af.k !== 'attackDest')) {
          FL(x, 'There is no attack to switch');
          return;
        }
        w.after = { k: 'attackHire', id: af.id, target: c.id, win: af.win };
        FL(x, 'The attack is switched to ' + c.name);
      }),
    /* freeze (Thunder Roc): the chosen Rested Hire will not switch to active mode in its owner's next Ready step */
    freeze: (x, i) =>
      eachTgt(x, i, c => {
        c.frz = true;
        FL(x, c.name + " does not ready during its owner's next Ready step");
      }),
    rest: (x, i) =>
      eachTgt(x, i, c => {
        restC(x.s, c, x.ctrl);
        FL(x, c.name + ' Rests');
      }),
    /* camp (Trident Cadet): send the chosen Hire to its owner's Camp; it returns at the start of the controller's next turn (same as Falwyn's ability) */
    camp: (x, i) =>
      eachTgt(x, i, c => {
        if (c.cap) {
          capLeaves(x, c, 'is sent away');
          return;
        }
        sendToCamp(x.s, c, x.ctrl);
        if (i.stay) {
          c.ret = undefined; /* Submerge: no return clause, so it stays in the Camp */
          FL(x, c.name + " goes to its owner's Camp and stays there");
        } else
          FL(x, c.name + " goes to its owner's Camp; it returns at the start of your next turn");
      }),
    /* deckBottom (blue dual removal): the chosen Hire goes to the bottom of its OWNER's deck (the deck is drawn from the end of the array, so the bottom is index 0) */
    deckBottom: (x, i) =>
      eachTgt(x, i, c => {
        if (c.cap) {
          capLeaves(x, c, 'is returned');
          return;
        }
        remove(x.s, c.id);
        clearTemp(c);
        Object.assign(c, { rested: false, rec: -1 });
        x.s.players[c.o].deck.unshift(c);
        FL(x, c.name + " goes to the bottom of its owner's deck");
      }),
    /* exchange (Renshar): the chosen Hire from the Camp takes the place of the card that used the ability (each card keeps its own Rested/Active state: only the positions are swapped), which goes to the Camp and returns at the start of the controller's next Ready Phase (same tag as Falwyn's send) */
    exchange: (x, i) =>
      eachTgt(x, i, c => {
        const me = tryFind(x.s, x.src);
        if (!me || me.z !== 'bg' || me.c.cap) {
          FL(x, 'The exchange does nothing: the card is no longer in the Battleground');
          return;
        }
        const own = x.s.players[me.pi],
          idx = own.bg.indexOf(me.c);
        remove(x.s, c.id);
        remove(x.s, me.c.id);
        clearTemp(me.c);
        me.c.ret = x.ctrl;
        own.camp.push(me.c);
        Object.assign(c, {
          dmg: 0,
          bonus: 0,
          bb: 0,
          pc: 0,
          dr: 0,
          att: false,
          rec: -1,
          ret: undefined,
        });
        own.bg.splice(Math.min(idx, own.bg.length), 0, c);
        FL(x, me.c.name + ' and ' + c.name + ' exchange positions');
        emit(x.s, 'fromCamp', { src: c.id, pi: c.o });
        emit(x.s, 'enter', { src: c.id, pi: c.o });
      }),
    /* moveCamp (Tricky Current): the chosen Hire goes from my Camp to my Battleground, or from my Battleground to my Camp, whichever it is in. No return tag either way. Coming in it is not summoning sick (same as a Hire back from the Camp), keeps its Rested state, and enters from the Camp (fromCamp and enter events, no On Recruit). Going out it loses its temporary statuses (clearTemp). */
    moveCamp: (x, i) =>
      eachTgt(x, i, c => {
        const f = tryFind(x.s, c.id),
          own = x.s.players[c.o];
        if (!f) return;
        if (f.c.cap) {
          if (f.z === 'bg') capLeaves(x, c, 'leaves the Battleground');
          return;
        }
        if (f.z === 'camp') {
          remove(x.s, c.id);
          Object.assign(c, { rec: -1, ret: undefined });
          own.bg.push(c);
          FL(x, c.name + ' moves from the Camp to the Battleground');
          emit(x.s, 'fromCamp', { src: c.id, pi: c.o });
          emit(x.s, 'enter', { src: c.id, pi: c.o });
        } else {
          remove(x.s, c.id);
          clearTemp(c);
          c.ret = undefined;
          own.camp.push(c);
          FL(x, c.name + ' moves from the Battleground to the Camp');
        }
      }),
    ready: (x, i) =>
      eachTgt(x, i, c => {
        if (c.rested) {
          c.rested = false;
          emit(x.s, 'ready', { src: c.id });
        }
        FL(x, c.name + ' Readies');
      }),
    bounce: (x, i) =>
      eachTgt(x, i, (c, f) => {
        if (c.cap) {
          capLeaves(x, c, 'is returned');
          return;
        }
        remove(x.s, c.id);
        Object.assign(c, { dmg: 0, bonus: 0, rested: false, pc: 0, dr: 0, att: false, rec: -1 });
        x.s.players[c.o].hand.push(c);
        FL(x, c.name + ' returns to hand');
      }),
    exile: (x, i) =>
      eachTgt(x, i, c => {
        if (c.cap) {
          destroy(x.s, c.id);
          x.s.players[c.o].exile.push(x.s.players[c.o].capz.pop());
          x.s.players[c.o].locked = true;
          FL(x, c.name + ' exiled');
          return;
        }
        remove(x.s, c.id);
        x.s.players[c.o].exile.push(c);
        FL(x, c.name + ' exiled');
      }),
    keyword: (x, i) =>
      eachTgt(x, i, c => {
        if (i.until === 'oppEnd') (c.kwo = c.kwo || []).push(i.kw);
        else (c.kwx = c.kwx || []).push(i.kw);
        FL(
          x,
          c.name +
            ' gains ' +
            i.kw +
            (i.until === 'oppEnd'
              ? " until the end of your opponent's next turn"
              : ' until end of turn')
        );
      }),
    attach: (x, i) => {
      const q = selfF(x);
      if (!q || q.z !== 'camp') {
        FL(x, 'attach: the Equipment is no longer in the Camp');
        return;
      }
      eachTgt(x, i, h => {
        q.c.on = h.id;
        FL(x, q.c.name + ' is equipped to ' + h.name);
      });
    },
    if: (x, i) => {
      const src = selfF(x);
      (src && cond(x.s, x.ctrl, src.c, i.cond, x.ev) ? i.then : i.else || []).forEach(j =>
        exec(x, j)
      );
    },
  };
  // Runs one instruction.
  function exec(x, i) {
    const f = OPS[i.op];
    if (!f) {
      FL(x, 'unknown instruction ' + i.op);
      return;
    }
    if (
      i.ifCtrlStr &&
      !x.s.players[x.ctrl].bg.some(h => h.type === 'hire' && st(h) >= i.ifCtrlStr)
    ) {
      FL(x, 'You no longer control a Hire with ' + i.ifCtrlStr + ' or more Strength: no effect');
      return;
    }
    f(x, i);
  }
  /* Continuous LIFO: nothing else may enter the stack until it is empty (triggers wait in fx.trig). */
  function resolveStack(s) {
    const fx = s.fx;
    fx.resolving = true;
    while (fx.stack.length && s.winner === null) {
      const e = fx.stack.pop();
      L(s, '[resolve] ' + e.name + (e.txt ? ': ' + e.txt : ''), e.ctrl);
      const x = { s, ctrl: e.ctrl, src: e.src, tg: e.tg, ev: e.ev, e };
      runEff(s, x, e.eff);
      if (fx.ask) break;
    }
    fx.resolving = false;
  }
  /* run instructions in order; an instruction that needs a choice (discard) pauses here and the rest waits in fx.pend until it is answered */
  function runEff(s, x, list) {
    for (let j = 0; j < list.length; j++) {
      exec(x, list[j]);
      if (s.fx.ask) {
        s.fx.pend = {
          ctx: { ctrl: x.ctrl, src: x.src, tg: x.tg, ev: x.ev, e: x.e },
          rest: list.slice(j + 1),
        };
        return;
      }
    }
    recalc(s);
    sba(s);
  }
  /* ---- 4g response windows ---- */
  // Handles the player answers inside an Effect Window or prompt:
  // fxPass (pass priority), fxOrder (order triggers), fxTarget (pick a target), fxConfirm (yes / no).
  function actWin(s, a) {
    const fx = s.fx,
      w = fx.win;
    if (a.t === 'fxPass') {
      if (!w) E('No Effect Window is open');
      if (fx.ask) E('Answer the pending choice first');
      L(s, '[window] ' + s.players[w.pi].name + ' passes');
      w.passes++;
      w.pi = 1 - w.pi;
      return;
    }
    if (a.t === 'fxMode') {
      const k = fx.ask;
      if (!k || k.k !== 'mode') E('No mode choice pending');
      if (!Number.isInteger(a.i) || a.i < 0 || a.i >= k.modes.length)
        E('Choose one of the listed options');
      const t = fx.placing.q.find(z => z.tid === k.tid);
      t.mode = a.i;
      fx.ask = null;
      L(s, '[fx] ' + s.players[k.pi].name + ' chooses: ' + k.modes[a.i]);
      return;
    }
    if (a.t === 'fxOrder') {
      const k = fx.ask;
      if (!k || k.k !== 'order') E('No ordering choice pending');
      const ids = a.ids || [];
      const mine = k.items.map(i => i.tid);
      if (ids.length !== mine.length || !mine.every(i => ids.includes(i)))
        E('List every simultaneous trigger exactly once');
      const sel = ids.map(id => fx.trig.find(t => t.tid === id));
      fx.trig = fx.trig.filter(t => !ids.includes(t.tid));
      fx.placing = { pi: k.pi, q: sel.slice().reverse() };
      fx.ask = null;
      L(
        s,
        '[order] ' +
          s.players[k.pi].name +
          ' orders triggers: ' +
          sel.map(t => (tryFind(s, t.src) || { c: { name: t.src } }).c.name).join(' then ') +
          ' (first resolves first)'
      );
      return;
    }
    if (a.t === 'fxConfirm') {
      const k = fx.ask;
      if (!k || k.k !== 'confirm') E('No activation choice pending');
      const q = fx.placing.q,
        t = q.find(z => z.tid === k.tid);
      if (a.yes) {
        t.cf = true;
        fx.ask = null;
        L(s, '[fx] ' + s.players[k.pi].name + ' activates ' + k.name);
        return;
      }
      const i = q.indexOf(t);
      if (i >= 0) q.splice(i, 1);
      fx.ask = null;
      L(s, '[fx] ' + s.players[k.pi].name + ' declines ' + k.name);
      return;
    }
    if (a.t === 'fxTarget' && fx.ask && fx.ask.k === 'discard') {
      const k = fx.ask,
        p = s.players[k.pi];
      if (!k.legal.includes(a.id)) E('Choose a card in your hand to discard');
      const i = p.hand.findIndex(c => c.id === a.id);
      const c = p.hand.splice(i, 1)[0];
      if (k.bottom) {
        p.deck.unshift(c);
        L(s, '[fx] ' + p.name + ' puts ' + c.name + ' on the bottom of the deck');
      } else {
        p.discard.push(c);
        L(s, '[fx] ' + p.name + ' discards ' + c.name);
      }
      fx.ask = null;
      const pd = fx.pend;
      fx.pend = null;
      if (pd) {
        const x = Object.assign({ s }, pd.ctx);
        runEff(s, x, pd.rest);
      }
      return;
    }
    if (a.t === 'fxTarget') {
      const k = fx.ask;
      if (!k || k.k !== 'target') E('No target choice pending');
      if (a.decline) {
        if (!k.optional) E('This effect is not optional');
        const q = fx.placing.q;
        const i = q.findIndex(z => z.tid === k.tid);
        if (i >= 0) q.splice(i, 1);
        fx.ask = null;
        L(s, '[fx] ' + s.players[k.pi].name + ' declines ' + k.name);
        return;
      }
      if (!k.legal.includes(a.id)) E('Illegal target');
      const t = fx.placing.q.find(q => q.tid === k.tid);
      t.ch[k.slot] = a.id;
      fx.ask = null;
      return;
    }
    E('Unknown effect action ' + a.t);
  }
  /* ---- 4h passives & state-based checks ---- */
  // Recomputes every continuous (passive) effect from scratch: bonuses, restrictions, granted keywords.
  // Called before almost everything, so passives never go stale.
  function recalc(s) {
    if (!s.fx.on) return;
    for (const p of s.players)
      for (const z of ['bg', 'camp', 'capz'])
        for (const c of p[z]) {
          c.pb = 0;
          c.dp = 0;
          c.kwp = [];
          c.rs = [];
        }
    for (const { c, z, pi } of sources(s))
      for (const ab of abilities(c)) {
        if (ab.kind !== 'passive' || !zoneOK(c, z, ab) || !ab.mod) continue;
        if (ab.cond && !cond(s, pi, c, ab.cond)) continue;
        const m = ab.mod,
          tl =
            m.to === 'self'
              ? [{ c }]
              : m.to === 'attached'
                ? c.on && tryFind(s, c.on)
                  ? [tryFind(s, c.on)]
                  : []
                : cardsBy(s, pi, c.id, m.to || { owner: 'you' });
        tl.forEach(f => {
          if (m.op === 'strength')
            f.c.pb = (f.c.pb || 0) + m.n * (m.per ? cardsBy(s, pi, c.id, m.per).length : 1);
          else if (m.op === 'dmgplus') f.c.dp = (f.c.dp || 0) + m.n;
          else if (m.op === 'keyword') f.c.kwp.push(m.kw);
          else if (m.op === 'restrict') f.c.rs.push(m.what);
        });
      }
  }
  // State-based checks, run after every change: a Hire whose damage reaches its Strength is destroyed,
  // an Equipment whose Hire is gone drops back to the Camp.
  function sba(s) {
    for (let g = 0; g < 20; g++) {
      let ch = false;
      /* state check after every change: a Hire whose damage is at least its Strength is destroyed, so a Hire at 0 (or less) Strength dies even with no damage */
      for (const p of s.players) {
        for (const c of p.bg.slice())
          if (c.type === 'hire' && c.dmg >= st(c)) {
            destroy(s, c.id);
            ch = true;
          }
        if (s.fx.on)
          for (const c of p.camp.slice())
            if (
              c.type === 'equipment' &&
              c.on &&
              !s.players.some(q => q.bg.some(h => h.id === c.on))
            ) {
              c.on = undefined;
              L(s, '[fx] ' + c.name + ' is no longer equipped and stays in the Camp');
              ch = true;
            }
      }
      if (!ch) break;
      if (s.fx.on) recalc(s);
    }
  }
  /* ---- 4i settle: the one driver ---- */
  // Runs the game action that was waiting behind an Effect Window (see runResume0), then clears
  // the until-end-of-battle bonuses if it was a battle.
  function runResume(s, r) {
    const o = s.players[1 - s.cur],
      p = s.players[s.cur];
    if (r.k === 'attackHire' || r.k === 'block') {
      runResume0(s, r, o, p);
      if (s.pending) return;
      s.players.forEach(q => {
        q.dest.bb = 0;
        q.bg.forEach(c => {
          if (c.bb) {
            c.bb = 0;
          }
        });
      });
      return;
    }
    runResume0(s, r, o, p);
  }
  // The waiting game action: r.k is 'attackHire', 'attackDest', 'block', 'end' (end the turn) or 'begin'
  // (start the Main phase). Other kinds, like 'recruited', have nothing left to do after the window.
  function runResume0(s, r, o, p) {
    if (r.k === 'attackHire') {
      const fa = tryFind(s, r.id),
        ft = tryFind(s, r.target);
      if (
        !r.nb &&
        fa &&
        ft &&
        fa.z === 'bg' &&
        ft.z === 'bg' &&
        blockers(o).some(b => b.id !== r.target)
      ) {
        s.pending = { t: 'block', att: r.id, target: r.target };
        L(
          s,
          fa.c.name + ' attacks ' + ft.c.name + ': defender may BLOCK with a Blocker or DECLINE'
        );
        return;
      }
      if (fa && ft && fa.z === 'bg' && ft.z === 'bg') {
        const as = pw(fa.c),
          ts = ft.c.nd ? 0 : pw(ft.c);
        if (!s.cfg.atkSafe) dealt(s, fa.c, ts, ft.c.id, true);
        dealt(s, ft.c, as, fa.c.id, true);
        /* the battle is over: the attacker attacked a Hire (src = attacker, tgt = the Hire it fought) */
        emit(s, 'battleEnd', { src: fa.c.id, tgt: ft.c.id, pi: s.cur });
        emit(s, 'attackEnd', { src: fa.c.id, pi: s.cur });
      } else L(s, 'Combat does nothing: a participant left the Battleground');
    } else if (r.k === 'attackDest') {
      const f = tryFind(s, r.id);
      if (!f || f.z !== 'bg') {
        o.dest.bb = 0;
        L(s, 'The Destination attack fizzles: the attacker left the Battleground');
        return;
      }
      if (blockers(o).length) {
        s.pending = { t: 'block', att: r.id };
        L(
          s,
          f.c.name +
            ' attacks ' +
            o.name +
            ' Destination: defender may BLOCK with a Blocker or DECLINE'
        );
      } else {
        L(s, f.c.name + ' attacks ' + o.name + ' Destination (no legal Blocker)');
        resolve(s, p, o, f.c);
        emit(s, 'attackEnd', { src: f.c.id, pi: s.cur });
      }
    } else if (r.k === 'block') {
      const b = tryFind(s, r.blocker),
        at = tryFind(s, r.att);
      if (!b || !at || b.z !== 'bg' || at.z !== 'bg') {
        L(s, 'Block does nothing: a participant left the Battleground');
        return;
      }
      const ast = pw(at.c),
        bst = pw(b.c);
      dealt(s, b.c, ast, at.c.id, true);
      if (s.cfg.blockRecip) dealt(s, at.c, b.c.nd ? 0 : bst, b.c.id, true);
      /* a blocked HIRE attack is a battle against the Blocker; a blocked Destination attack is not an attack on a Hire */
      if (r.hire) emit(s, 'battleEnd', { src: at.c.id, tgt: b.c.id, pi: s.cur });
      emit(s, 'attackEnd', { src: at.c.id, pi: s.cur });
    } else if (r.k === 'end') {
      s.players.forEach(q => {
        q.dest.bb = 0;
        q.bg.forEach(c => {
          c.dmg = 0;
          c.att = false;
          c.bonus = 0;
          c.bb = 0;
          c.dr = 0;
          c.nd = false;
          c.used = false;
          c.kwx = [];
          if (c.o !== s.cur) {
            c.bo = 0;
            c.kwo = [];
          }
        });
        q.capz.forEach(c => (c.used = false));
      });
      p.charged = false;
      L(s, 'end of turn (Destinations are not healed)');
      s.cur = 1 - s.cur;
      s.turn++;
      startTurn(s);
    } else if (r.k === 'begin') {
      if (s.cfg.autoDraw) beginMain(s);
    }
  }
  // THE DRIVER of the effects engine. Loops until nothing is waiting: recalc, state-based checks,
  // place triggers on the stack, resolve the stack, open Effect Windows, ask for choices, then run the
  // deferred game action. Every action in act() ends by calling this.
  function settle(s) {
    const fx = s.fx;
    if (fx.busy) return;
    fx.busy = true;
    try {
      for (let g = 0; g < 600; g++) {
        recalc(s);
        sba(s);
        if (s.winner !== null) {
          fx.win = null;
          fx.ask = null;
          fx.pend = null;
          fx.stack = [];
          fx.trig = [];
          fx.placing = null;
          fx.next = null;
          return;
        }
        if (fx.ask) return;
        if (fx.trig.length || fx.placing) {
          if (processTriggers(s)) return;
          continue;
        }
        if (fx.win) {
          const w = fx.win;
          if (w.passes >= 2) {
            if (fx.stack.length) {
              resolveStack(s);
              w.passes = 0;
              w.pi = s.cur;
              if (!fx.trig.length && !fx.stack.length) {
                fx.win = null;
                /* An attack's own window was merged into the window of its On Attack trigger (the trigger goes on the stack first), so once that trigger has resolved the battle gets a fresh window: the trigger may have changed the board (a Hire just Rested), and a Swift response such as Simeon's may only be legal now. */
                const again =
                  w.reason === 'trigger' &&
                  w.after &&
                  (w.after.k === 'attackDest' || w.after.k === 'attackHire');
                if (w.after) fx.next = Object.assign({}, w.after, { win: !!again });
              }
              continue;
            }
            fx.win = null;
            if (w.after) fx.next = Object.assign({}, w.after, { win: false });
            continue;
          }
          if (!s.cfg.fxPause && !legalResp(s, w.pi).length) {
            w.passes++;
            w.pi = 1 - w.pi;
            continue;
          }
          return;
        }
        if (fx.next) {
          const r = fx.next;
          fx.next = null;
          if (r.win && fx.on) {
            fx.win = { pi: s.cur, passes: 0, reason: r.k, after: r };
            continue;
          }
          runResume(s, r);
          continue;
        }
        return;
      }
    } finally {
      fx.busy = false;
    }
  }

  /* ======================================================================
   5. ACTION DISPATCH  act(state,action) -> new state (clone) or throws
   ====================================================================== */
  // THE ENTRY POINT. act(state, action) returns a new state, or throws Error('why not').
  // Action types (a.t): recruit, action, attack, attackDest, block, decline, charge, end, descend,
  // capAbility, activate, fxPass, fxOrder, fxTarget, fxConfirm, concede, mulligan, plus manual tools: crystal, lock, adj,
  // card, move, cfg, phase, draw, ready, beginMain.
  // ip = true: change s0 itself instead of a copy (only for a private scratch state the AI owns; if it throws, drop that state).
  const doAct = (s0, a, ip) => act(s0, a, ip); // alias: the AI has its own local `act` (available Crystals)
  function act(s0, a, ip) {
    const s = ip ? s0 : clone(s0),
      p = s.players[s.cur],
      o = s.players[1 - s.cur];
    recalc(s);
    if (s.winner !== null && !['card', 'move', 'adj', 'cfg', 'capt'].includes(a.t)) E('Game over');
    if (s.phase === 'mull' && a.t !== 'mulligan') E('Keep or mulligan your opening hand first');
    const main = () => {
      if (s.phase !== 'main') E('Only in Main phase (current: ' + s.phase + ')');
      if (s.pending) E('Resolve pending choice first');
      if (s.fx.win || s.fx.ask) E('Resolve the Effect Window first (respond or pass)');
    };
    if (
      (s.fx.win || s.fx.ask) &&
      ![
        'concede',
        'activate',
        'fxPass',
        'fxOrder',
        'fxTarget',
        'fxConfirm',
        'fxMode',
        'card',
        'move',
        'adj',
        'cfg',
        'capt',
        'lock',
        'phase',
        'crystal',
      ].includes(a.t)
    )
      E('Resolve the Effect Window first (respond or pass)');
    switch (a.t) {
      case 'activate':
        activate(s, a);
        break;
      case 'fxPass':
      case 'fxOrder':
      case 'fxTarget':
      case 'fxConfirm':
      case 'fxMode':
        actWin(s, a);
        break;
      case 'draw':
        for (let i = 0; i < (a.n || 1); i++) {
          const c = p.deck.pop();
          if (!c) {
            L(s, 'deck empty');
            break;
          }
          p.hand.push(c);
        }
        L(s, 'drew ' + (a.n || 1));
        break;
      case 'beginMain':
        if (s.phase === 'main') break;
        beginMain(s);
        break;
      case 'recruit': {
        main();
        const f = find(s, a.id);
        if (f.pi !== s.cur || f.z !== 'hand' || f.c.type !== 'hire')
          E('Pick a Hire in current hand');
        /* optional Battleground cap (cfg.bgCap, 0 = off): recruiting onto a full board sends one of your Hires (not the Captain) to the Wayside */
        let dropC = null;
        if (s.cfg.bgCap > 0 && p.bg.filter(h => h.type === 'hire').length >= s.cfg.bgCap) {
          const d = a.drop && p.bg.find(h => h.id === a.drop && h.type === 'hire' && !h.cap);
          if (!d)
            E(
              'Battleground is full (' +
                s.cfg.bgCap +
                ', the Captain counts): choose one of your Hires (not the Captain) to send to the Wayside'
            );
          dropC = d;
        }
        pay(s, p, f.c);
        if (dropC) {
          remove(s, dropC.id);
          p.discard.push(dropC);
          L(s, 'Battleground full: ' + dropC.name + ' goes to the Wayside to make room');
        }
        remove(s, a.id);
        f.c.rec = s.turn;
        f.c.rested = false;
        p.bg.push(f.c);
        L(s, 'recruited ' + f.c.name);
        emit(s, 'recruit', { src: f.c.id, pi: s.cur });
        emit(s, 'enter', { src: f.c.id, pi: s.cur });
        s.fx.next = { k: 'recruited', win: true };
        break;
      }
      case 'action': {
        main();
        const f = find(s, a.id),
          t = find(s, a.target);
        if (f.pi !== s.cur || f.z !== 'hand' || f.c.type !== 'action') E('Pick an Action in hand');
        if (t.pi !== 1 - s.cur || t.z !== 'bg') E('Target: opposing Hire in their Battleground');
        pay(s, p, f.c);
        remove(s, a.id);
        p.discard.push(f.c);
        L(s, f.c.name + ' targets ' + t.c.name);
        destroy(s, a.target);
        break;
      }
      case 'attack': {
        main();
        const f = find(s, a.id),
          t = find(s, a.target);
        if (f.pi !== s.cur || f.z !== 'bg') E('Attacker must be in your Battleground');
        canAtk(s, f.c);
        if (t.pi !== 1 - s.cur || t.z !== 'bg') E('Target an opposing Battleground Hire');
        if (!t.c.rested) E('Target must be Rested');
        f.c.att = true;
        if (s.cfg.attackRests) restC(s, f.c);
        L(
          s,
          f.c.name +
            ' attacks ' +
            t.c.name +
            (s.cfg.atkSafe ? ' (attacker takes no damage)' : ' (simultaneous damage)')
        );
        emit(s, 'attack', { src: f.c.id, tgt: t.c.id, pi: s.cur });
        emit(s, 'battle', { src: f.c.id, tgt: t.c.id, pi: s.cur });
        s.fx.next = { k: 'attackHire', id: f.c.id, target: t.c.id, win: true };
        break;
      }
      case 'attackDest': {
        main();
        const f = find(s, a.id);
        if (f.pi !== s.cur || f.z !== 'bg') E('Attacker must be in your Battleground');
        canAtk(s, f.c);
        f.c.att = true;
        restC(s, f.c);
        emit(s, 'attack', { src: f.c.id, tgt: o.dest.id, pi: s.cur, dest: true });
        s.fx.next = { k: 'attackDest', id: a.id, win: true };
        break;
      }
      case 'block': {
        if (!s.pending) E('No block pending');
        if (!a.blocker) E('Choose an Active Blocker Hire first, then press Block');
        const b = find(s, a.blocker);
        if (
          b.pi !== 1 - s.cur ||
          b.z !== 'bg' ||
          !hasKw(b.c, 'blocker') ||
          (b.c.rs || []).includes('block') ||
          b.c.rested
        )
          E('Blocker must be an Active Blocker Hire in the defender Battleground');
        const at = find(s, s.pending.att),
          hp = s.pending.target;
        restC(s, b.c);
        s.pending = null;
        L(
          s,
          b.c.name +
            (hp
              ? ' blocks; the attack is redirected to the Blocker and the original target is not hurt'
              : ' blocks; Destination attack stopped, no TP, no Destination damage')
        );
        emit(s, 'block', { src: b.c.id, tgt: at.c.id, pi: b.pi });
        s.fx.next = { k: 'block', blocker: a.blocker, att: at.c.id, hire: !!hp, win: true };
        break;
      }
      case 'decline': {
        if (!s.pending) E('No block pending');
        const at = find(s, s.pending.att),
          hp = s.pending.target;
        s.pending = null;
        L(s, 'Defender declined to block');
        if (hp) runResume(s, { k: 'attackHire', id: at.c.id, target: hp, nb: true });
        else {
          resolve(s, p, o, at.c);
          emit(s, 'attackEnd', { src: at.c.id, pi: s.cur });
        }
        break;
      }
      case 'ready': {
        const f = find(s, a.id);
        f.c.rested = false;
        L(s, 'readied ' + f.c.name);
        break;
      }
      case 'end': {
        if (s.pending) E('Resolve pending choice first');
        emit(s, 'turnEnd', { pi: s.cur });
        s.fx.next = { k: 'end', win: true };
        break;
      }
      case 'charge': {
        main();
        if (p.charged) E('Already charged a card this turn');
        const f = find(s, a.id);
        if (f.pi !== s.cur || f.z !== 'hand') E('Pick a card in current hand');
        remove(s, a.id);
        f.c.rested = false;
        f.c.dmg = 0;
        p.keep.push(f.c);
        p.charged = true;
        L(s, 'charged ' + f.c.name + ' into the Keep (Active)');
        const d = p.deck.pop();
        if (d) {
          p.hand.push(d);
          L(s, 'drew 1');
        } else L(s, 'deck empty');
        break;
      }
      case 'crystal': {
        const q = s.players[a.pi];
        if (a.d > 0) {
          q.keep.push(mk(s, a.pi, 'Crystal', 0, 0, 'crystal'));
          L(s, 'manual: +1 outside Crystal for ' + q.name);
        } else if (q.keep.length) {
          const k = q.keep.pop();
          if (k.type !== 'crystal') q.discard.push(k);
          L(s, 'manual: removed a Crystal for ' + q.name);
        }
        break;
      }

      case 'capAbility': {
        main();
        const f = find(s, a.id);
        if (!f.c.cap || f.pi !== s.cur || !['capz', 'bg'].includes(f.z))
          E('Pick your Captain (Captain zone or on the field)');
        if (f.c.used) E('Captain ability already used this turn');
        if (f.c.fx === 'send') {
          /* Falwyn: pay 1, send a Hire with cost 3 or less (either player's) to its owner's Camp; it returns at the start of YOUR next turn */
          const t = find(s, a.target);
          if (t.z !== 'bg' || t.c.type !== 'hire') E('Choose a Hire in a Battleground');
          if (t.c.cost > 3) E('Choose a Hire with a cost of 3 or less');
          pay(s, p, { cost: 1 });
          f.c.used = true;
          sendToCamp(s, t.c, s.cur);
          L(
            s,
            f.c.cn +
              ' ability: ' +
              t.c.name +
              " goes to its owner's Camp; it returns at the start of your next turn"
          );
          break;
        }
        if (f.c.fx === 'ward') {
          const back = !!f.c.flipped && f.z === 'bg';
          if (!a.target) E('Choose a Rested opposing Hire');
          const t = find(s, a.target);
          if (t.pi === s.cur || t.z !== 'bg' || t.c.type !== 'hire')
            E('Target an opposing Hire in their Battleground');
          if (!t.c.rested) E('The chosen Hire must be Rested');
          pay(s, p, { cost: 1 });
          f.c.used = true;
          t.c.nd = true;
          if (back) t.c.bonus = (t.c.bonus || 0) - 100;
          L(
            s,
            f.c.cn +
              ' ability: ' +
              t.c.name +
              ' deals no combat damage this turn' +
              (back ? ' and gets -100 Strength until end of turn' : '')
          );
          break;
        }
        const t = find(s, a.target);
        if (t.pi !== s.cur || t.z !== 'bg' || t.c.type !== 'hire')
          E('Target one of your Hires in your Battleground');
        const n = f.c.flipped ? f.c.b2 : f.c.b1;
        pay(s, p, { cost: 1 });
        f.c.used = true;
        t.c.bonus = (t.c.bonus || 0) + n;
        L(s, f.c.cn + ' ability: ' + t.c.name + ' +' + n + ' Strength until end of turn');
        emit(s, 'strength', { src: f.c.id, tgt: t.c.id, pi: s.cur, n });
        break;
      }
      case 'descend': {
        main();
        const f = p.capz[0];
        if (!f) E('No Captain in the Captain zone');
        if (p.locked) E('Captain can no longer Descend (it has left the field)');
        pay(s, p, { cost: f.dc });
        p.capz.splice(0, 1);
        Object.assign(f, {
          flipped: true,
          type: 'hire',
          name: f.cn + ' (Descended)',
          used: false /* the flipped side is a new card: its once-per-turn ability is ready even if the front side used its own this turn */,
          rested: false,
          dmg: 0,
          dr: 0,
          att: false,
          rec: f.rush === false ? s.turn : -1,
        });
        p.bg.push(f);
        L(
          s,
          f.cn +
            ' Descends (tapped ' +
            f.dc +
            ' Crystals) into the Battleground' +
            (f.rush === false ? '; summoning sickness applies' : '; it can attack this turn')
        );
        break;
      }
      case 'mulligan':
        mulligan(s, a);
        break;
      case 'concede': {
        // a.pi gives up: the other player wins at once (allowed at any time, even inside an Effect Window)
        if (a.pi !== 0 && a.pi !== 1) E('Pick which player concedes');
        s.winner = 1 - a.pi;
        s.conceded = a.pi;
        L(
          s,
          '*** ' + s.players[a.pi].name + ' concedes. ' + s.players[s.winner].name + ' wins ***'
        );
        Object.assign(s.fx, {
          win: null,
          ask: null,
          pend: null,
          stack: [],
          trig: [],
          placing: null,
          next: null,
        });
        s.pending = null;
        break;
      }
      case 'lock':
        s.players[a.pi].locked = !s.players[a.pi].locked;
        L(s, 'manual: Descend lock toggled for ' + s.players[a.pi].name);
        break;
      case 'adj': {
        const q = s.players[a.pi],
          [k, k2] = a.key.split('.');
        if (k2) q[k][k2] = Math.max(0, q[k][k2] + a.d);
        else q[k] = Math.max(0, q[k] + a.d);
        L(s, 'manual edit ' + a.key + ' ' + (a.d > 0 ? '+' : '') + a.d + ' for ' + q.name);
        break;
      }
      case 'card': {
        const f = find(s, a.id);
        f.c[a.k] = a.v;
        L(s, 'manual edit ' + f.c.name + ' ' + a.k + '=' + a.v);
        if (a.k === 'dmg' && f.z === 'bg' && a.v >= st(f.c)) destroy(s, a.id);
        break;
      }
      case 'move': {
        const f0 = find(s, a.id);
        if (f0.c.cap && f0.z === 'bg' && a.zone !== 'bg') {
          destroy(s, a.id);
          break;
        }
        const f = remove(s, a.id);
        s.players[f.c.o][a.zone].push(f.c);
        L(s, 'manual move ' + f.c.name + ' -> ' + a.zone);
        break;
      }
      case 'cfg':
        s.cfg[a.k] = a.v;
        L(s, 'config ' + a.k + ' updated');
        break;
      case 'phase':
        s.phase = a.v;
        break;
      default:
        E('Unknown action ' + a.t);
    }
    settle(s);
    return s;
  }
  /* ===== 6. AI ===== */
  /* Who must act now: effect choice / window priority holder, else the defender when a block is pending, else the turn player. */
  // Whose move is it? The player who must answer a prompt or holds window priority,
  // otherwise the defender when a block is pending, otherwise the current player.
  // The computer's opening-hand choice: keep it if it has at least two Hires that cost 3 or less, otherwise mulligan.
  function aiMulligan(s, seat) {
    const cheap = s.players[seat].hand.filter(c => c.type === 'hire' && c.cost <= 3).length;
    return {
      t: 'mulligan',
      pi: seat,
      take: cheap < 2,
      seed: Math.floor(Math.random() * 4294967296),
    };
  }
  const actor = s =>
    s.fx.ask ? s.fx.ask.pi : s.fx.win ? s.fx.win.pi : s.pending ? 1 - s.cur : s.cur;
  /* AI inside the effects system: orders its own triggers by emission order, picks the strongest enemy / ally target, and passes. (It does not yet ACTIVATE abilities: card AI comes with the cards.) */
  /* Heal rule for the AI (any effect that restores its own Destination). Returns null when the effect does not heal it,
     otherwise whether to use it. A breached (0) Destination is worth leaving breached unless the heal is big enough to hold:
     the next attack that gets through scores and restores it to full, but a partial heal makes the opponent score a
     breach AND then a follow-up before it refills. So from 0 a heal must reach full, or exceed every attacker's power. */
  function healVerdict(s, seat, effects, ev) {
    const d = s.players[seat].dest,
      op = s.players[1 - seat];
    let after = d.cur,
      heals = false;
    for (const e of effects || []) {
      if (e.who && e.who !== 'you' && e.who !== 'self') continue;
      if (e.op === 'recover') {
        heals = true;
        after = d.max;
      } else if (e.op === 'destination') {
        let n = e.n === 'ev' ? (ev && ev.n) || 0 : e.n || 0;
        if (e.per)
          n *= cardsBy(s, seat, null, e.per).length; /* Stratos Castle: n for each matching card */
        if (n > 0) {
          heals = true;
          after = Math.min(d.max, after + n);
        }
      }
    }
    if (!heals) return null;
    if (after <= d.cur) return false; /* already full: using it only wastes its cost */
    if (d.cur > 0 || after >= d.max) return true;
    const oc = [...op.capz, ...op.bg].find(c => c.cap),
      boost = oc && oc.fx === 'boost' ? Math.max(oc.b1 || 0, oc.b2 || 0) : 0,
      threat = Math.max(0, ...op.bg.filter(c => c.type === 'hire').map(c => pw(c))) + boost;
    return after > threat;
  }
  function fxAI(s, seat) {
    const fx = s.fx;
    if (fx.ask) {
      const k = fx.ask;
      if (k.pi !== seat) return null;
      if (k.k === 'order') return { t: 'fxOrder', ids: k.items.map(i => i.tid) };
      if (k.k === 'mode') {
        /* Pelagos: "switch this card to active mode" only matters when the card is Rested; otherwise filter (draw 1, discard 1) */
        const f = tryFind(s, s.fx.placing.q.find(z => z.tid === k.tid).src);
        return { t: 'fxMode', i: f && f.c.rested && k.modes.length > 1 ? 1 : 0 };
      }
      if (k.k === 'discard') {
        const h = k.legal
          .map(id => s.players[seat].hand.find(c => c.id === id))
          .filter(Boolean)
          .sort(
            (a, b) =>
              (a.type === 'hire' ? 0 : 1) - (b.type === 'hire' ? 0 : 1) ||
              (a.str || 0) - (b.str || 0) ||
              a.cost - b.cost
          );
        return { t: 'fxTarget', id: h[0].id };
      }
      if (k.k === 'confirm') {
        const t = fx.placing && fx.placing.q.find(q => q.tid === k.tid),
          f = t && tryFind(s, t.src),
          ab = f && abilities(f.c).find(x => x.id === t.ab),
          me = s.players[seat],
          op = s.players[1 - seat];
        const hv = ab && healVerdict(s, seat, ab.effect, t && t.ev);
        if (hv !== null && hv !== undefined) return { t: 'fxConfirm', yes: hv };
        if (
          ab &&
          (ab.effect || []).some(e => e.op === 'rest' || e.op === 'camp') &&
          !op.bg.some(
            c =>
              c.type === 'hire' &&
              !c.cap &&
              !c.rested &&
              c.cost <= ((((ab.targets || {}).t1 || {}).cost || {}).max || 99)
          )
        )
          return { t: 'fxConfirm', yes: false }; /* nothing Active to Rest */
        const sp = ab && Object.values(ab.targets || {}).find(z => z.zone === 'dest');
        if (sp && !(me.dest.cur === 0 || op.dest.cur > 0)) return { t: 'fxConfirm', yes: false };
        return { t: 'fxConfirm', yes: true };
      }
      const ls = k.legal
        .map(id => tryFind(s, id))
        .filter(Boolean)
        .sort((a, b) => st(b.c) - st(a.c));
      const mine = ls.filter(f => f.pi === seat);
      const t = fx.placing && fx.placing.q.find(q => q.tid === k.tid),
        ab = t && abilities(tryFind(s, t.src).c).find(x => x.id === t.ab),
        sp = ab && ab.targets[k.slot];
      if (sp && sp.zone === 'dest') {
        const me = s.players[seat],
          op = s.players[1 - seat],
          own = ls.find(f => f.pi === seat),
          opp = ls.find(f => f.pi !== seat);
        if (own && me.dest.cur === 0)
          return { t: 'fxTarget', id: own.c.id }; /* damage heals our own breached Destination */
        if (opp && op.dest.cur > 0)
          return {
            t: 'fxTarget',
            id: opp.c.id,
          }; /* chip theirs (never one already breached: that would heal it) */
      }
      /* Renshar: the Hire that comes in is Active (only Rested Hires can be attacked), so bring in the strongest one from the Camp */
      if (ab && ab.id === 'renshar') {
        const best = ls.slice().sort((a, b) => b.c.cost - a.c.cost || st(b.c) - st(a.c))[0];
        if (best) return { t: 'fxTarget', id: best.c.id };
      }
      const neg = ab && (ab.effect || []).find(e => e.op === 'strength' && e.n < 0);
      if (neg && sp && sp.owner === 'opp') {
        const en = ls.filter(f => f.pi !== seat),
          kill = en
            .filter(f => f.c.dmg > 0 && f.c.dmg >= st(f.c) + neg.n)
            .sort((a, b) => st(b.c) - st(a.c))[0];
        if (kill) return { t: 'fxTarget', id: kill.c.id };
      }
      const boost = ab && (ab.effect || []).some(e => e.op === 'strength' && e.n > 0);
      /* Trick (feature 'houndPump'): a +Strength boost aimed at one of our Hires goes to an unused Charhound when an opposing Hire with 700 or less Strength exists, because the boost then also destroys that Hire */
      if (
        boost &&
        sp &&
        sp.owner === 'you' &&
        AIX.legacy !== seat &&
        !AIX.off.has('houndPump') &&
        !AIX.off.has('houndPump:' + seat) &&
        s.players[1 - seat].bg.some(c => c.type === 'hire' && !c.cap && st(c) <= 700)
      ) {
        const hd = mine.find(
          f =>
            !(f.c.ul && f.c.ul.charhound === s.turn) &&
            abilities(f.c).some(a => a.id === 'charhound' && a.kind === 'triggered')
        );
        if (hd) return { t: 'fxTarget', id: hd.c.id };
      }
      /* Rest effect aimed at an opposing Hire: a Rested one gains nothing, so take the strongest Active one (an Active Blocker first, since resting it opens the Destination) */
      const rst = ab && (ab.effect || []).some(e => e.op === 'rest' || e.op === 'camp');
      if (rst && sp && sp.owner === 'opp') {
        const en = ls
          .filter(f => f.pi !== seat && !f.c.rested)
          .sort(
            (a, b) =>
              (hasKw(b.c, 'blocker') ? 1 : 0) - (hasKw(a.c, 'blocker') ? 1 : 0) || st(b.c) - st(a.c)
          );
        if (en.length) return { t: 'fxTarget', id: en[0].c.id };
      }
      const act = mine.filter(f => !f.c.rested),
        pick =
          (sp && sp.owner === 'opp'
            ? ls.filter(f => f.pi !== seat)
            : sp && sp.owner === 'you'
              ? boost && act.length
                ? act
                : mine
              : ls)[0] || ls[0];
      return { t: 'fxTarget', id: pick.c.id };
    }
    if (fx.win && fx.win.pi === seat)
      return (
        aiRedirect(s, seat) ||
        aiCounter(s, seat) ||
        aiSimeon(s, seat) ||
        aiSwift(s, seat) || { t: 'fxPass' }
      );
    return null;
  }
  /* AI use of Defend the Weak (a redirect Counter Attack). Hire attack: switch when the other Rested Hire is a clearly better matchup (it kills the attacker or survives while the first target would die). Destination attack with no free Blocker: sacrifice-protect when a Rested Hire survives or trades well, or when the Destination would be breached. */
  function aiRedirect(s, seat) {
    const fx = s.fx,
      w = fx.win,
      af = w && w.after;
    if (!af || fx.stack.length || fx.ask || !atkOpen(s, seat)) return null;
    const fa = tryFind(s, af.id);
    if (!fa || fa.z !== 'bg') return null;
    const me = s.players[seat],
      hvv = c => 4 * (c.cost || 0),
      A = fa.c,
      ap = pw(A);
    for (const r of legalResp(s, seat)) {
      const f = tryFind(s, r.id),
        ab = f && abilities(f.c).find(x => x.id === r.ab);
      if (!ab || ab.timing !== 'counter' || !(ab.effect || []).some(q => q.op === 'redirect'))
        continue;
      const outcome = T => {
        const tDies = ap - (T.armor || 0) >= st(T) - T.dmg,
          aDies = !s.cfg.atkSafe && (T.nd ? 0 : pw(T)) >= st(A) - A.dmg;
        return (aDies ? hvv(A) : 0) - (tDies ? hvv(T) : 0);
      };
      const cands = me.bg.filter(
        c => c.type === 'hire' && !c.cap && c.rested && c.id !== af.target
      );
      let best = null;
      for (const c of cands) {
        const v = outcome(c);
        if (!best || v > best.v) best = { c, v };
      }
      if (!best) continue;
      let go = false;
      if (af.k === 'attackHire') {
        const cur = tryFind(s, af.target);
        go = !!cur && best.v > outcome(cur.c) + 1e-9 && best.v >= 0;
      } else if (!blockers(me).length) {
        const breach = me.dest.cur - ap <= 0;
        go = best.v >= -(ap / 200 + (breach ? 10 : 0));
      }
      if (go) return { t: 'activate', id: r.id, ab: r.ab, targets: { t1: best.c.id } };
    }
    return null;
  }
  /* AI use of a [Counter Attack] card, only right after an attack is declared. Hire attack: only when the extra Strength makes the defending Hire destroy an attacker it would not otherwise destroy. Destination attack (when it has no Blocker to use for free): only when the extra Strength stops a breach, or cancels a follow-up hit. */
  function aiCounter(s, seat) {
    const fx = s.fx,
      w = fx.win,
      af = w && w.after;
    if (!af || fx.stack.length || fx.ask) return null;
    const D = defCard(s, seat);
    if (!D) return null;
    const X = tryFind(s, af.id);
    if (!X || X.z !== 'bg') return null;
    for (const r of legalResp(s, seat)) {
      const f = tryFind(s, r.id),
        ab = f && abilities(f.c).find(x => x.id === r.ab);
      if (!ab || ab.timing !== 'counter') continue;
      const e = (ab.effect || []).find(q => q.op === 'strength' && q.n > 0 && q.to === 'defender');
      if (!e) continue;
      const go = { t: 'activate', id: r.id, ab: r.ab, targets: {} };
      if (af.k === 'attackHire') {
        if (s.cfg.atkSafe) return null;
        const kills = b => b - (X.c.armor || 0) >= st(X.c) - X.c.dmg;
        if (kills(D.c.nd ? 0 : st(D.c))) return null;
        if (kills(st(D.c) + e.n)) return go;
      }
    }
    return null;
  }
  /* AI use of Simeon (a Swift rest + draw), in a battle window.
     Own turn: use it whenever there is an Active opposing Hire to rest (a Blocker first, then the strongest), for the draw.
     Opponent's turn (defence): no draw, and the cost exposes one of its cost-2 Hires, so it only pays when it stops an attack: it rests an Active opposing Hire that could still attack this turn (strongest first), and only if that leaves no other attacker, or the Hire it stops is worth at least twice what it rests. A rested enemy Hire also cannot block on the AI's next turn. */
  function aiSimeon(s, seat) {
    const fx = s.fx,
      af = fx.win && fx.win.after;
    if (!af || fx.stack.length || fx.ask) return null;
    const mine = seat === s.cur,
      canA = c => {
        try {
          canAtk(s, c);
          return true;
        } catch (e) {
          return false;
        }
      };
    for (const r of legalResp(s, seat)) {
      if (r.ab !== 'simeon') continue;
      const f = tryFind(s, r.id),
        ab = f && abilities(f.c).find(x => x.id === 'simeon');
      if (!ab) continue;
      const c1 = legalIds(s, seat, r.id, ab.targets.t1, {})
        .filter(id => id !== af.id)
        .map(id => tryFind(s, id))
        .sort((a, b) => st(a.c) - st(b.c))[0];
      if (!c1) continue;
      const cand = legalIds(s, seat, r.id, ab.targets.t2, { t1: c1.c.id })
        .map(id => tryFind(s, id))
        .filter(h => !h.c.rested);
      const score = h =>
        (hasKw(h.c, 'blocker') && mine ? 1000 : 0) + st(h.c) + (canA(h.c) ? 500 : 0);
      let pool = cand;
      if (!mine) {
        pool = cand.filter(h => canA(h.c));
        if (!pool.length) continue;
        const best = pool.slice().sort((a, b) => st(b.c) - st(a.c))[0];
        if (pool.length > 1 && st(best.c) < 2 * st(c1.c)) continue;
      }
      const v = pool.slice().sort((a, b) => score(b) - score(a))[0];
      if (!v) continue;
      return { t: 'activate', id: r.id, ab: r.ab, targets: { t1: c1.c.id, t2: v.c.id } };
    }
    return null;
  }
  /* AI use of a Swift +Strength ability (Lava Bat): only in the window after a Hire-vs-Hire attack is declared, and only when the boost flips the combat in the AI's favour (it kills when it would not, or survives when it would not). Resting the source exposes it, so it is never used for nothing. */
  function aiSwift(s, seat) {
    const fx = s.fx,
      w = fx.win,
      af = w && w.after;
    if (!af || af.k !== 'attackHire' || fx.stack.length || fx.ask) return null;
    const fa = tryFind(s, af.id),
      ft = tryFind(s, af.target);
    if (!fa || !ft || fa.z !== 'bg' || ft.z !== 'bg') return null;
    const mineA = fa.pi === seat,
      val = (ba, bt) => {
        const a = st(fa.c) + ba,
          t = ft.c.nd ? 0 : st(ft.c) + bt,
          kT = a - (ft.c.armor || 0) >= st(ft.c) + bt - ft.c.dmg,
          kA = !s.cfg.atkSafe && t - (fa.c.armor || 0) >= st(fa.c) + ba - fa.c.dmg,
          v = (kT ? 1 : 0) - (kA ? 1 : 0);
        return mineA ? v : -v;
      },
      v0 = val(0, 0);
    let best = null,
      bv = v0;
    for (const r of legalResp(s, seat)) {
      const f = tryFind(s, r.id),
        ab = f && abilities(f.c).find(x => x.id === r.ab);
      if (
        !ab ||
        ab.effect.length !== 1 ||
        ab.effect[0].op !== 'strength' ||
        !(ab.effect[0].n > 0) ||
        ab.effect[0].to !== 't1'
      )
        continue;
      const lg = legalIds(s, seat, r.id, ab.targets.t1, {});
      for (const tid of [fa.c.id, ft.c.id]) {
        if (!lg.includes(tid) || tid === r.id) continue;
        const n = ab.effect[0].n,
          v = val(tid === fa.c.id ? n : 0, tid === ft.c.id ? n : 0);
        if (v > bv) {
          bv = v;
          best = { t: 'activate', id: r.id, ab: r.ab, targets: { t1: tid } };
        }
      }
    }
    return best;
  }
  /* Simple heuristic AI: next action for `seat`, or null if it is not that seat's move. */
  /* Battleground cap helpers: the Hire to give up (weakest, not the Captain) and whether recruiting a card is worth it */
  function capFull(s, seat) {
    const T = s.cfg,
      p = s.players[seat];
    return T.bgCap > 0 && p.bg.filter(h => h.type === 'hire').length >= T.bgCap;
  }
  function capDrop(s, seat) {
    return s.players[seat].bg
      .filter(h => h.type === 'hire' && !h.cap)
      .sort((a, b) => st(a) - st(b) || a.cost - b.cost)[0];
  }
  function recAct(s, seat, id) {
    const a = { t: 'recruit', id };
    if (capFull(s, seat)) {
      const d = capDrop(s, seat);
      if (d) a.drop = d.id;
    }
    return a;
  }
  function recOK(s, seat, c) {
    if (!capFull(s, seat)) return true;
    const d = capDrop(s, seat);
    return !!d && c.str > st(d);
  }
  /* AI feature switches for A/B testing: AIX.legacy = a seat that plays with none of the newer reasoning; AIX.off = feature names disabled for everyone, or 'name:seat' for one seat only */
  const AIX = { legacy: -1, off: new Set() },
    CTRL = { kill: 14, risk: 0 };
  /* AI use of Stratos Castle (ST02-017, [Main] rest it: recover 100 damage per rested card on the opponent's field). Resting it costs nothing (a Camp card readies at the start of the AI's turn), so it is used at once, while the count is at its highest (the AI's own removal would lower it), whenever the shared heal check (healVerdict) says the heal is worth it: any heal above 0, but from a breached Destination (0) only a heal that reaches full or beats every attacker's power (a smaller one gives the opponent an extra scoring hit). */
  function aiHeal(s, seat) {
    const me = s.players[seat];
    if (me.dest.cur >= me.dest.max) return null;
    for (const cc of me.camp.filter(c => c.no === 'ST02-017')) {
      const ab = abilities(cc).find(a => a.id === 'scastle');
      if (cc.rested || !ab) continue;
      /* the same heal check as every other heal (healVerdict): above 0 any heal is worth it, from 0 only if it reaches full or beats every attacker's power */
      if (healVerdict(s, seat, ab.effect, null) !== true) continue;
      return { t: 'activate', id: cc.id, ab: ab.id, targets: {} };
    }
    return null;
  }
  /* AI use of Tricky Current (ST03-014): bring the best Hire that is parked in my Camp (not one that is already on its way back by itself) into the Battleground when it costs at least what the card does. Moving a Hire into the Camp is never done by the AI (it would stay there). */
  function aiCurrent(s, seat, crystals) {
    const me = s.players[seat];
    const cur = me.hand.find(c => c.no === 'ST03-014' && c.cost <= crystals);
    if (!cur) return null;
    const ab = abilities(cur).find(a => a.id === 'play');
    const ids =
      ab && ab.targets && ab.targets.t1 ? legalIds(s, seat, cur.id, ab.targets.t1, {}) : [];
    const pick = me.camp
      .filter(
        c =>
          c.type === 'hire' &&
          !c.cap &&
          c.ret === undefined &&
          ids.includes(c.id) &&
          c.cost >= cur.cost
      )
      .sort((a, b) => b.cost - a.cost || st(b) - st(a))[0];
    return pick ? { t: 'activate', id: cur.id, ab: 'play', targets: { t1: pick.id } } : null;
  }
  /* AI use of Revitalization (ST02-014, a Swift action: switch 1 of your cost-2 Hires to active; it cannot attack this turn). It is fuel: Skyfall Dragon and Simeon pay by resting an ACTIVE cost-2 Hire, so it is played in the AI's own Main phase only when it has a Rested cost-2 Hire, no Active cost-2 Hire, and a card that is waiting for such a payer: a Dragon that is Active and can attack, or Simeon on the field. Readying a Hire that was Rested anyway costs nothing in attacks, because it could not have attacked. */
  function aiWind(s, seat, crystals) {
    const me = s.players[seat];
    const wind = me.hand.find(c => c.no === 'ST02-014' && c.cost <= crystals);
    if (!wind) return null;
    const two = me.bg.filter(c => c.type === 'hire' && !c.cap && c.cost === 2);
    if (!two.some(c => c.rested) || two.some(c => !c.rested)) return null;
    const needs = me.bg.some(c =>
      abilities(c).some(
        a =>
          (a.cost || []).some(k => k.op === 'restTarget') &&
          a.targets &&
          a.targets.t1 &&
          a.targets.t1.cost &&
          a.targets.t1.cost.min === 2 &&
          a.targets.t1.cost.max === 2 &&
          (a.kind === 'activated' ||
            (!c.rested &&
              s.players[1 - seat].bg.some(h => h.type === 'hire' && !h.cap && h.rested) &&
              (() => {
                try {
                  canAtk(s, c);
                  return true;
                } catch (e) {
                  return false;
                }
              })()))
      )
    );
    if (!needs) return null;
    const ab = abilities(wind).find(a => a.id === 'play');
    const ids =
      ab && ab.targets && ab.targets.t1 ? legalIds(s, seat, wind.id, ab.targets.t1, {}) : [];
    const pick = two.filter(c => ids.includes(c.id)).sort((a, b) => st(b) - st(a))[0];
    return pick ? { t: 'activate', id: wind.id, ab: 'play', targets: { t1: pick.id } } : null;
  }
  /* VALUE TRADING. A removal card should trade evenly: a cost-4 spell does not belong on a cost-1 Hire. This is the price (in the AI's points: 4 per cost) of
     spending `ac` on the Hires `ts` when that is a bad trade: what the card cost minus what the targets cost, never below 0. It is waived when a target is a
     real threat right now (it is strong enough to breach my Destination, my Destination is already at 0 so any hit scores, or the opponent is within 10
     Treasure of winning): then the flat price of spending a card is waived too. Spending removal on small things only because the Mana is there is how a deck runs out of answers for the big ones. */
  function removalTax(s, seat, ac, ts) {
    const me = s.players[seat],
      op = s.players[1 - seat],
      T = s.cfg,
      hv = c => 4 * (c.cost || 0);
    const near = op.treasure >= T.threshold - 10,
      threat = t => !t.cap && (me.dest.cur === 0 || near || st(t) >= me.dest.cur);
    if (ts.some(threat)) return -6; // cancels the flat 6 charged for spending a card: a real threat is answered at once
    return (
      Math.max(0, hv(ac) - ts.reduce((a, t) => a + hv(t), 0)) *
      (T.aiTrade === undefined ? 1 : T.aiTrade)
    );
  }
  /* the removal tax of one candidate action (0 if it is not a removal spell from the hand) */
  function actionTax(s, seat, a) {
    if (!a || (a.t !== 'activate' && a.t !== 'action')) return 0;
    const me = s.players[seat],
      ac = me.hand.find(c => c.id === a.id && c.type === 'action');
    if (!ac) return 0;
    const ids = a.targets ? Object.values(a.targets) : a.target ? [a.target] : [],
      ts = ids
        .map(id => tryFind(s, id))
        .filter(f => f && f.c && f.c.type === 'hire')
        .map(f => f.c)
        .filter(c => s.players[1 - seat].bg.some(q => q.id === c.id));
    return ts.length ? removalTax(s, seat, ac, ts) : 0;
  }
  function aiH(s, seat, o) {
    if (s.winner !== null) return null;
    if (s.fx.ask || s.fx.win) return fxAI(s, seat);
    const me = s.players[seat],
      op = s.players[1 - seat],
      T = s.cfg,
      byStr = (a, b) => st(b) - st(a);
    if (s.pending) {
      if (s.cur === seat) return null;
      const at = find(s, s.pending.att).c,
        bl = blockers(me).sort((a, b) => a.str - b.str);
      if (s.pending.target) {
        /* a Hire is attacked: block when a Blocker survives and the target would die, or the Blocker would kill the attacker */ const T0 =
            tryFind(s, s.pending.target),
          tc = T0 && T0.c,
          bb1 = c =>
            abilities(c).some(
              a =>
                a.kind === 'triggered' &&
                a.on === 'block' &&
                (a.effect || []).some(e => e.op === 'strength' && e.n > 0)
            )
              ? 100
              : 0;
        const dies = !!tc && pw(at) - (tc.armor || 0) >= st(tc) - tc.dmg,
          sv1 = bl.find(c => st(c) + bb1(c) - c.dmg > pw(at)),
          kil = bl.find(c => c.str >= st(at) - at.dmg && st(c) + bb1(c) - c.dmg > pw(at));
        if (kil) return { t: 'block', blocker: kil.id };
        if (dies && sv1) return { t: 'block', blocker: sv1.id };
        return { t: 'decline' };
      }
      const bb = c =>
        abilities(c).some(
          a =>
            a.kind === 'triggered' &&
            a.on === 'block' &&
            (a.effect || []).some(e => e.op === 'strength' && e.n > 0)
        )
          ? 100
          : 0; /* an On Block +Strength counts toward surviving the block */
      const sv = bl.find(c => st(c) + bb(c) > st(at));
      if (sv) return { t: 'block', blocker: sv.id };
      return op.treasure + at.tp >= T.threshold || me.dest.cur === 0 || st(at) >= me.dest.cur
        ? { t: 'block', blocker: bl[0].id }
        : { t: 'decline' };
    }
    if (s.cur !== seat) return null;
    if (s.phase === 'draw') return { t: 'beginMain' };
    const act = () => availCry(me),
      nx = f => AIX.legacy !== seat && !AIX.off.has(f) && !AIX.off.has(f + ':' + seat);
    const cp = [...me.capz, ...me.bg].find(c => c.cap),
      cir = !!cp && cp.fx === 'ward',
      n2 = [...me.hand, ...me.bg].filter(c => c.type === 'hire' && c.cost === 2).length;
    if (!me.charged && me.hand.length) {
      const h = me.hand.filter(c => c.type === 'hire').sort((a, b) => a.str - b.str);
      if (h.length > 1 || me.keep.length < 3) {
        return { t: 'charge', id: (h[0] || me.hand[0]).id };
      }
    }
    if (cp && cp.type === 'cap' && !me.locked && act() >= cp.dc) return { t: 'descend' };
    {
      const wd = aiWind(s, seat, act());
      if (wd) return wd;
      const tc = aiCurrent(s, seat, act());
      if (tc) return tc;
    }
    if (nx('castle') && !(o && o.noTrick)) {
      const hl = aiHeal(s, seat);
      if (hl) return hl;
    }
    /* ---- evaluation: score a whole attack plan for this turn (units: 10 = 1 TP) ---- */
    const hv = c => 4 * (c.cost || 0),
      VB = 20,
      VF = 5,
      W = 10,
      /* Board control (feature 'ctrl'): removing an opposing Hire is worth more than chipping a Destination, and exposing Rested Hires to a counter-attack costs more, so the AI clears the board first and scores when it is safe */
      KW = nx('ctrl') ? CTRL.kill : 8,
      RW = nx('ctrl') ? CTRL.risk : 1;
    const perms = a =>
      a.length < 2
        ? [a]
        : a.flatMap((x, i) => perms(a.filter((_, j) => j !== i)).map(p => [x, ...p]));
    const knap = (l, cap) => {
      let b = { sum: 0, pick: [] };
      for (let m = 1; m < 1 << l.length; m++) {
        const p = l.filter((_, i) => (m >> i) & 1),
          sm = p.reduce((q, c) => q + c.cost, 0);
        if (sm <= cap && (sm > b.sum || (sm === b.sum && p.length < b.pick.length)))
          b = { sum: sm, pick: p };
      }
      return b;
    };
    const boostOk = !!cp && cp.fx === 'boost' && !cp.used && act() >= 1;
    /* Smart AI "hold up the guard": a Hire whose ability answers a breach of our Destination by Resting itself (Laval Captain) stays Active instead of attacking, when the opponent's Hires could take our Destination to 0 next turn. Holding one is enough. */
    const guardCard =
      (o ? o.guard : nx('guard')) &&
      me.dest.cur > 0 &&
      op.bg.filter(h => h.type === 'hire').reduce((q, h) => q + st(h), 0) >= me.dest.cur
        ? me.bg
            .filter(
              c =>
                c.type === 'hire' &&
                !c.rested &&
                abilities(c).some(
                  a =>
                    a.kind === 'triggered' &&
                    a.on === 'breach' &&
                    a.who === 'ally' &&
                    (a.cost || []).some(k => k.op === 'restSelf') &&
                    !(c.ul && c.ul[a.id] === s.turn)
                )
            )
            .sort((a, b) => st(a) - st(b))[0]
        : null;
    function plan(sx, bo) {
      const m = sx.players[seat],
        o = sx.players[1 - seat],
        M = o.dest.max,
        Vd = D => (D === 0 ? VF : VB * (1 - D / M));
      const canA = c =>
        c.type === 'hire' &&
        !c.rested &&
        !(T.oneAttack && c.att) &&
        c.na !== sx.turn &&
        (!T.summoningSickness || c.rec < sx.turn) &&
        !(guardCard && c.id === guardCard.id);
      const bl = blockers(o),
        bb0 = b =>
          abilities(b).some(
            a =>
              a.kind === 'triggered' &&
              a.on === 'block' &&
              (a.effect || []).some(e => e.op === 'strength' && e.n > 0)
          )
            ? 100
            : 0,
        okA = c => bl.every(b => st(b) + bb0(b) <= st(c));
      const oc = [...o.capz, ...o.bg].find(c => c.cap),
        rush =
          oc && oc.type === 'cap' && oc.rush !== false && !o.locked && o.keep.length >= oc.dc
            ? oc.str
            : 0,
        bo2 = oc && oc.fx === 'boost' ? Math.max(oc.b1, oc.b2) : 0;
      const thrOf = ex => {
        const a = o.bg.filter(c => c.type === 'hire' && !ex.includes(c.id)).map(st);
        if (rush) a.push(rush);
        a.sort((x, y) => x - y);
        if (a.length && bo2) a[a.length - 1] += bo2;
        return a;
      };
      const riskOf = (ex, thr) => {
        const u = thr.map(() => false);
        let r = 0;
        [...ex]
          .sort((x, y) => hv(y) - hv(x))
          .forEach(h => {
            const i = thr.findIndex(
              (a, k) => !u[k] && (T.atkSafe && !T.aiBlind ? a >= st(h) : a > st(h))
            );
            if (i >= 0) {
              u[i] = true;
              r += hv(h);
            }
          });
        return r;
      };
      const R0 = m.bg.filter(canA),
        asc = [...R0].sort((x, y) => st(x) - st(y)),
        tg = o.bg.filter(c => c.type === 'hire' && c.rested).sort((x, y) => hv(y) - hv(x));
      /* Hire attacks: damage counts [Permanent] bonuses (pw, Laval Sword); an Active opposing Blocker that would survive the attacker (or kill it) will block and wreck the attack, so that pairing is skipped (removing the Blocker first is planned by the action loop); a losing trade is taken only when the target costs clearly more than the attacker */
      /* Charhound: a boost aimed at it is also a kill of the best opposing Hire with 700 or less Strength (once per turn) */
      const smallKill = Math.max(
          0,
          ...o.bg.filter(t => t.type === 'hire' && !t.cap && st(t) <= 700).map(t => KW * hv(t))
        ),
        trigV = id => {
          if (!id || !smallKill) return 0;
          const c = m.bg.find(x => x.id === id);
          return c &&
            abilities(c).some(a => a.id === 'charhound' && a.kind === 'triggered') &&
            !(c.ul && c.ul.charhound === s.turn)
            ? smallKill
            : 0;
        };
      const pairs = [],
        used = new Set(),
        NP = nx('pw'),
        pwr = c => (NP ? pw(c) : st(c)),
        blkW = nx('blk') ? bl.filter(b => b.type === 'hire') : [];
      const blocked = (c, t) => blkW.some(b => b.id !== t.id && st(b) > pwr(c)),
        safeOf = (c, t) => c.dr >= 1e6 || t.nd || (T.atkSafe && !T.aiBlind),
        killOf = (c, t) => pwr(c) - (t.armor || 0) >= st(t);
      for (const t of tg) {
        const x = asc.find(c => {
          if (used.has(c.id) || blocked(c, t)) return false;
          /* Armor: it must still kill after the target's armor, and survive after its own */ return (
            killOf(c, t) && (safeOf(c, t) || (t.nd ? 0 : pwr(t)) - (c.armor || 0) < st(c))
          );
        });
        if (x) {
          used.add(x.id);
          pairs.push([x, t]);
        }
      }
      if (nx('trade'))
        for (const t of tg) {
          if (pairs.some(q => q[1].id === t.id)) continue;
          const x = asc.find(
            c => !used.has(c.id) && !blocked(c, t) && killOf(c, t) && hv(t) >= hv(c) + 8
          );
          if (x) {
            used.add(x.id);
            pairs.push([x, t, true]);
          }
        }
      const vars = [[]];
      for (let k = 1; k <= pairs.length; k++) vars.push(pairs.slice(0, k));
      const bAmt = cp ? (cp.flipped ? cp.b2 : cp.b1) : 0,
        baseEx = m.bg.filter(c => c.type === 'hire' && c.rested);
      const tops = [];
      let emptyVal = -1e9;
      const add = (val, mk) => {
        if (tops.length >= 8 && val <= tops[tops.length - 1].val) return;
        const acts = mk(),
          sig = acts.map(x => x.t + (x.id || '') + (x.target || '') + (x.rest || '')).join('|'),
          i = tops.findIndex(t => t.sig === sig);
        if (i >= 0) {
          if (tops[i].val >= val) return;
          tops.splice(i, 1);
        }
        tops.push({ val, acts, sig });
        tops.sort((x, y) => y.val - x.val);
        if (tops.length > 8) tops.pop();
      };
      for (const v of vars) {
        const ids = v.map(p => p[1].id),
          ua = new Set(v.map(p => p[0].id)),
          rem = R0.filter(c => !ua.has(c.id) && okA(c))
            .sort(byStr)
            .slice(0, 5),
          thr = thrOf(ids),
          kv = KW * v.reduce((q, p) => q + hv(p[1]) - (p[2] ? hv(p[0]) : 0), 0),
          ex0 = baseEx.concat(v.map(p => p[0]));
        for (let mask = 0; mask < 1 << rem.length; mask++) {
          const sub = rem.filter((_, i) => (mask >> i) & 1),
            subIds = new Set(sub.map(c => c.id)),
            risk = riskOf(ex0.concat(sub), thr);
          const bat = false
              ? m.bg
                  .filter(
                    c =>
                      c.type === 'hire' &&
                      c.cost === 2 &&
                      !c.rested &&
                      !subIds.has(c.id) &&
                      !ua.has(c.id)
                  )
                  .sort((x, y) => st(x) - st(y))[0]
              : null,
            riskB = bat ? riskOf(ex0.concat(sub, [bat]), thr) : 0;
          const seqs = [];
          for (const p of perms(sub)) {
            seqs.push({ p, rep: false });
            if (bat)
              sub.forEach(x => {
                if (x.cost <= 4) {
                  const i = p.indexOf(x);
                  for (let j = i + 1; j <= p.length; j++)
                    seqs.push({ p: [...p.slice(0, j), x, ...p.slice(j)], rep: true });
                }
              });
          }
          for (const q of seqs)
            for (const bid of bo && sub.length
              ? [null, ...sub.filter(c => !c.cap).map(c => c.id)]
              : [null]) {
              let D = o.dest.cur,
                g = 0,
                n = 0,
                win = false;
              for (const c of q.p) {
                n++;
                const a = (NP ? pw(c) : st(c)) + (c.id === bid ? bAmt : 0);
                if (D > 0) {
                  D = Math.max(0, D - a);
                  if (D === 0) {
                    g += c.tp;
                    if (T.instRecover) D = M;
                  }
                } else {
                  g += c.tp;
                  D = M;
                }
                if (m.treasure + g >= T.threshold) {
                  win = true;
                  break;
                }
              }
              const rk = q.rep ? riskB : risk,
                val = win
                  ? 1e6 - n - (bid ? 1 : 0) - (q.rep ? 0.5 : 0)
                  : (W * g) / ((T.tpScale || 1) * 5) +
                    Vd(D) -
                    RW * rk -
                    (bid ? 3 : 0) -
                    (q.rep ? 0.5 : 0) +
                    kv +
                    trigV(bid);
              if (!v.length && !sub.length && !bid) emptyVal = val;
              add(val, () => {
                const a = v.map(z => ({ t: 'attack', id: z[0].id, target: z[1].id }));
                if (bid) a.push({ t: 'capAbility', id: cp.id, target: bid });
                const seen = new Set();
                q.p.slice(0, n).forEach(c => {
                  if (seen.has(c.id))
                    a.push({ t: 'capAbility', id: cp.id, rest: bat.id, target: c.id });
                  seen.add(c.id);
                  a.push({ t: 'attackDest', id: c.id });
                });
                return a;
              });
            }
        }
      }
      return { val: tops[0].val, acts: tops[0].acts, tops, emptyVal };
    }
    if (o && o.skip) {
      let hs = me.hand.filter(c => c.type === 'hire' && c.cost <= act() && recOK(s, seat, c));
      const kp = knap(hs, act());
      if (kp.pick.length)
        return recAct(s, seat, [...kp.pick].sort((a, b) => b.cost - a.cost)[0].id);
      return { t: 'end' };
    }
    const B = plan(s, boostOk);
    let pick = { val: B.val, a: B.acts[0] };
    const opts = B.tops.map(t => ({ v: t.val, acts: t.acts }));
    /* Ciradyn: 1 Crystal makes a Rested enemy Hire deal no combat damage this turn (Descended: also -100 Strength), so it can be attacked for free */
    if (cir && !cp.used && act() >= 1) {
      const back = cp.flipped && cp.type === 'hire';
      for (const t of op.bg.filter(c => c.type === 'hire' && !c.cap && c.rested)) {
        const sx = clone(s),
          tc = find(sx, t.id).c;
        tc.nd = true;
        if (back) tc.bonus = (tc.bonus || 0) - 100;
        const v = plan(sx, false).val - 1,
          ac1 = { t: 'capAbility', id: cp.id, target: t.id };
        opts.push({ v, acts: [ac1] });
        if (v > pick.val + 1e-9) pick = { val: v, a: ac1 };
      }
    }
    /* Equipment (Laval Sword): equipping is judged by re-planning the attack with the bonus on that Hire; playing it to the Camp is an investment made only when no Hire recruit is lost for it */
    if (nx('equip')) {
      const red = me.bg.filter(c => c.type === 'hire' && !c.cap && c.col === 'red').sort(byStr),
        hh = me.hand.filter(c => c.type === 'hire'),
        eqC = me.camp.find(c => c.type === 'equipment' && !c.on);
      const lostFor = k => 4 * (knap(hh, act()).sum - knap(hh, act() - k).sum),
        plus = c => {
          const m = (abilities(c).find(a => a.kind === 'passive' && a.mod) || {}).mod || {};
          return m.op === 'dmgplus' || m.op === 'strength' ? m.n : 0;
        };
      if (eqC && red.length && act() >= (eqC.eq || 0) && lostFor(eqC.eq || 0) <= 0)
        for (const h of red.slice(0, 3)) {
          const sx = clone(s);
          const hx = find(sx, h.id).c;
          hx.pb = (hx.pb || 0) + plus(eqC);
          spendCry(sx, sx.players[seat], eqC.eq || 0);
          const v = plan(sx, boostOk && act() - (eqC.eq || 0) >= 1).val + 1.5,
            A0 = { t: 'activate', id: eqC.id, ab: 'equip', targets: { t1: h.id } };
          opts.push({ v, acts: [A0] });
          if (v > pick.val + 1e-9) pick = { val: v, a: A0 };
        }
      const hc = me.hand.find(c => c.type === 'equipment' && c.cost + (c.eq || 0) <= act());
      if (hc && red.length && !eqC && lostFor(hc.cost + (hc.eq || 0)) <= 0) {
        const v = B.val + 1,
          A0 = { t: 'activate', id: hc.id, ab: 'play' };
        opts.push({ v, acts: [A0] });
        if (v > pick.val + 1e-9) pick = { val: v, a: A0 };
      }

      {
        // Sustainables (Lavalin Castle): play one when it costs no Hire play this turn and none of that kind is out yet
        const sc = me.hand.find(
          c =>
            c.type === 'sustainable' &&
            c.cost <= act() &&
            !me.camp.some(q => q.no === c.no) &&
            lostFor(c.cost) <= 0
        );
        if (sc) {
          const v = B.val + 1,
            A0 = { t: 'activate', id: sc.id, ab: 'play' };
          opts.push({ v, acts: [A0] });
          if (v > pick.val + 1e-9) pick = { val: v, a: A0 };
        }
      }
    }
    for (const ac of me.hand.filter(
      c =>
        c.type === 'action' &&
        c.cost <= act() &&
        (!c.timing || c.timing === 'main') &&
        !(
          c.tg &&
          c.tg.t1 &&
          c.tg.t1.owner === 'you' &&
          !c.tg.t2
        ) /* a buff on your own Hire is not a removal spell */
    )) {
      const hh = me.hand.filter(c => c.type === 'hire'),
        lost = 4 * (knap(hh, act()).sum - knap(hh, act() - ac.cost).sum),
        rel = !!(ac.tg && ac.tg.t2 && ac.tg.t2.str && ac.tg.t2.str.maxOf);
      for (const t of op.bg.filter(c => c.type === 'hire' && !c.cap)) {
        if (
          ac.tg &&
          ac.tg.t1 &&
          ac.tg.t1.str &&
          ac.tg.t1.str.max !== undefined &&
          st(t) > ac.tg.t1.str.max
        )
          continue;
        if (
          ac.tg &&
          ac.tg.t1 &&
          ac.tg.t1.cost &&
          ac.tg.t1.cost.max !== undefined &&
          t.cost > ac.tg.t1.cost.max
        )
          continue;
        let t2 = null;
        if (ac.eff && !rel && ac.tg && ac.tg.t2 && ac.tg.t2.owner === 'opp') {
          t2 =
            op.bg
              .filter(
                c =>
                  c.type === 'hire' &&
                  !c.cap &&
                  c.id !== t.id &&
                  (ac.tg.t2.str && ac.tg.t2.str.max !== undefined
                    ? st(c) <= ac.tg.t2.str.max
                    : true) &&
                  (!ac.tg.t2.cost ||
                    ac.tg.t2.cost.max === undefined ||
                    c.cost <= ac.tg.t2.cost.max) &&
                  (![].concat(ac.tg.t2.is || []).includes('rested') || c.rested)
              )
              .sort((x, y) => hv(y) - hv(x))[0] || null;
        }
        let mk2 = null;
        if (ac.eff && !rel) {
          if (ac.tg && ac.tg.t1 && [].concat(ac.tg.t1.is || []).includes('rested') && !t.rested)
            continue;
          mk2 = {
            t: 'activate',
            id: ac.id,
            ab: 'play',
            targets: t2 ? { t1: t.id, t2: t2.id } : { t1: t.id },
          };
        } else if (ac.eff) {
          /* effect-card version: pick the weakest of my Hires that still qualifies (a spent attacker is fine to choose) */ const q =
            me.bg
              .filter(c => c.type === 'hire' && !c.cap && (!rel || st(c) >= st(t)))
              .sort((a, b) => st(a) - st(b))[0];
          if (!q) continue;
          mk2 = { t: 'activate', id: ac.id, ab: 'play', targets: { t1: q.id, t2: t.id } };
        }
        const sx = clone(s);
        const o2 = sx.players[1 - seat];
        o2.bg = o2.bg.filter(c => c.id !== t.id && !(t2 && c.id === t2.id));
        spendCry(sx, sx.players[seat], ac.cost);
        const v =
          plan(sx, boostOk && act() - ac.cost >= 1).val +
          hv(t) +
          (t2 ? hv(t2) : 0) -
          lost -
          6 -
          removalTax(s, seat, ac, t2 ? [t, t2] : [t]) +
          (ac.eff ? T.aiKillBonus || 0 : 0);
        const A0 = mk2 || { t: 'action', id: ac.id, target: t.id };
        opts.push({ v, acts: [A0] });
        if (v > pick.val + 1e-9) pick = { val: v, a: A0 };
      }
    }
    /* Dynamite Goblin (200 damage to a Destination): recruit it BEFORE attacking only when that clearly pays: it restores our breached Destination, or chips theirs enough to change this turn's attack plan (e.g. makes a breach reachable). Otherwise it is recruited normally at the end (the effect still chips/heals then). Forcing it more often measured worse: its 500 Str body is weaker than other cost-2 Hires. */
    const isDyn = c => c.type === 'hire' && abilities(c).some(x => x.id === 'dynamite'),
      dyn =
        op.dest.cur > 0 || me.dest.cur === 0
          ? me.hand.find(c => isDyn(c) && c.cost <= act() && recOK(s, seat, c))
          : null;
    if (dyn) {
      const sx = clone(s);
      spendCry(sx, sx.players[seat], dyn.cost);
      let bonus = 0;
      if (me.dest.cur === 0) {
        sx.players[seat].dest.cur = me.dest.max;
        bonus = 12;
      } else sx.players[1 - seat].dest.cur = Math.max(0, op.dest.cur - 200);
      const v = plan(sx, boostOk && act() - dyn.cost >= 1).val + bonus - 0.5,
        A0 = recAct(s, seat, dyn.id);
      opts.push({ v, acts: [A0] });
      if (v > pick.val + (me.dest.cur === 0 ? 1e-9 : 15)) pick = { val: v, a: A0 };
    }
    /* Trick: Lava Bat on Charhound (feature 'batHound'). The Bat's Swift +100 on an unused Charhound is a card effect raising its Strength, so Charhound's trigger destroys an opposing Hire with 700 or less Strength. Worth the Bat resting (it then cannot attack) when the Hire it kills is worth more than the Bat's own attack; judged by re-planning on a copy with the Hire gone and the Bat Rested. */
    if (nx('batHound')) {
      const hounds = me.bg.filter(
        c =>
          c.type === 'hire' &&
          !(c.ul && c.ul.charhound === s.turn) &&
          abilities(c).some(a => a.id === 'charhound' && a.kind === 'triggered')
      );
      const victims = op.bg
        .filter(c => c.type === 'hire' && !c.cap && st(c) <= 700)
        .sort((a, b) => hv(b) - hv(a));
      if (hounds.length && victims.length)
        for (const b of me.bg.filter(c => c.type === 'hire' && !c.cap && !c.rested))
          for (const a of abilities(b))
            if (
              a.kind === 'activated' &&
              a.timing === 'swift' &&
              (a.cost || []).length === 1 &&
              a.cost[0].op === 'restSelf' &&
              a.targets &&
              a.targets.t1 &&
              (a.effect || []).length === 1 &&
              a.effect[0].op === 'strength' &&
              a.effect[0].n > 0
            ) {
              const h = hounds.find(x => x.id !== b.id);
              if (!h || !legalIds(s, seat, b.id, a.targets.t1, {}).includes(h.id)) continue;
              const sx = clone(s);
              find(sx, b.id).c.rested = true;
              find(sx, h.id).c.bonus = (find(sx, h.id).c.bonus || 0) + a.effect[0].n;
              const ob = sx.players[1 - seat].bg,
                vi = ob.findIndex(c => c.id === victims[0].id);
              if (vi >= 0) ob.splice(vi, 1);
              const v = plan(sx, boostOk).val + KW * hv(victims[0]) - 1,
                A0 = { t: 'activate', id: b.id, ab: a.id, targets: { t1: h.id } };
              opts.push({ v, acts: [A0] });
              if (v > pick.val + 1e-9) pick = { val: v, a: A0 };
            }
    }
    /* Trick (Falwyn, fx 'send'): send an opposing Hire with cost 3 or less to its owner's Camp before attacking. It is gone for this turn (a Blocker no longer blocks) and for their next turn, and returns at my next Ready step. Tried on a copy with the plan re-scored. */
    if (cp && cp.fx === 'send' && !cp.used && act() >= 1 && !(o && o.noTrick)) {
      for (const t of op.bg.filter(c => c.type === 'hire' && !c.cap && c.cost <= 3)) {
        const A0 = { t: 'capAbility', id: cp.id, target: t.id };
        let sy;
        try {
          sy = settleFx(doAct(clone(s), A0, true));
        } catch (e) {
          continue;
        }
        const v = plan(sy, boostOk).val - 0.5;
        opts.push({ v, acts: [A0] });
        if (v > pick.val + 1) pick = { val: v, a: A0 };
      }
    }
    /* Trick: Fortification in the Main phase (feature 'fort'). +100 Strength is a card effect, so it fires Mage, Charhound, Castle, Salem and Karis,
       and the Hire becomes a Blocker through the opponent's next turn (worth most when the Destination is low and nothing else can block).
       The play is tried on a copy with its triggers settled, so whatever it sets off is counted by the plan. */
    if (nx('fort') && !(o && o.noTrick)) {
      const fc = me.hand.find(
        c =>
          c.type === 'action' &&
          c.timing === 'main' &&
          (c.eff || []).some(e => e.kw === 'blocker') &&
          c.cost <= act()
      );
      const fAb = fc && abilities(fc).find(a => a.timing === 'main');
      if (fAb) {
        const lost =
          4 *
          (knap(
            me.hand.filter(c => c.type === 'hire'),
            act()
          ).sum -
            knap(
              me.hand.filter(c => c.type === 'hire'),
              act() - fc.cost
            ).sum);
        const lone = !blockers(me).length && me.dest.cur <= 1200 ? 2 : 0;
        const lg = legalIds(s, seat, fc.id, fAb.targets.t1, {});
        for (const t of me.bg.filter(c => c.type === 'hire' && !c.cap && lg.includes(c.id))) {
          const A0 = { t: 'activate', id: fc.id, ab: fAb.id, targets: { t1: t.id } };
          let sy;
          try {
            sy = settleFx(doAct(clone(s), A0, true));
          } catch (e) {
            continue;
          }
          const gone = op.bg.filter(c => !sy.players[1 - seat].bg.some(d => d.id === c.id)),
            v =
              plan(sy, boostOk && act() - fc.cost >= 1).val -
              lost -
              1 +
              lone +
              KW * gone.reduce((n, c) => n + hv(c), 0);
          opts.push({ v, acts: [A0] });
          if (v > pick.val + 1) pick = { val: v, a: A0 };
        }
      }
    }
    if (o && o.cands) {
      const L = opts
        .filter(x => x.acts.length)
        .sort((x, y) => y.v - x.v)
        .slice(0, o.N || 5);
      L.push({ v: B.emptyVal, acts: [] });
      return { cands: L };
    }
    if (pick.a) return pick.a;
    /* recruit: spend Crystals on the best affordable set  */
    let hs = me.hand.filter(c => c.type === 'hire' && c.cost <= act() && recOK(s, seat, c));
    const kp = knap(hs, act());
    if (kp.pick.length) return recAct(s, seat, [...kp.pick].sort((a, b) => b.cost - a.cost)[0].id);
    /* Falwyn, end of turn: a Hire with cost 3 or less that attacked is Rested and exposed (only Rested Hires can be attacked or Severed). With the Crystal otherwise idle, send the strongest one to its Camp: it returns Active at my next Ready step, and was never in reach. */
    if (cp && cp.fx === 'send' && !cp.used && act() >= 1 && !(o && o.noTrick)) {
      const ex = me.bg
        .filter(c => c.type === 'hire' && !c.cap && c.rested && c.cost <= 3)
        .sort((a, b) => st(b) - st(a))[0];
      if (ex && (op.bg.some(c => c.type === 'hire' && !c.cap && !c.rested) || op.hand.length))
        return { t: 'capAbility', id: cp.id, target: ex.id };
    }
    return { t: 'end' };
  }
  /* ===== 7. SAVE-STATE MIGRATION ===== */
  function migrate(s) {
    s = clone(s);
    const c = s.cfg;
    if (c.summoningSickness === undefined) {
      c.summoningSickness = !c.newCanAttack;
      delete c.newCanAttack;
    }
    if (c.deck && !c.decks) {
      c.decks = { mordanis: c.deck };
      delete c.deck;
    }
    for (const k of Object.keys(DEF))
      if (c[k] === undefined) c[k] = k === 'p1Rested' ? 0 : clone(DEF[k]);
    if (!c.decks.ciradyn || c.decks.ciradyn.some(e => e.no === 'PH-SEVER'))
      c.decks.ciradyn = clone(
        DEF.decks.ciradyn
      ); /* 29 Dec: Severance is ST02-015, and the yellow numbers 015-017 moved up */
    if (!c.decks.falwyn || c.decks.falwyn.some(e => e.no === 'PH-FALWYN'))
      c.decks.falwyn = clone(
        DEF.decks.falwyn
      ); /* Falwyn was PH-FALWYN on 28 Dec, ST03-001 from 29 Dec */
    if (c.destinations && c.destinations.ciradyn && c.destinations.ciradyn.no === 'PH-DEST-YELLOW')
      c.destinations.ciradyn = clone(DEF.destinations.ciradyn);
    if (c.destinations && !c.destinations.falwyn)
      c.destinations.falwyn = clone(DEF.destinations.falwyn);
    c.decks.ciradyn.forEach(e => {
      if (e.name === 'Initiate' && e.n === 1) e.n = 4;
    });
    // old saves: give every deck entry and card its card number (looked up by name, once)
    Object.values(c.decks).forEach(d =>
      d.forEach(e => {
        if (!e.no || RENUM.has(e.no))
          e.no = noOfName(e.cap && e.name === 'Captain' ? 'Mordanis' : e.name);
      })
    );
    Object.values(c.decks).forEach(d =>
      d.forEach(e => {
        if (e.cap) {
          if (e.name === 'Captain') e.name = 'Mordanis';
          e.fx = e.fx || 'boost';
        }
      })
    );
    (s.players || []).forEach(p =>
      ZONES.forEach(z =>
        (p[z] || []).forEach(x => {
          if (!x.no || RENUM.has(x.no)) x.no = noOfName(x.cn || x.name);
          if (x.cap && !x.fx) {
            x.fx = 'boost';
            x.cn = 'Mordanis';
            x.bd = 100;
            if (x.name === 'Captain') x.name = 'Mordanis';
            if (x.name === 'Captain (Descended)') x.name = 'Mordanis (Descended)';
          }
        })
      )
    );
    Object.values(c.decks).forEach(d =>
      d.forEach(e => {
        if (e.cap && e.fx === 'ready') {
          e.fx = 'ward';
          e.front = 0;
          e.back = 200;
          delete e.backDr;
        }
      })
    );
    (s.players || []).forEach(p =>
      ZONES.forEach(z =>
        (p[z] || []).forEach(x => {
          if (x.cap && x.fx === 'ready') {
            x.fx = 'ward';
            x.b1 = 0;
            x.b2 = 200;
          }
        })
      )
    );
    if (s.ai && s.ai.seat !== undefined)
      s.ai = { seats: [s.ai.seat === 0, s.ai.seat === 1], show: !!s.ai.show };
    if (!s.fx) s.fx = newFx();
    (s.players || []).forEach((p, i) => {
      p.exile = p.exile || [];
      if (p.dest && !p.dest.id)
        Object.assign(p.dest, { id: 'dest' + i, o: i, type: 'dest', name: 'Destination' });
    });
    return s;
  }

  /* ---- Lookahead AI: tries each candidate plan for the turn against sampled guesses of the opponent's hidden cards ---- */
  let memo = null;
  function runTurn(st, who, cap, o) {
    let n = 0;
    while (st.winner === null && st.cur === who && n < cap) {
      const sd = actor(st),
        a = aiH(st, sd, o && !st.pending ? o : undefined);
      if (!a) break;
      try {
        st = act(st, a, true);
      } catch (e) {
        break;
      }
      n++;
    }
    return st;
  }
  function evalS(st, seat) {
    if (st.winner !== null) return st.winner === seat ? 1e4 - st.turn : -1e4 + st.turn;
    const me = st.players[seat],
      o = st.players[1 - seat],
      Vd = p => {
        const D = p.dest.cur,
          M = p.dest.max;
        return D === 0 ? 5 : 20 * (1 - D / M);
      },
      bd = q =>
        q.bg
          .filter(c => c.type === 'hire')
          .reduce((a, c) => a + 4 * (c.cost || 0) * (c.rested ? 0.6 : 1), 0);
    return (
      10 * (me.treasure - o.treasure) +
      Vd(o) -
      Vd(me) +
      0.4 * (bd(me) - bd(o)) +
      0.3 * (me.hand.length - o.hand.length)
    );
  }
  function determ(st, seat) {
    const s2 = clone(st);
    [0, 1].forEach(i => {
      const p = s2.players[i];
      if (i === seat) shuffle(p.deck);
      else {
        const pool = shuffle(p.hand.concat(p.deck)),
          k = p.hand.length;
        p.hand = pool.slice(0, k);
        p.deck = pool.slice(k);
      }
    });
    return s2;
  }
  /* ---- Lethal check (Smart AI): when the turn can reach the Treasure goal and the opponent has no way to interfere, play exactly that line.
   "No counterplay" = the opponent has no Blocker, no ready Swift effect on the field or in hand, and could not win first. The line is found by really playing
   candidate sequences on cloned states (Destination attacks, a Dynamite recruit first, Captain boost, a Swift +Strength of our own), so effects, Armor, boosts and
   Destination recovery are all counted exactly as the engine plays them. */
  function settleFx(x) {
    let n = 0;
    while (x.winner === null && (x.fx.ask || x.fx.win || x.pending) && n++ < 40) {
      const sd = actor(x),
        a = aiH(x, sd);
      if (!a) break;
      x = act(x, a, true);
    }
    return x;
  }
  function lethal(s, seat) {
    const T0 = Date.now();
    const T = s.cfg,
      me = s.players[seat],
      op = s.players[1 - seat];
    if (
      s.winner !== null ||
      s.cur !== seat ||
      s.phase !== 'main' ||
      s.pending ||
      s.fx.ask ||
      s.fx.win ||
      me.treasure >= T.threshold ||
      op.treasure >= T.threshold
    )
      return null;
    /* a Swift effect that only gives +Strength cannot change a Destination attack (no combat damage to a Hire is involved), so it is not counterplay for a Destination-only line */
    const sw = c =>
      (abilities(c) || []).some(
        a =>
          a.timing === 'swift' &&
          !((a.effect || []).length && a.effect.every(e => e.op === 'strength'))
      );
    if (blockers(op).length || op.bg.some(c => !c.rested && sw(c)) || op.hand.some(sw)) return null;
    const canA = (x, c) =>
      c.type === 'hire' &&
      !c.rested &&
      !(T.oneAttack && c.att) &&
      c.na !== x.turn &&
      (!T.summoningSickness || c.rec < x.turn);
    const pot = x =>
      x.players[seat].bg.filter(c => canA(x, c)).reduce((a, c) => a + (c.tp || 0), 0);
    if (me.treasure + pot(s) < T.threshold) return null;
    let nodes = 0;
    const LIM = 1200,
      over = () => nodes > LIM || Date.now() - T0 > 350,
      key = c => [c.name, st(c), c.armor || 0, c.tp, c.dmg || 0].join('/');
    const prep = x => {
      const m = x.players[seat],
        o = x.players[1 - seat],
        out = [],
        cp = [...m.capz, ...m.bg].find(c => c.cap),
        cr = availCry(m);
      m.hand
        .filter(
          c =>
            c.type === 'hire' && c.cost <= cr && (abilities(c) || []).some(a => a.id === 'dynamite')
        )
        .slice(0, 1)
        .forEach(c => out.push(recAct(x, seat, c.id)));
      m.bg
        .filter(c => canA(x, c) && !c.cap)
        .forEach(c =>
          (abilities(c) || []).forEach(a => {
            if (
              a.kind === 'activated' &&
              a.timing === 'main' &&
              (a.cost || []).length &&
              a.cost.every(k => k.op === 'crystals' && cr >= (k.n || 1)) &&
              (a.effect || []).length &&
              a.effect.every(e => e.op === 'strength' && e.to === 'self')
            )
              out.push({ t: 'activate', id: c.id, ab: a.id });
          })
        );
      const seen = new Set();
      m.bg
        .filter(c => canA(x, c) && !c.cap)
        .forEach(c => {
          if (seen.has(key(c))) return;
          seen.add(key(c));
          if (cp && cp.fx === 'boost' && !cp.used && cr >= 1)
            out.push({ t: 'capAbility', id: cp.id, target: c.id });
          m.bg
            .filter(b => b.type === 'hire' && !b.rested && b.id !== c.id)
            .forEach(b =>
              (abilities(b) || []).forEach(a => {
                if (
                  a.timing === 'swift' &&
                  a.kind === 'activated' &&
                  (a.cost || []).length === 1 &&
                  a.cost[0].op === 'restSelf' &&
                  a.targets &&
                  a.targets.t1
                )
                  out.push({ t: 'activate', id: b.id, ab: a.id, targets: { t1: c.id } });
              })
            );
        });
      return out;
    };
    const dfs = (x, acts) => {
      if (x.players[seat].treasure >= T.threshold) return acts;
      if (over() || x.winner !== null) return null;
      if (x.players[seat].treasure + pot(x) < T.threshold) return null;
      const m = x.players[seat],
        seen = new Set(),
        A = m.bg.filter(c => canA(x, c)).sort((a, b) => st(b) - st(a));
      for (const c of A) {
        const k = key(c);
        if (seen.has(k)) continue;
        seen.add(k);
        nodes++;
        const a = { t: 'attackDest', id: c.id };
        let y;
        try {
          y = settleFx(act(x, a));
        } catch (e) {
          continue;
        }
        if (y.winner !== null && y.winner !== seat) continue;
        const R = dfs(y, acts.concat([a]));
        if (R) return R;
      }
      return null;
    };
    const tryPrep = (x, acts, left) => {
      const R = dfs(x, acts);
      if (R) return R;
      if (!left || over()) return null;
      for (const a of prep(x)) {
        nodes++;
        let y;
        try {
          y = settleFx(act(x, a));
        } catch (e) {
          continue;
        }
        const R2 = tryPrep(y, acts.concat([a]), left - 1);
        if (R2) return R2;
      }
      return null;
    };
    let res = null;
    try {
      res = tryPrep(s, [], 3);
    } catch (e) {
      res = null;
    }
    return res;
  }
  /* Aggressive AI: plays like the Standard AI (recruiting, effects, blocking, responses) but every Hire that can attack does attack, every turn, with no regard for the trade. A Hire with an effect that Rests itself (Lava Bat, Laval Captain...) is left Active so the effect stays usable. Each attacker goes for a Rested Hire it can kill and survive, otherwise the Destination. */
  function aiAggro(s, seat) {
    const a = aiH(s, seat);
    if (
      !a ||
      s.winner !== null ||
      s.fx.ask ||
      s.fx.win ||
      s.pending ||
      s.cur !== seat ||
      s.phase !== 'main'
    )
      return a;
    if (a.t !== 'attack' && a.t !== 'attackDest' && a.t !== 'end') return a;
    const me = s.players[seat],
      op = s.players[1 - seat],
      T = s.cfg,
      pwr = c => st(c) + (c.dp || 0);
    const swing = me.bg
      .filter(
        c =>
          c.type === 'hire' &&
          !c.rested &&
          !(T.oneAttack && c.att) &&
          c.na !== s.turn &&
          (!T.summoningSickness || c.rec < s.turn) &&
          !abilities(c).some(x => (x.cost || []).some(k => k.op === 'restSelf'))
      )
      .sort((x, y) => st(y) - st(x));
    if (!swing.length) return { t: 'end' };
    /* the Standard AI's own attack choice is dropped: nothing left that is allowed to swing */ const c =
      swing[0];
    const kill = op.bg
      .filter(
        t =>
          t.type === 'hire' &&
          t.rested &&
          pwr(c) >= st(t) - (t.dmg || 0) &&
          (t.nd || pwr(t) < st(c) - (c.dmg || 0))
      )
      .sort((x, y) => x.cost - y.cost)
      .pop();
    return kill ? { t: 'attack', id: c.id, target: kill.id } : { t: 'attackDest', id: c.id };
  }
  function aiSearch(s, seat, o) {
    o = o || {};
    const K = o.K || 4,
      depth = o.depth || 2;
    if (s.winner !== null || s.pending || s.cur !== seat || s.phase !== 'main') return aiH(s, seat);
    if (
      memo &&
      memo.gid === s.gid &&
      memo.turn === s.turn &&
      memo.seat === seat &&
      memo.ll <= s.log.length
    ) {
      if (memo.ll === s.log.length && memo.la) return memo.la;
      if (!memo.skip) {
        const a = memo.acts[memo.i];
        if (a) {
          try {
            act(s, a);
            memo.i++;
            memo.ll = s.log.length;
            memo.la = a;
            return a;
          } catch (e) {
            memo = null;
          }
        } else memo.skip = true;
      }
      if (memo && memo.skip) return aiH(s, seat, { skip: true });
    }
    const r = aiH(s, seat, { cands: true, N: o.N || 5, guard: !o.noguard });
    if (!r || !r.cands) return r;
    {
      const L = o.nolethal ? null : lethal(s, seat);
      if (L && L.length) {
        memo = {
          gid: s.gid,
          turn: s.turn,
          seat,
          acts: L,
          i: 1,
          skip: false,
          ll: s.log.length,
          la: L[0],
          lethal: true,
        };
        return L[0];
      }
    }
    const C = r.cands;
    let pick = 0;
    if (C.length > 1) {
      const sc = C.map(() => 0);
      for (let k = 0; k < K; k++) {
        const base = determ(s, seat);
        C.forEach((c, ci) => {
          let st = clone(base),
            ok = true;
          try {
            for (const a of c.acts) st = act(st, a, true);
          } catch (e) {
            ok = false;
          }
          if (!ok) {
            sc[ci] -= 1e5;
            return;
          }
          st = runTurn(st, seat, 60, { skip: true });
          for (let d = 1; d <= depth && st.winner === null; d++)
            st = runTurn(st, d % 2 ? 1 - seat : seat, 90);
          sc[ci] += o.term
            ? st.winner === null
              ? 0.5
              : st.winner === seat
                ? 1
                : 0
            : evalS(st, seat);
        });
      }
      sc[0] += o.term ? o.margin || 0 : K * (o.bias === undefined ? 1 : o.bias);
      let b = 0;
      sc.forEach((v, i) => {
        if (v > sc[b]) b = i;
      });
      pick = b;
    }
    const ch = C[pick];
    memo = {
      gid: s.gid,
      turn: s.turn,
      seat,
      acts: ch.acts,
      i: 0,
      skip: false,
      ll: s.log.length,
      la: null,
    };
    if (!ch.acts.length) {
      memo.skip = true;
      memo.la = aiH(s, seat, { skip: true });
      return memo.la;
    }
    memo.i = 1;
    memo.la = ch.acts[0];
    return memo.la;
  }

  /* ---- Position scorer (the "chess engine" evaluation). featOf(s, seat) turns a position into a short list of numbers seen from
     one player's side (Treasure, Destination health, Hire Strength active / rested, TP on the board, Crystals, cards, Captain). evalPos(s, seat)
     is a logistic model fitted on self-play games (tools/evfit.py writes EVW) and returns that player's chance of winning, 0 to 1.
     It is meant for the START of a player's turn, because that is where the training data was cut. ---- */
  function featOf(s, seat) {
    const me = s.players[seat],
      op = s.players[1 - seat],
      T = s.cfg,
      sc = 40 / (T.threshold || 40),
      f = [],
      hires = p => p.bg.filter(c => c.type === 'hire' && !c.cap),
      sum = (a, g) => a.reduce((x, c) => x + g(c), 0),
      tpOf = c => (c.tp || 0) / ((T.tpScale || 1) * 5),
      ready = c => !c.rested && (!T.summoningSickness || c.rec < s.turn);
    const mh = hires(me),
      oh = hires(op);
    f.push((Math.min(me.treasure / ((T.tpScale || 1) * 5), 60) / 8) * sc);
    f.push((Math.min(op.treasure / ((T.tpScale || 1) * 5), 60) / 8) * sc);
    f.push(me.dest.cur / me.dest.max);
    f.push(op.dest.cur / op.dest.max);
    f.push(me.dest.cur <= 0 ? 1 : 0);
    f.push(op.dest.cur <= 0 ? 1 : 0);
    f.push(mh.length / 6);
    f.push(oh.length / 6);
    f.push(
      sum(
        mh.filter(c => !c.rested),
        st
      ) / 3000
    );
    f.push(
      sum(
        mh.filter(c => c.rested),
        st
      ) / 3000
    );
    f.push(
      sum(
        oh.filter(c => !c.rested),
        st
      ) / 3000
    );
    f.push(
      sum(
        oh.filter(c => c.rested),
        st
      ) / 3000
    );
    f.push(sum(mh, tpOf) / 8);
    f.push(sum(oh, tpOf) / 8);
    f.push(me.keep.length / 10);
    f.push(op.keep.length / 10);
    f.push(me.hand.length / 7);
    f.push(op.hand.length / 7);
    f.push(me.deck.length / 40);
    f.push(op.deck.length / 40);
    f.push(me.camp.length / 4);
    f.push(op.camp.length / 4);
    f.push(s.turn / 50);
    f.push(mh.filter(ready).length / 4);
    f.push(oh.filter(c => c.rested).length / 4);
    f.push(me.bg.some(c => c.cap) ? 1 : 0);
    f.push(op.bg.some(c => c.cap) ? 1 : 0);
    f.push(me.dk === 'ciradyn' ? 1 : 0);
    f.push(op.dk === 'ciradyn' ? 1 : 0);
    return f;
  }
  const EVW = {
    w: [
      2.2823, -2.6399, 0.3815, -0.4644, 0.3497, -0.3341, -1.2933, 3.6244, 3.2593, -0.0954, -2.8781,
      -2.9629, 3.3329, -2.6497, 2.4726, -1.7518, 1.4419, -1.3392, -0.172, 0.3503, 0.5661, -0.5212,
      -0.5781, -1.8791, 0.1131, 1.4059, -1.0752, -0.6488, 0.591,
    ],
    b: -0.1915,
  };
  const EVQ = {
    w: [
      0.346, 0.357, -0.348, 0.175, -0.126, 0.0, -0.422, 0.468, 0.83, -0.241, -0.641, -0.704, 1.186,
      -1.204, 1.097, -1.529, 1.22, -1.184, -0.557, 0.63, 0.179, -0.194, 0.022, -0.5, 0.008, 0.223,
      -0.418, -0.234, 0.287, 3.625, -0.792, -0.388, -1.138, -0.339, -0.57, -0.035, -0.03, 0.917,
      -0.174, -0.937, -1.754, 2.76, -0.475, -0.138, 0.836, -0.454, 0.372, -0.016, -0.472, -0.224,
      1.205, 0.796, 0.044, -0.096, 0.844, 0.569, 0.532, -0.56, -4.791, 0.77, 0.073, 0.367, 0.131,
      -0.314, 0.566, 0.866, -0.101, -0.104, -1.341, 0.363, -1.434, 0.154, 0.737, -0.673, 0.843,
      0.719, 0.414, -0.76, 0.578, -0.261, -0.401, 0.076, -0.519, -0.507, 0.381, -0.559, -0.072,
      0.132, 0.0, -0.057, -0.003, -0.977, -0.388, -0.096, 0.331, 0.182, 0.278, 0.493, 1.046, -0.318,
      0.509, 0.254, -0.393, -0.242, 0.206, 0.07, -0.033, 0.061, 0.169, 0.02, -0.015, -0.157, 0.123,
      -0.03, 0.274, 0.0, 0.599, -0.099, -1.065, -0.034, 0.238, 0.035, -0.104, -0.093, 0.492, -0.908,
      0.064, -0.692, -0.062, 0.118, 0.158, -0.518, 0.345, 0.894, 0.362, 0.091, -0.005, -0.192,
      0.157, -0.126, 0.067, 0.023, 0.282, 0.556, -0.056, -0.237, 0.011, -0.778, -0.371, 0.458,
      -0.272, 0.668, -0.151, -0.309, 0.132, 0.98, 0.219, -0.177, 0.063, -0.287, 0.136, -0.17,
      -0.182, 0.209, 0.0, -0.028, -0.13, -0.096, -0.162, -0.409, 0.039, 0.264, 0.006, 0.553, 0.13,
      0.224, -0.828, -0.354, 0.058, -0.231, -1.095, 0.021, 0.073, 0.092, 0.272, -0.064, -0.278,
      0.236, 0.262, 0.265, -0.545, -0.101, -1.081, -1.017, 0.276, -0.836, -0.122, -0.893, -0.034,
      0.241, -0.467, 0.07, -0.229, -0.184, -0.282, 0.454, 0.429, 0.467, 0.288, 0.419, -0.252,
      -1.288, 2.05, -0.188, 0.307, 0.102, 0.857, -0.405, 1.795, 0.925, 0.066, 0.705, -0.286, 0.515,
      0.119, 0.458, 0.246, 0.513, -0.382, 0.227, -0.313, 0.243, -0.215, -0.577, -0.091, 0.772,
      -1.027, 0.373, 1.024, 1.132, 0.753, 0.475, -0.14, -0.226, 0.517, -0.451, -0.313, 0.926, -0.76,
      0.676, -0.581, -0.618, 0.724, 0.333, -0.1, -0.122, -0.111, -0.106, -0.186, -0.251, -0.28,
      -0.067, -0.137, -0.133, -0.11, -0.126, -0.061, -0.125, -0.092, -0.101, 0.072, 0.064, -0.062,
      -0.241, 0.011, 0.822, -0.616, 0.125, -1.197, -0.773, 0.006, 0.205, -0.116, 0.538, -0.021,
      0.181, -1.101, -1.545, 0.497, 0.057, -0.42, -0.493, -1.244, -0.233, -0.664, -0.131, -0.604,
      -1.001, 0.638, -0.47, 0.044, 0.377, 0.111, -0.349, -1.198, -1.464, 1.011, 1.397, 0.512, 0.062,
      0.011, 0.022, -0.229, 1.486, 1.237, -0.804, -0.1, 0.126, 0.551, 1.036, 0.521, 1.057, 0.481,
      0.5, -0.839, -0.646, -1.427, -1.28, 0.695, -0.222, -0.13, -0.69, -0.247, -0.951, -0.357,
      0.483, -0.565, -0.975, -1.142, 0.471, 1.432, 0.437, 0.654, 1.538, -2.773, 0.209, 1.683, 0.539,
      2.066, 2.022, -0.059, -0.694, -0.737, -0.037, 0.755, 0.557, -0.781, -1.943, -0.115, 2.358,
      0.067, -1.587, -2.311, -2.132, 0.431, -0.251, 0.293, -1.175, -0.26, 0.054, 0.142, 0.028,
      1.464, -1.7, -0.001, 0.957, 2.152, -1.537, -0.076, -0.653, -0.027, -0.489, 0.679, 0.247,
      0.504, 0.269, 1.627, -1.833, -0.82, 0.601, 1.313, 0.246, 0.423, -0.66, -0.449, -0.656, -0.336,
      -0.295, -1.303, 0.156, 0.138, -0.43, -0.024, -0.631, -0.035, -1.141, -0.083, 0.417, -0.028,
      1.57, 0.332, -0.165, -0.196, 0.158, 0.438, 0.597, 1.601, -0.283, -0.361, 1.037, -0.17, -0.011,
      -0.27, 0.116, -0.062, 0.408, 0.181, -0.437, -0.256, 0.22, -0.237, 0.108, -0.167, -0.164,
      0.406, 0.009, 0.314, -0.351, -0.299, 0.671, -1.63, -0.227, 0.679, 0.739, 0.7, 0.622, 0.364,
      0.657, -0.247, -0.466, -1.646, -0.457, 0.127, -1.179, 0.223, -0.179, -0.016, -0.09, -0.418,
      0.378, -0.156, -0.234, 0.014, 0.287,
    ],
    b: -0.044,
  };
  function evalPos(s, seat, q) {
    const f = featOf(s, seat);
    let z;
    if (q) {
      /* quadratic model: the 29 plain features, then every product f[i] * f[j] with i <= j, in that order (same as scikit-learn PolynomialFeatures(2)) */
      z = EVQ.b;
      let k = 0;
      for (let i = 0; i < f.length; i++) z += EVQ.w[k++] * f[i];
      for (let i = 0; i < f.length; i++)
        for (let j = i; j < f.length; j++) z += EVQ.w[k++] * f[i] * f[j];
    } else {
      z = EVW.b;
      for (let i = 0; i < f.length && i < EVW.w.length; i++) z += EVW.w[i] * f[i];
    }
    return 1 / (1 + Math.exp(-z));
  }
  /* ---- Search AI v2: picks the NEXT action by rollouts, then replans after every action like the Standard AI does.
     Candidates = first actions of the Standard AI's best plans. Each is tried on K guessed worlds (opponent hand and both
     decks reshuffled), the game is then played out with the Standard AI on both sides, and the win rate decides.
     The Standard AI's own pick is kept unless another action wins clearly more often (o.margin wins out of K). ---- */
  function rollout(st, seat, cap) {
    let n = 0;
    while (st.winner === null && n++ < cap) {
      const sd = actor(st);
      let a;
      try {
        a = st.fx.ask || st.fx.win ? fxAI(st, sd) : aiH(st, sd);
        if (!a) break;
        st = act(st, a, true);
      } catch (e) {
        break;
      }
    }
    return st;
  }
  /* Like rollout, but stops at the START of the player's next turn (or any turn >= stopTurn) so the position can be scored with evalPos instead of being played to the end. */
  function rolloutTo(st, stopTurn, cap) {
    let n = 0;
    while (st.winner === null && n++ < cap) {
      if (st.turn >= stopTurn && st.phase === 'main') break;
      const sd = actor(st);
      let a;
      try {
        a = st.fx.ask || st.fx.win ? fxAI(st, sd) : aiH(st, sd);
        if (!a) break;
        st = act(st, a, true);
      } catch (e) {
        break;
      }
    }
    return st;
  }
  function aiSearch2(s, seat, o) {
    o = o || {};
    if (
      s.winner !== null ||
      s.pending ||
      s.fx.ask ||
      s.fx.win ||
      s.cur !== seat ||
      s.phase !== 'main'
    )
      return null;
    const K = o.K || 8,
      cap = o.cap || 700;
    if (memo && memo.lethal && memo.gid === s.gid && memo.turn === s.turn && memo.seat === seat) {
      const a = memo.acts[memo.i];
      if (a && memo.ll <= s.log.length) {
        try {
          act(s, a);
          memo.i++;
          memo.ll = s.log.length;
          return a;
        } catch (e) {}
      }
      memo = null;
    }
    const r = aiH(s, seat, { cands: true, N: o.N || 4, guard: true });
    if (!r || !r.cands) return r;
    if (!o.nolethal) {
      const L = lethal(s, seat);
      if (L && L.length) {
        memo = { gid: s.gid, turn: s.turn, seat, acts: L, i: 1, ll: s.log.length, lethal: true };
        return L[0];
      }
    }
    const best = aiH(s, seat); // the Standard AI's own next action
    const seen = new Set(),
      A = [];
    const add = a => {
      const k = JSON.stringify(a);
      if (a && !seen.has(k)) {
        seen.add(k);
        A.push(a);
      }
    };
    add(best);
    /* value trading: a removal spell that would be a bad trade (and answers no real threat) is not even tried, so a lucky rollout cannot talk the AI into it */
    for (const c of r.cands) {
      const a0 = c.acts.length ? c.acts[0] : aiH(s, seat, { skip: true });
      if (actionTax(s, seat, a0) > 0) continue;
      add(a0);
    }
    if (A.length < 2) return best;
    const sc = A.map(() => 0);
    /* Hybrid (o.hy): first screen every candidate with the cheap position scorer (my turn + the opponent's reply, scored by evalPos), keep only the best few
       plus the Standard move, then run the full rollouts on those finalists and blend the two scores. This is the "chess engine" pruning: the obviously
       bad lines never get the expensive look. */
    let idx = A.map((_, i) => i),
      evs = null;
    const K1 = o.K1 || 6;
    if (o.hy) {
      evs = A.map(() => 0);
      for (let k = 0; k < K1; k++) {
        const base = determ(s, seat);
        A.forEach((a, i) => {
          let st = clone(base);
          try {
            st = act(st, a, true);
          } catch (e) {
            evs[i] -= 1e3;
            return;
          }
          st = rolloutTo(st, s.turn + 2, cap);
          evs[i] += st.winner === null ? evalPos(st, seat, o.q) : st.winner === seat ? 1 : 0;
        });
      }
      const keep = o.keep || 3;
      idx = idx
        .slice()
        .sort((x, y) => evs[y] - evs[x])
        .slice(0, keep);
      if (!idx.includes(0)) idx.push(0);
    }
    for (let k = 0; k < K; k++) {
      const base = determ(s, seat);
      idx.forEach(i => {
        const a = A[i];
        let st = clone(base);
        try {
          st = act(st, a, true);
        } catch (e) {
          sc[i] -= 1e3;
          return;
        }
        if (o.ev) {
          st = rolloutTo(st, s.turn + (o.H || 2), cap);
          sc[i] += st.winner === null ? evalPos(st, seat, o.q) : st.winner === seat ? 1 : 0;
        } else {
          st = rollout(st, seat, cap);
          sc[i] += st.winner === null ? 0.5 : st.winner === seat ? 1 : 0;
        }
      });
    }
    const mg = o.margin === undefined ? 1 : o.margin;
    let b = idx[0],
      bv = -Infinity;
    const bl = o.blend === undefined ? 0.3 : o.blend;
    idx.forEach(i => {
      let v;
      if (o.hy) v = (1 - bl) * (sc[i] / K) + bl * (evs[i] / K1) + (i === 0 ? mg / K : 0);
      else v = sc[i] + (i === 0 ? mg : 0);
      if (v > bv) {
        bv = v;
        b = i;
      }
    });
    return A[b];
  }

  /* ===== 7b. SAGE AI: reads the opponent's deck, then plans around the card that would hurt most =====
     1. BELIEF. The opponent's deck is not known. Every deck the AI has heard of (the decks of this game plus the bundled list of popular decklists, o.decks) is a
        guess. Each guess is scored by how well it explains the cards the opponent has shown (on the field, in the Keep, in the discard, exiled): a deck that has all
        of them, and several copies of them, is far more likely than one that is missing one. The result is a probability for each deck. It never looks at the
        opponent's real hand or library.
     2. WORLDS. The unseen cards of a guessed deck are dealt into an imagined opponent hand and library, so each imagined world has a real hand the Standard AI can play.
     3. THREATS. For every card the opponent could still hold that can hurt (it destroys, damages, Rests, shrinks or pumps, a Swift or Counter Attack, an On Recruit
        removal) and that they can pay for, the AI knows the chance it is in their hand now. For each of the best few moves it plays the turn through in a world where
        the opponent really holds that card, and sees how much worse the position gets. A move is marked down by how bad the worst probability-weighted threat is plus
        how bad the threats are on average. The size of the mark-down is o.caution. ---- */
  const DISRUPT = new Set([
    'destroy',
    'camp',
    'deckBottom',
    'damage',
    'rest',
    'exile',
    'bounce',
    'redirect',
    'noDamage',
    'noAttack',
    'freeze',
    'strength',
    'recover',
  ]);
  function opsIn(x, out) {
    if (Array.isArray(x)) x.forEach(v => opsIn(v, out));
    else if (x && typeof x === 'object') {
      if (typeof x.op === 'string') out.add(x.op);
      Object.keys(x).forEach(k => opsIn(x[k], out));
    }
    return out;
  }
  /* How a card could hurt the opponent: 'now' = it can be played during my turn (Swift / Counter Attack), 'main' = it hurts on their own turn, '' = it does not look like a threat. */
  const threatClass = e => {
    if (!e || e.cap) return '';
    const parts = [];
    (e.ab || []).forEach(a => parts.push([a.timing, a.effect, a.kind]));
    if (e.eff) parts.push([e.timing || 'main', e.eff, 'activated']);
    let cls = '';
    for (const [tm, eff, kind] of parts) {
      const ops = opsIn(eff, new Set());
      if (![...ops].some(o => DISRUPT.has(o))) continue;
      if (kind === 'passive') continue;
      if (tm === 'swift' || tm === 'counter') return 'now';
      cls = 'main';
    }
    return cls;
  };
  // Every deck the AI has heard of, as { w, captain, cards: { no: copies } }.
  function knownDecks(s, o) {
    const out = [];
    Object.keys(s.cfg.decks || {}).forEach(k => {
      const cards = {};
      let captain = null;
      (s.cfg.decks[k] || []).forEach(e => {
        if (e.cap) captain = e.no || captain;
        else if (e.no && e.n) cards[e.no] = (cards[e.no] || 0) + e.n;
      });
      if (Object.keys(cards).length) out.push({ w: 1, captain, cards });
    });
    ((o && o.decks) || []).forEach(d => {
      if (d && d.cards && Object.keys(d.cards).length)
        out.push({ w: d.w > 0 ? d.w : 1, captain: d.captain || null, cards: d.cards });
    });
    /* the same decklist twice (a preset that was also sent to the database) counts once, with the larger weight */
    const seenKey = new Map();
    out.forEach(d => {
      const key =
        (d.captain || '') +
        '|' +
        Object.keys(d.cards)
          .sort()
          .map(n => n + 'x' + d.cards[n])
          .join(',');
      const prev = seenKey.get(key);
      if (!prev || d.w > prev.w) seenKey.set(key, d);
    });
    return [...seenKey.values()];
  }
  const lnC = (n, k) => {
    if (k < 0 || k > n) return -Infinity;
    let r = 0;
    for (let i = 0; i < k; i++) r += Math.log((n - i) / (i + 1));
    return r;
  };
  /* What the AI knows about seat `opp`: the cards it has shown, and a probability for each deck guess. null if it cannot reason about the opponent (a card without a number). */
  function beliefOf(s, opp, o) {
    const p = s.players[opp],
      seen = {};
    let bad = false;
    ['bg', 'camp', 'keep', 'discard', 'exile'].forEach(z =>
      p[z].forEach(c => {
        if (c.cap || c.type === 'crystal') return;
        if (!c.no) bad = true;
        else seen[c.no] = (seen[c.no] || 0) + 1;
      })
    );
    if (bad) return null;
    const cap = (p.capz.concat(p.bg).find(c => c.cap) || {}).no || null,
      decks = knownDecks(s, o);
    if (!decks.length) return null;
    const lw = decks.map(d => {
      let l = Math.log(d.w);
      Object.keys(seen).forEach(no => {
        const n = d.cards[no] || 0;
        l += n >= seen[no] ? lnC(n, seen[no]) : Math.log(1e-3) * (seen[no] - n);
      });
      if (cap && d.captain && d.captain !== cap) l += Math.log(1e-3);
      return l;
    });
    const mx = Math.max(...lw),
      ps = lw.map(l => Math.exp(l - mx)),
      tot = ps.reduce((a, b) => a + b, 0);
    const need = p.hand.length + p.deck.length;
    const guess = decks.map((d, i) => {
      const pool = [];
      Object.keys(d.cards).forEach(no => {
        const left = d.cards[no] - (seen[no] || 0);
        for (let k = 0; k < left; k++) pool.push(no);
      });
      return { p: ps[i] / tot, pool, d };
    });
    return { seat: opp, seen, guess, need, hand: p.hand.length };
  }
  const drawFromBelief = b => {
    let r = Math.random(),
      g = b.guess[b.guess.length - 1];
    for (const x of b.guess) {
      r -= x.p;
      if (r <= 0) {
        g = x;
        break;
      }
    }
    return g;
  };
  /* An imagined world: my own library shuffled, the opponent's hand and library dealt from an imagined deck. forceNo puts that card in the opponent's hand. null if the imagined deck cannot fill the opponent's zones. */
  function beliefWorld(st, seat, b, forceNo) {
    const s2 = clone(st),
      opp = b.seat;
    shuffle(s2.players[seat].deck);
    let g = drawFromBelief(b);
    if (forceNo && !g.pool.includes(forceNo)) {
      const alt = b.guess.filter(x => x.pool.includes(forceNo));
      if (!alt.length) return null;
      const tot = alt.reduce((a, x) => a + x.p, 0) || 1;
      let r = Math.random() * tot;
      g = alt[alt.length - 1];
      for (const x of alt) {
        r -= x.p;
        if (r <= 0) {
          g = x;
          break;
        }
      }
    }
    let pool = shuffle(g.pool.slice());
    if (pool.length < b.need) return null;
    pool = pool.slice(0, b.need);
    if (forceNo) {
      const at = pool.indexOf(forceNo);
      if (at >= b.hand) {
        const j = Math.floor(Math.random() * b.hand);
        [pool[j], pool[at]] = [pool[at], pool[j]];
      }
    }
    const P = s2.players[opp],
      mkc = no => {
        const e = CARD[no];
        return e ? mkEntry(s2, opp, e) : null;
      };
    const cards = pool.map(mkc);
    if (cards.some(c => !c)) return null;
    P.hand = cards.slice(0, b.hand);
    P.deck = cards.slice(b.hand);
    return s2;
  }
  /* The cards that could hurt me, with the chance each is in the opponent's hand right now: [{ no, p, cls }], most likely first. They must be payable: a Swift / Counter Attack card with the Crystals they have ready now, a Main card with every Crystal they have plus the one they will charge. */
  function threatsOf(s, b, T) {
    const P = s.players[b.seat],
      ready = P.keep.filter(c => !c.rested).length,
      all = P.keep.length + 1;
    const pr = {};
    b.guess.forEach(g => {
      const cnt = {};
      g.pool.forEach(no => (cnt[no] = (cnt[no] || 0) + 1));
      const m = g.pool.length,
        k = Math.min(b.hand, m);
      Object.keys(cnt).forEach(no => {
        let miss = 1;
        for (let i = 0; i < k; i++) miss *= Math.max(0, m - cnt[no] - i) / (m - i);
        pr[no] = (pr[no] || 0) + g.p * (1 - miss);
      });
    });
    const out = [];
    Object.keys(pr).forEach(no => {
      const e = CARD[no],
        cls = threatClass(e);
      if (!cls || pr[no] < 0.02) return;
      const cost = e.cost || 0;
      if (cost > (cls === 'now' ? ready : all)) return;
      out.push({ no, p: Math.min(1, pr[no]), cls });
    });
    return out.sort((x, y) => y.p - x.p).slice(0, T);
  }
  let sageLast = null; // what the Sage AI weighed on its last move (for tests and tuning)
  function aiSage(s, seat, o) {
    o = o || {};
    if (
      s.winner !== null ||
      s.pending ||
      s.fx.ask ||
      s.fx.win ||
      s.cur !== seat ||
      s.phase !== 'main'
    )
      return null;
    const b = beliefOf(s, 1 - seat, o);
    if (!b || b.guess.every(g => g.pool.length < b.need)) return aiSearch2(s, seat, o);
    const K = o.K || 6,
      K1 = o.K1 || 5,
      cap = o.cap || 700,
      keep = o.keep || 3,
      caution = o.caution === undefined ? 1 : o.caution,
      lam = o.lam === undefined ? 0.5 : o.lam,
      bl = o.blend === undefined ? 0.35 : o.blend,
      mg = o.margin === undefined ? 0 : o.margin;
    if (memo && memo.lethal && memo.gid === s.gid && memo.turn === s.turn && memo.seat === seat) {
      const a = memo.acts[memo.i];
      if (a && memo.ll <= s.log.length) {
        try {
          act(s, a);
          memo.i++;
          memo.ll = s.log.length;
          return a;
        } catch (e) {}
      }
      memo = null;
    }
    const r = aiH(s, seat, { cands: true, N: o.N || 4, guard: true });
    if (!r || !r.cands) return r;
    if (!o.nolethal) {
      const L = lethal(s, seat);
      if (L && L.length) {
        memo = { gid: s.gid, turn: s.turn, seat, acts: L, i: 1, ll: s.log.length, lethal: true };
        return L[0];
      }
    }
    const best = aiH(s, seat),
      seen = new Set(),
      A = [];
    const add = a => {
      const k = JSON.stringify(a);
      if (a && !seen.has(k)) {
        seen.add(k);
        A.push(a);
      }
    };
    add(best);
    /* value trading: a removal spell that would be a bad trade (and answers no real threat) is not even tried, so a lucky rollout cannot talk the AI into it */
    for (const c of r.cands) {
      const a0 = c.acts.length ? c.acts[0] : aiH(s, seat, { skip: true });
      if (actionTax(s, seat, a0) > 0) continue;
      add(a0);
    }
    if (A.length < 2) return best;
    const world = f => {
      for (let t = 0; t < 4; t++) {
        const w = beliefWorld(s, seat, b, f);
        if (w) return w;
      }
      return determ(s, seat);
    };
    const value = (base, a) => {
      let st = clone(base);
      try {
        st = act(st, a, true);
      } catch (e) {
        return null;
      }
      st = rolloutTo(st, s.turn + 2, cap);
      return st.winner === null ? evalPos(st, seat, o.q) : st.winner === seat ? 1 : 0;
    };
    /* screen every candidate on imagined worlds with the cheap position score */
    const ev = A.map(() => 0),
      ok = A.map(() => true);
    for (let k = 0; k < K1; k++) {
      const base = world();
      A.forEach((a, i) => {
        const v = value(base, a);
        if (v === null) ok[i] = false;
        else ev[i] += v / K1;
      });
    }
    let idx = A.map((_, i) => i)
      .filter(i => ok[i])
      .sort((x, y) => ev[y] - ev[x])
      .slice(0, keep);
    if (ok[0] && !idx.includes(0)) idx.push(0);
    if (!idx.length) return best;
    /* the threat check: play each finalist against every card that could hurt, held in the opponent's hand */
    const thr = threatsOf(s, b, o.T || 6),
      risk = A.map(() => 0);
    const worst = A.map(() => 0),
      sum = A.map(() => 0);
    thr.forEach(t => {
      const base = world(t.no);
      idx.forEach(i => {
        const v = value(base, A[i]);
        if (v === null) return;
        const loss = t.p * Math.max(0, ev[i] - v);
        sum[i] += loss;
        worst[i] = Math.max(worst[i], loss);
      });
    });
    idx.forEach(i => (risk[i] = lam * worst[i] + (1 - lam) * sum[i]));
    /* then play the finalists out to the end of the game on imagined worlds and blend the three scores */
    const sc = A.map(() => 0);
    for (let k = 0; k < K; k++) {
      const base = world();
      idx.forEach(i => {
        let st = clone(base);
        try {
          st = act(st, A[i], true);
        } catch (e) {
          sc[i] -= 1e3;
          return;
        }
        st = rollout(st, seat, cap);
        sc[i] += st.winner === null ? 0.5 : st.winner === seat ? 1 : 0;
      });
    }
    let pick = idx[0],
      bv = -Infinity,
      pick0 = idx[0],
      bv0 = -Infinity;
    idx.forEach(i => {
      const base = (1 - bl) * (sc[i] / K) + bl * ev[i] + (i === 0 ? mg / K : 0),
        v = base - caution * risk[i];
      if (v > bv) {
        bv = v;
        pick = i;
      }
      if (base > bv0) {
        bv0 = base;
        pick0 = i;
      }
    });
    sageLast = {
      moves: idx.map(i => ({
        a: A[i],
        ev: ev[i],
        full: sc[i] / K,
        risk: risk[i],
        worst: worst[i],
      })),
      threats: thr,
      pick: A[pick],
      pickWithoutThreats: A[pick0],
      changed: pick !== pick0,
    };
    return A[pick];
  }

  /* ===== 8. GAME RECORD (for the log download and the analysis script) ===== */
  /* Turns a finished (or running) game into one plain JSON record: who played, with which deck, who went first, who won and how, the final numbers, a list of structured events read from the log (recruits, charges, attacks, breaches, effects, mulligans) with card numbers, and the raw log lines. meta comes from the UI: { mode, control: [..], endedAt, build }. Names are matched from the start of each log line, so custom player names work; two players with the same name leave the seat of their events unknown (null). */
  function record(s, meta) {
    meta = meta || {};
    /* a name can contain ": " and a game can start under the default names ("Player 1") before they are renamed, so match the names themselves (longest first) against the start of each line */
    const names = s.players.map(p => p.name),
      alias = names.map((n, i) => ['Player ' + (i + 1), i]),
      known = names
        .map((n, i) => [n, i])
        .concat(alias.filter(a => !names.includes(a[0])))
        .sort((x, y) => y[0].length - x[0].length),
      seatOf = nm => {
        const hits = known.filter(k => k[0] === nm);
        return hits.length === 1 || (hits.length && hits.every(h => h[1] === hits[0][1]))
          ? hits[0][1]
          : null;
      },
      noOf = nm => noOfName(String(nm).replace(/ \(Descended\)$/, '')) || null,
      ev = [];
    let first = null,
      reason = null;
    for (let li = 0; li < s.log.length; li++) {
      const line = s.log[li],
        ls = s.lseat && s.lseat[li];
      const m0 = /^T(\d+) ([\s\S]*)$/.exec(line);
      if (!m0) continue;
      const t = +m0[1],
        k0 = known.find(k => m0[2].startsWith(k[0] + ': '));
      if (!k0) continue;
      const body = m0[2].slice(k0[0].length + 2),
        who = k0[0];
      const p = ls !== undefined ? ls : seatOf(who),
        add = (k, o) => ev.push(Object.assign({ t, p, k }, o));
      let r;
      if ((r = /^Game start\. (.+) goes first\./.exec(body))) first = seatOf(r[1]);
      else if ((r = /^(Keep: opening hand kept by|Mulligan: new hand drawn for) (.+)$/.exec(body)))
        add(r[1][0] === 'K' ? 'keep' : 'mulligan', { p: seatOf(r[2]) });
      else if ((r = /^recruited (.+)$/.exec(body))) add('recruit', { c: noOf(r[1]) });
      else if ((r = /^charged (.+) into the Keep/.exec(body))) add('charge', { c: noOf(r[1]) });
      else if (/^Mordanis Descends/.test(body)) add('descend', { c: 'ST01-001' });
      else if ((r = /^(.+) BREACHED (.+) Destination/.exec(body)))
        add('breach', { c: noOf(r[1]), target: seatOf(r[2]) });
      else if ((r = /^(.+) dealt (\d+) to (.+) Destination/.exec(body)))
        add('damage', { c: noOf(r[1]), n: +r[2], target: seatOf(r[3]) });
      else if ((r = /^(.+) attacks (.+) Destination/.exec(body)))
        add('attackDest', { c: noOf(r[1]), target: seatOf(r[2]) });
      else if ((r = /^(.+) attacks (.+) \((?:simultaneous|[^)]*)\)$/.exec(body)))
        add('attackHire', { c: noOf(r[1]), target: noOf(r[2]) });
      else if ((r = /^(.+) \(c\d+\) destroyed$/.exec(body))) add('destroyed', { c: noOf(r[1]) });
      else if ((r = /^\[activate\] ([^:]+):/.exec(body))) add('activate', { c: noOf(r[1]) });
      else if ((r = /^\[resolve\] ([^:]+):/.exec(body))) add('resolve', { c: noOf(r[1]) });
      else if ((r = /^\*\*\* (.+) WINS: (.+) \*\*\*$/.exec(body))) reason = r[2];
      else if (/concedes\./.test(body)) reason = 'concede';
    }
    const cfg = JSON.parse(JSON.stringify(s.cfg || {})),
      decks = cfg.decks || {};
    delete cfg.decks;
    const list = dk => {
      const o = {};
      (decks[dk] || []).forEach(e => {
        if (e.cap) o['captain:' + (e.no || 'ST01-001')] = 1;
        else o[e.no || e.name] = (o[e.no || e.name] || 0) + (e.n || 0);
      });
      return o;
    };
    /* card number -> name for every card the record mentions, so the log reads without the engine */
    const cards = {};
    const nm = no => {
      if (no && CARD[no]) cards[no] = CARD[no].name;
    };
    ev.forEach(e => {
      nm(e.c);
      if (typeof e.target === 'string') nm(e.target);
    });
    s.players.forEach((p, i) =>
      Object.keys(list(p.dk)).forEach(k => nm(k.replace(/^captain:/, '')))
    );
    return {
      format: 'grand-quest-log',
      schema: 1,
      id: s.gid,
      endedAt: meta.endedAt || null,
      build: meta.build || null,
      mode: meta.mode || null,
      players: s.players.map((p, i) => ({
        seat: i,
        name: p.name,
        control: (meta.control || [])[i] || null,
        deck: p.dk,
        deckList: list(p.dk),
        treasure: p.treasure,
        destination: p.dest.cur,
      })),
      first,
      turns: s.turn,
      winner: s.winner,
      conceded: s.conceded === undefined ? null : s.conceded,
      reason,
      cards,
      cfg,
      events: ev,
      log: s.log.slice(),
    };
  }

  return {
    AIX,
    CTRL,
    record,
    CARDS: {
      CRUSH,
      BPARRY,
      FORT,
      SLIDE,
      SWORD,
      STRATOS,
      WIND,
      SCASTLE,
      CHARIOT,
      KLAUDRAKE,
      ROC,
      DRAGON,
      SBKNIGHT,
      SIMEON,
      COLOSSUS,
      WINGUARD,
    },
    CARD,
    DEF,
    CFGNOTE,
    ZONES,
    KEYWORDS,
    EVENTS,
    COSTS,
    OPS,
    hasKw,
    abilities,
    legalResp,
    legalIds,
    fxAttach,
    newFx,
    actor,
    tryFind,
    migrate,
    clone,
    mk,
    mkCap,
    st,
    recalc,
    blank,
    newGame,
    act,
    startTurn,
    find,
    ai: (s, seat, o) =>
      s.phase === 'mull'
        ? s.cur === seat
          ? aiMulligan(s, seat)
          : null
        : s.fx.ask || s.fx.win
          ? fxAI(s, seat)
          : o && o.sage
            ? aiSage(s, seat, o) || aiH(s, seat)
            : o && o.s2
              ? aiSearch2(s, seat, o) || aiH(s, seat)
              : o && o.search
                ? aiSearch(s, seat, o)
                : o && o.aggro
                  ? aiAggro(s, seat)
                  : aiH(s, seat),
    aiSearch,
    aiAggro,
    removalTax,
    actionTax,
    aiSage,
    sageLast: () => sageLast,
    beliefOf,
    threatsOf,
    beliefWorld,
    mkEntry,
    featOf,
    evalPos,
  };
})();
