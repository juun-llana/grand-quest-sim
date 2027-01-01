// Writes GRAND-QUEST-EFFECTS.md. The card reference comes straight from the engine (GQ.CARD, the deck lists),
// src/errata.js and src/art-data.js, so it cannot drift. The rules prose lives in this file: change it here.
//   node tools/effectsdoc.js [out.md ...]     (always writes ./GRAND-QUEST-EFFECTS.md as well)
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const root = path.join(__dirname, '..'),
  src = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');
const ctx = {};
vm.runInNewContext(src('engine.js') + ';this.GQ=GQ', ctx);
vm.runInNewContext(src('errata.js') + ';this.E=ERRATA', ctx);
const GQ = ctx.GQ,
  ERRATA = ctx.E;
const artKeys = new Set(
  [...src('art-data.js').matchAll(/^\s*'([\w-]+)':\s*'data:image/gm)].map(m => m[1])
);
const NO = n => GQ.CARD[n];
const tpOf = c => (c.tp !== undefined ? c.tp : 5 * Math.ceil(c.cost / 4));
const cfg = GQ.newGame({}).cfg;
const types = {
  hire: 'Hire',
  action: 'Action',
  sustainable: 'Sustainable',
  equipment: 'Equipment',
};

// Implementation notes per card (what the engine does that the printed text does not say).
const NOTES = {
  'ST01-001': [
    'The Descended Captain is a Hire (from 1 January): anything that targets or counts Hires can choose or count it. If an effect destroys it, or sends it to the Camp, your hand or the bottom of a deck, it goes back to the Captain zone and can never Descend again this game (see section 1).',
    'Ability (`capAbility`, hard-coded): Main, Once Per Turn, pay 1 Crystal, choose a Hire in your Battleground: +200 Strength until end of turn (+300 on the Descended side). It counts as a `strength` event, so Mage, Charhound, Castle, Salem and Karis all react to it.',
    'Descend (5 Crystals) flips the card and puts it in the Battleground. Rush: the Descended Captain has no summoning sickness, so it can attack the turn it Descends (from 1 January). Each side has its own once per turn, so front boost, Descend, then back boost is legal in one turn.',
    'TP: both sides score 1 TP (the Descended side was 2 TP; lowered on 15 December because Captains cannot be targeted).',
  ],
  'ST01-002': ['Vanilla.'],
  'ST01-003': [
    '`recruit` trigger, optional, target `{zone:"dest"}`, effect `damage 200`. Effect damage never scores or counts as a breach; damage to a breached Destination restores it to full.',
    'AI: recruits it first when it restores its own breached Destination or when the chip makes a breach reachable. Says Yes unless the damage would heal an opposing breached Destination or hit an un-breached own one.',
  ],
  'ST01-004': [
    'Swift activated ability, cost `restSelf`, target optional (it may pick itself). Cannot be used while Rested. Needs an Effect Window (after an attack, after any recruit, or while a trigger is on the stack).',
    'AI: uses it only when the +100 flips a Hire-vs-Hire combat, or to give an unused Charhound +100 (feature `batHound`).',
  ],
  'ST01-005': [
    '`strength` event, role target, who self, once per turn, condition `byYou`: Draw 1 then Discard 1. `discard` asks the controller on resolution (all of it if the hand has n or fewer cards); the AI discards its weakest Hire.',
  ],
  'ST01-006': [
    '`breach` event, who ally, optional, cost `restSelf` (checked when the trigger fires, paid when you accept), effect `recover`. The breach has already scored when the prompt appears. Resting is the only limit; it readies at the start of your turn.',
    'AI (feature `guard`): keeps an Active Laval Captain at home rather than attacking when the opponent could take its Destination to 0 next turn. A winning line overrides it.',
  ],
  'ST01-007': [
    'Once Per Turn is marked used whenever the trigger fires, even with no legal target ("up to 1" includes 0). One optional target slot, `str.max 700`, Active or Rested.',
    'AI: counts a +Strength boost aimed at an unused Charhound as a kill of the best opposing Hire with 700 or less Strength (`houndPump`, `batHound`).',
  ],
  'ST01-008': [
    'Triggers on the `strength` event when the target is one of your cards and the source is your Mordanis (condition `evSrc`). It also reacts when Mordanis boosts Karis himself (900 + 200 + 200). No once-per-turn limit; two Karis both trigger and you order them.',
  ],
  'ST01-009': [
    '[Blocker]: an Active Blocker may block a Destination attack or a Hire attack (never the attacked Hire itself). It Rests when it blocks. `block` event, optional, +200 to itself before block damage.',
    'AI defender: blocks when the Blocker (counting the bonus) survives and the target would die, when it would kill the attacker, or when not blocking loses the Destination or the game.',
  ],
  'ST01-010': [
    '`recruit` trigger, optional, target `{owner:"opp", zone:"bg", type:"hire", str:{max:900}}`, Active or Rested. Checked against current Strength including bonuses. No legal target means the trigger never goes on the stack. AI says Yes and takes the strongest legal Hire.',
  ],
  'ST01-011': [
    '`strength` event, role target, who ally, condition `byYou`, optional, not once per turn: every +Strength from one of your effects asks again. -300 Strength until end of turn; a Hire at or below 0 is destroyed by the state check. AI prefers a Hire the -300 destroys, else the strongest.',
  ],
  'ST01-012': [
    '[Armor X]: this Hire takes X less combat damage (attacking, attacked or blocking). It never reduces effect damage and does not apply to Destinations. Stored as `c.armor`.',
    '`attack` trigger, optional, may choose itself; Captains cannot be chosen.',
  ],
  'ST01-013': [
    'Timing `counter`: playable only by the defending player, only on a Hire attack, only while the attack is still the last thing to happen (before a Blocker blocks or any other response is played). Not playable on an attack against a Destination, nor when the attacked card is a Captain (a Captain, even Descended in the Battleground, is never a Hire for card effects).',
    '`strength` with `until:"battle"`, target `defender` (stored in `c.bb`): the bonus ends after the battle damage, so the Hire can still be destroyed afterwards. AI plays it only when the +500 makes its Hire kill an attacker it would not otherwise kill.',
  ],
  'ST01-014': [
    'Replaced Laval Sword Slash (same number). Strength and keyword grants use `until:"oppEnd"`: stored as `c.bo` (Strength) and `c.kwo` (keywords), cleared at the end of your opponent\'s next turn and when the Hire leaves play. Target key `col:"red"`. The +100 is a card effect, so it fires Mage, Charhound, Castle, Salem and Karis.',
    'AI (feature `fort`): tries the play on each of its Hires on a copy with the triggers settled, adds the value of any Hire the triggers destroy and a small bonus when its Destination is low with no other Blocker, and plays it only if that beats the best other line by more than 1. The generic kill-spell loop skips it.',
  ],
  'ST01-016': [
    'Two target slots: `t1` (required) and `t2` (`opt:true`, `distinct:"t1"`). Both `str.max 1000`, checked on selection and again on resolution. In the UI you pick the first target, then a second or "Choose no target".',
  ],
  'ST01-017': [
    '`strength` event on any of your cards raised by your own effect, optional, cost `restSelf`. `destination` op with `n:"ev"` = the Strength increase, capped at full health. Camp cards ready at the start of their controller\'s turn.',
    'AI heal rule (all heals, not just this card): no for an effect that does not heal its own Destination; no for a heal that changes nothing; yes when the Destination is above 0 or the heal reaches full; from 0 a partial heal only if it exceeds the strongest opposing Hire plus the Captain boost.',
  ],
  'ST01-018': [
    'Play it to the Camp for its cost, then pay Equip 2 to attach it to a red Hire (`eqTg:{col:"red"}`). It stays in the Camp if the wielder leaves and can be equipped again; it cannot be moved while attached.',
    'Passive `strength` +300 to the attached Hire (`c.pb`): it counts for survival and for every Strength threshold (Brute, Charhound, Lava Slide, Salem), but it is not a `strength` event, so it does not trigger Mage, Charhound, Castle, Salem or Karis. The official list says +500 strength; the sim uses +300 (errata). The older `dmgplus` passive (+damage dealt, `c.dp`) is still in the engine but no card uses it.',
    'AI: plays the Sword with 5+ spare Crystals and a red Hire, then equips its strongest red Hire, judged by re-planning the attack with the bonus (feature `equip`).',
  ],
  'ST01-015': [
    'Placeholder generic removal. `t2` has `str:{maxOf:"t1"}`: the opposing Hire must have no more Strength than the Hire you chose. Number ST01-015 (it was the placeholder TEMP-CRUSH).',
  ],
};

function cardSection(e) {
  const c = e.card,
    side = e.side,
    key = c.no + (side === 'back' ? '-b' : '');
  const name = c.cap ? (side === 'back' ? c.backName : c.frontName) : c.name;
  const er = ERRATA[key];
  const keys = [c.no.toLowerCase() + (side === 'back' ? '-descended' : '')];
  const hasArt = keys.some(k => artKeys.has(k));
  const out = [
    `### ${name} (${c.no}${side ? ', ' + (side === 'back' ? 'Descended side' : 'front') : ''})`,
  ];
  const f = [];
  if (c.cap) {
    f.push(
      'Captain, no cost' + (side === 'back' ? '' : `, Descend ${c.descend}`),
      `Strength ${c.str}`,
      `TP ${tpOf(c)}`,
      `Trait ${c.tribe}`
    );
  } else {
    f.push(
      `${(c.col || 'colourless')[0].toUpperCase() + (c.col || 'colourless').slice(1)} ${types[c.type] || c.type}`,
      `cost ${c.cost}`
    );
    if (c.type === 'hire')
      f.push(`Strength ${c.str}`, `TP ${tpOf(c)} (${tpOf(c) * cfg.tpScale} Treasure)`);
    if (c.eq) f.push(`Equip ${c.eq}`);
    if (c.tribe) f.push(`Trait ${c.tribe}`);
    if (c.timing) f.push(`timing ${c.timing}`);
    if (c.armor) f.push(`Armor ${c.armor}`);
    if (c.kw && c.kw.length) f.push('keyword ' + c.kw.join(', '));
    f.push(`${e.n} cop${e.n === 1 ? 'y' : 'ies'}`);
  }
  out.push(f.join(' · '));
  const text = c.cap
    ? side === 'back'
      ? c.btext
      : c.ftext
    : c.ab && c.type === 'hire'
      ? c.ab.map(a => a.text).join('\n\n')
      : c.text;
  if (text)
    out.push(
      '',
      ...String(text)
        .split('\n')
        .map(l => (l ? '> ' + l : '>'))
    );
  out.push('');
  for (const n of side === 'back' ? [] : NOTES[c.no] || []) out.push('- ' + n);
  out.push(
    `- Art: ${hasArt ? 'printed art in the page' : 'none yet (text face)'}${c.no === 'ST01-014' ? ', but it is the old Laval Sword Slash picture' : ''}.`
  );
  if (er)
    out.push(
      `- **Errata overlay:** ${Object.keys(er)
        .map(k => (k === 'text' ? 'rules text' : k + ' ' + er[k]))
        .join(
          ', '
        )}. The rules are already changed in the engine; the overlay draws the new values over the old picture until new art replaces it (delete the line in \`src/errata.js\`).`
    );
  out.push('');
  return out.join('\n');
}

const deck = GQ.DEF.decks.mordanis;
const entries = [];
deck
  .map(e => ({ e, c: NO(e.no) }))
  .sort((a, b) => a.c.no.localeCompare(b.c.no))
  .forEach(({ e, c }) => {
    if (c.cap) {
      entries.push({ card: c, n: e.n || 1, side: 'front' });
      entries.push({ card: c, n: e.n || 1, side: 'back' });
    } else entries.push({ card: c, n: e.n || 1 });
  });
const total = deck.reduce((a, e) => a + (e.n || 1), 0);
const cir = GQ.DEF.decks.ciradyn;
const table = deck
  .map(e => NO(e.no))
  .filter(c => !c.cap)
  .sort((a, b) => a.no.localeCompare(b.no))
  .map(
    c =>
      `| ${c.cost} | ${c.name} | ${c.no} | ${types[c.type]} | ${c.type === 'hire' ? c.str : ''} | ${c.type === 'hire' ? tpOf(c) : ''} | ${deck.find(e => e.no === c.no).n} |${ERRATA[c.no] ? ' errata' : ''}${artKeys.has(c.no.toLowerCase()) ? '' : ' no art'}`
  )
  .join('\n');

const doc = `# Grand Quest simulator: rules, effects and tools

Current reference for "Quest Fingering A". Generated by \`node tools/effectsdoc.js\` from the engine, so the card section always matches the game; the prose is in \`tools/effectsdoc.js\`.
The page is one HTML file built from \`src/\` (see README.md). The rules engine is the pure object \`GQ\` in \`src/engine.js\`: \`GQ.act(state, action)\` returns a new state or throws, and \`act(s, a, true)\` changes a scratch copy in place (about 3.5 times faster; used by the AI). Cards are identified by their unique number \`no\` everywhere (\`GQ.CARD[no]\`); loading fails on a missing or duplicate number.

## 1. Rules as implemented

**Winning.** A player wins if they have at least ${cfg.threshold} Treasure at the beginning of their own turn. Treasure keeps counting past the goal (shown as an extra "+N" circle). If both players are over, whoever's turn starts first wins. Treasure is TP x ${cfg.tpScale}, so a 2 TP Hire scores 10 and ${cfg.threshold} is 8 printed TP.

**Turn.** Start of turn: win check, Crystals, Hires and Camp cards ready, draw ${cfg.draw} card (the first player skips the draw on turn 1; \`firstDraw\` turns that off), gain Aether. Main phase: once per turn charge a card from hand into the Keep as an Active Crystal (and draw 1), recruit Hires, play Actions, Sustainables and Equipment, use abilities, attack. The turn draw is written to the log ("drew 1 (turn draw); deck N", or "deck empty (turn draw)"), as is the charge draw.

**Summoning sickness** is on: a Hire cannot attack the turn it is recruited, and the Descended Captain does not (it has Rush since 1 January). **Swift is a timing keyword for effects, not haste.** One attack per Hire per turn; an attacker Rests.

**Combat.** Hire vs Hire: both deal their Strength to each other at once (\`atkSafe\` off by default; with it on only the defender is damaged). A Hire whose damage reaches its Strength is destroyed. Armor X reduces combat damage taken. \`dmgplus\` adds damage dealt. An Active [Blocker] may block a Destination attack or a Hire attack: it Rests, the attack goes to the Blocker, and the Blocker and attacker damage each other (\`blockRecip\`, provisional). A Rested Blocker, or the attacked Hire itself, cannot block.

**Destination.** Strength ${cfg.destMax}. An unblocked attack deals the attacker's Strength. At 0 it is breached and the attacker scores its TP. With \`instRecover\` off (default) a breached Destination stays at 0 until the next attack gets through, which scores again and restores it to full. Any damage to a breached Destination restores it to full. Option \`breachDraw\` (default ON, tick box in the New game box): the player whose Destination is breached draws 1 card each time it is taken to 0 (not on the follow-up hit). Effect damage cannot take it below 0 and never scores or breaches.

**State check.** After every change, any Hire whose damage is at least its Strength (including Strength 0 or less) is destroyed.

**Captains are not Hires.** A Captain, even Descended in the Battleground, fights normally but is ignored by anything that targets or counts Hires (the matcher rejects \`cap\` cards when the spec says \`type:'hire'\`).

**Hires in the Camp (blue, from 28 December).** A Hire normally never sits in the Camp. Falwyn's ability sends one there: \`sendToCamp\` takes it out of the Battleground (damage and until-end-of-turn bonuses are lost, it keeps being Rested or Active) and tags it \`ret\` = the seat that sent it. Battleground-only effects cannot touch it; effects that count a player's whole field (Stratos Castle, Colossus) still count it. A Hire's own abilities do not work from the Camp. \`returnFromCamp\` runs in the Ready step of the player who sent it: every tagged Hire (either player's) goes back to its owner's Battleground Active, with no summoning sickness and no On Recruit (a move, not a recruit). Going to the Camp (or to the bottom of a deck) wipes damage and every temporary status: strength bonuses, the Blocker bonus, damage reduction, "does not deal combat damage", "does not ready" and until-end-of-turn keywords (30 December). The Rested or Active state is kept.

**Equipment and Sustainables** are played to the Camp for their cost. Equipment has a separate Equip ability (Main, pay the equip cost, attach to one Hire). Camp cards ready at the start of your turn.

**Opening.** Opening hand ${cfg.handSize}. Mulligan (on in the New game box): each player, first player first, may shuffle their hand back and draw a fresh one, once per game (seeded so online games match). The AI keeps a hand with at least two Hires costing 3 or less. Player 2 can start with a one-time energy marker (counts as 1 extra Active Crystal when short). Concede and Rematch are engine actions and work online.

**New game box defaults.** Winning Treasure ${cfg.threshold}, TP scale ${cfg.tpScale}, Destination ${cfg.destMax}, summoning sickness on, attackers take damage, no instant recovery, mulligan on, Player 2 energy marker on, AI strength Smart. The raw engine defaults differ in places (mulligan and the marker are off) so the old tests are unaffected. Optional experiment: Battleground Hire limit (\`bgCap\`, 0 = off; the Hire you drop goes to the Wayside, no triggers).

## 2. Effects engine

**Colon rule.** \`activate()\` validates (timing, controller, zone, once per turn, condition, targets, every cost payable), pays pre-colon costs immediately and completely (never refunded), then pushes the post-colon effect on the stack. \`resolveStack()\` pops last-in-first-out and resolves each entry fully; triggers raised during resolution wait and are placed when the stack is empty. Each instruction resolves independently; an instruction whose target became illegal does nothing.

**Effect Windows.** One generic window in state (\`fx.win = {pi, passes, reason, after}\`). The window opens after an attack is declared, before the block choice, after any recruit (once its On Recruit triggers resolve), at turn end and start, and for any trigger. A window opened by a game action gives the turn player priority first; after an activation the other player gets it. Two passes in a row resolve the stack and close the window. A player with no legal response is passed automatically (\`fxPause\` turns that off). Triggers: the first one listed resolves first, the turn player's are placed first. Targets are chosen as the trigger is placed (auto if exactly one, no trigger if none).

**Card data.**
\`\`\`js
{ name, no, type:'hire'|'action'|'sustainable'|'equipment', col, cost, str, tp, n, tribe, kw:['blocker'], armor, text,
  eq, eqTg,                       // Equipment: equip cost and who it may attach to
  ab:[ability], eff:[op], tg:{t1:spec}, timing:'main'|'swift'|'counter' }   // eff/tg/timing: Actions
// ability
{ id, text, kind:'triggered'|'activated'|'passive', zone, optional, once:'turn',
  on, who:'self'|'ally'|'enemy'|'any', role:'src'|'tgt'|'any',        // triggered
  timing, cost:[{op:'restSelf'}, {op:'crystals', n:1}], targets:{t1:spec}, effect:[op], cond:[{c:'byYou'}],
  mod:{op:'dmgplus'|'strength'|'keyword'|'restrict', n, to:'self'|'attached'} }
\`\`\`
Target spec keys: \`owner\` (you/opp), \`zone\` (bg, dest, hand...), \`type\`, \`col\`, \`is\` (rested, active, damaged, captain, notCaptain), \`cost\` {min,max}, \`str\` {min,max,maxOf,minOf}, \`kw\`, \`no\`/\`notNo\`, \`not:'self'\`, \`opt\` (may be skipped), \`distinct:'tN'\`.
Events: ${GQ.EVENTS.join(', ')}. Costs: ${Object.keys(GQ.COSTS).join(', ')}. Instructions: ${Object.keys(GQ.OPS).join(', ')}. Conditions: byYou, evSrc, ctrlStr, self, treasure, unattached, count, yourTurn, oppTurn. Keywords: ${Object.keys(GQ.KEYWORDS).join(', ')} (Blocker and Armor have rules; power, arsenal and reload are registered but have none).
Durations on \`strength\` and \`keyword\`: until end of turn (default), \`perm\`, \`battle\` (\`c.bb\`), \`oppEnd\` (\`c.bo\` / \`c.kwo\`, cleared at the end of the opponent's turn and when the card leaves play). Reference targets in an instruction: \`self\`, a slot (\`t1\`), \`evSrc\`, \`evTgt\`, \`defender\`, or \`{all:spec}\`.

**To extend.** New instruction: add to \`OPS\` (\`(ctx, instruction)\`, use \`eachTgt()\`). New cost: add \`{can, pay}\` to \`COSTS\` (\`can\` must work with no targets chosen). New event: add to \`EVENTS\` and \`emit()\` where it happens. New keyword: register in \`KEYWORDS\` and read it with \`hasKw(c, name)\`. New card: should need data only; if it needs engine code, add the missing instruction, cost or condition first.

**Engine sections** (comment banners in \`engine.js\`): 1 utilities, config, deck data; 2 zones and constructors; 3 core rules (they only \`emit()\`); 4a registries; 4b-c abilities, targets, conditions; 4d emit and triggers; 4e activate; 4f resolve; 4g priority; 4h passives and state check; 4i deferred actions; 5 the \`act()\` dispatcher; 6 the AIs.

**Not done.** Captain abilities (Mordanis boost, Ciradyn ward, Falwyn send) are hard-coded in \`capAbility\`. There are no Destination cards and no deckbuilding checks. No re-equip while attached. No text parser: abilities are data.

## 3. The red deck (Mordanis): ${total} cards including the Captain

All cards are red. Stat rule: a vanilla Hire is cost x 200 + 200 Strength; decent effects subtract 100, very good effects another 100; Hires costing 5 or more are a further 100 lower because they score 2 TP. When a new card is added, other cards are cut to 2 copies to stay at ${total - 1} plus the Captain.

| Cost | Card | No. | Type | Str | TP | Copies | Notes |
|---|---|---|---|---|---|---|---|
${table}

${entries.map(cardSection).join('\n')}
## 4. The AIs

All three call the same engine on cloned states. \`GQ.ai(state, seat, options)\`.

**Standard (\`aiH\`).** Greedy per action with a re-plan after each one: charge, recruit the best affordable set, play removal and Actions, attack with a planned set of Hires (counts Armor, \`dmgplus\`, Blockers, whether a trade is worth it), answer prompts and windows. Each principle is a switchable feature (\`GQ.AIX.off.add('name')\` or \`'name:seat'\`): \`pw\` (Permanent damage), \`blk\` (expects Blockers), \`trade\`, \`guard\` (keep a breach-answering Hire home), \`equip\`, \`ctrl\` (kill weight, \`GQ.CTRL\`), \`batHound\`, \`houndPump\`, \`fort\`. A heal verdict rule applies to every heal effect (see the Lavalin Castle entry).

**Smart (\`aiSearch2\`, the default).** At each Main-phase decision it takes Standard's best next action plus the first actions of the top candidate plans, tries each on K determinized worlds (the opponent's hidden hand guessed), rolls the game to the end with Standard on both sides, and picks the best win rate (Standard's pick gets a margin). It re-plans after every action. A lethal check first looks for a line that reaches the goal this turn and plays it only if the opponent has no counterplay (Blocker, a ready response other than pure +Strength). Settings in the UI: K 6, margin 0, N 4. About 78% against Standard over 110 games and 86% against Aggressive over 50. The older whole-turn \`aiSearch\` lost to Standard and is kept for its tests only.

**Scoring AI (\`{s2:true, ev:true}\`, added 26 December; not in the page menu yet).** Same candidate moves, guessed hidden hands and lethal check as Smart, but each candidate is played only to the START of the player's next turn (my rest of the turn plus the opponent's whole reply, both played by Standard) and the resulting position is scored by \`evalPos\`: a logistic model over 29 position numbers (\`featOf\`: Treasure, Destination health, Hire Strength active and rested, TP on the board, Crystals, cards in hand and deck, Camp, Captain, deck colour) fitted on 75,000 positions from 3,000 Standard self-play games (\`tools/evdata.js\`, \`tools/evfit.py\`; the weights are \`EVW\`, a quadratic variant is \`EVQ\`, switched on with \`q\`). Options: K worlds (default 6), H turns (2), margin (0). About 7 times faster than Smart. Results (Ciradyn vs Mordanis, decks swapped): 102-18 (85%) against Standard; 27-21 (56%, not significant) against Smart; the quadratic scorer 38-42 against the linear one (no gain). **Hybrid Smart (\`hy\`):** the same scorer screens every candidate first, then only the best few (default 3, plus the Standard move) get the full rollouts, and the two scores are blended (default 30% scorer). Against Smart it won 33-27 (55%, not significant), at about the same cost per game as Smart.

**Aggressive (\`aggro\`).** Standard for everything except attacking: attacks with every Hire that can, every turn, a Rested Hire it can kill and survive first, otherwise the Destination.

## 5. The page

- **Landing page** (\`src/landing.js\`): Play opens the simulator; Cards lists every card with its picture, full text and an Errata badge. \`ui.view\` is home, cards or game. An invite link, a saved online game or \`#play\` skips the landing page. The landing page scrolls the page itself (class \`landv\` on the body); the game board keeps its fixed layout.
- **Errata overlay** (\`src/errata.js\`): new cost, Strength, TP, name, trait or text drawn over an old picture, keyed by card number (\`-b\` = the Captain's back). The build fails if an errata cost, Strength or TP disagrees with the engine. Menu > Display > Errata overlay switches it off. Delete a card's line when its new art arrives.
- **Flip:** a button in the Captain's hover preview (and its tap menu on phones) shows the back side.
- **Card art** is found by card number, then name: built-in base64 webp in \`art-data.js\`, or images you add under Menu > Card art (kept in the browser).
- **Hover preview** shows cost, Strength, TP, ability text with coloured keywords and every current modifier. On phones tap a card; Inspect opens the preview.
- **Swift prompt:** when you hold priority and can respond, "Activate an effect?" appears and responders are outlined. Each player has their own Swift switch (next to Menu; in hotseat there is one per player). It cycles Auto, Off, On, like Master Duel's activation switch. **Auto** (default) asks you when you can respond to what your opponent just did. **Off** never asks. **On** asks at every chance, on your own turn too. Holding Shift asks at every chance whatever the switch says. The setting is saved per device.
- **Mobile layout** is chosen automatically on portrait phones (Menu > Display > Layout overrides). One column, no pinch-zoom or panning, hand scrolls sideways.
- **Menu:** Log, Card art, Display, Help, Debug (scenario editor, deck JSON, engine tests, config).
- **Online play:** room codes through a Cloudflare Worker relay (\`relay/\`), with PeerJS and manual codes as fallbacks. The host sends the full start state; after that each side sends every action and applies it with the same engine. Seats are claimed by a secret key, a dropped connection reconnects by itself, moves are blocked while a player is away, and the game is saved on the device so a reload rejoins. The relay accepts only the GitHub Pages site and localhost. No secrets are in the page.
- **Cosmetic:** attack lunge, floating damage numbers, destroy burst, breach shake, Treasure pop, turn banner. They follow the animation speed and reduced-motion settings.

## 6. Tests and tools

\`node tests/run.js\` runs the rules tests (a few hundred checks; a crash prints a stack trace and a PASS count of 0). \`node build.js\` builds \`index.html\`; \`--out file\` writes a copy. Format with Prettier first (see README.md).
Headless tools in \`tools/\`: \`match.js N seed A B\` (AIs std, aggro, smart, s2:K:margin:N; seeded; 95% Wilson interval), \`deckab.js\` (a variant deck against today's, syntax \`"no:str[/tp],..."\`), \`mirror.js\` (first-player wins, game length, TP share by cost), \`fortwatch.js\` (every Fortification play in a batch), \`effectsdoc.js\` (this file), \`evdata.js\` (self-play positions for the scorer), \`evfit.py\` (fits the scorer), \`nightrun.js\` (long resumable runs). \`match.js\` also takes \`ev:K:H:margin:N[:q]\` and \`MU=cm|mm|cc\`.

## 7. Yellow (Ciradyn) deck: placeholder

${cir.reduce((a, e) => a + (e.n || 1), 0)} cards: Cloud Hatchling (ST02-001 is Ciradyn, ST02-002 is the Hatchling: yellow Beast, cost 1, Strength 400, 1 TP, vanilla; 2 copies, matching Cave Goblin), Quickstep Scout (ST02-003: yellow Human, cost 1, 300 Strength (errata, was 400), 1 TP, [Optional] [On Recruit] Rest 1 opposing hire, no cost cap), the placeholder cost-3 "Hire" cards that only fill the deck to 50 (copy counts of paired cards follow the red deck: Cave Goblin/Cloud Hatchling 2, Blazing Parry/Defend the Weak 4, Laval Sword/Sunblade 2, Goblin Brute/Sunblade Knight 4, Lava Slide/Giant Thunderstorm 2, Karis/Skyfall Dragon 2, Salem/Simeon 2, Mountain Ogre/Stratos Colossus 2, Crush the Weak/Severance 2), Radiant Fox (ST02-004: yellow Beast, cost 2, Strength 300, 1 TP: "[Optional] [On Recruit]: Priority recruit 1 hire with a cost of 2, other than Radiant Fox, from your hand". A Priority recruit puts the Hire into play without paying its cost; the Recruit action that pays is a Normal recruit), Sunblade (ST02-018: yellow Knight Equipment, cost 2, [Equip 2] yellow hire, [Permanent] +300 Strength, 2 copies, matching Laval Sword), Giant Thunderstorm (ST02-016: yellow Thunder Action, cost 5 (lowered from 7 on 26 December), [Activate Main] destroy up to 2 rested opposing hires with cost 5 or less, 2 copies, matching Lava Slide), Thunder Roc (ST02-006: yellow Beast Hire, cost 2, 400 Strength, 1 TP, 4 copies; same On Rest trigger as Klaudrake; choose 1 RESTED hire with cost 5 or less in your opponent's Battleground: it does not switch to active mode during your opponent's next Ready Phase (stays Rested through that one Ready step; op freeze, flag frz)), Stormlance Cavalier, Simeon (ST02-012: yellow Knight/Human Hire, cost 6, 1100 Strength, 2 TP (lowered from 3), 2 copies, matching Salem; [Swift] [Once Per Turn] only during a battle (an attack is declared and not yet resolved, or a Blocker has just blocked; Hire or Destination attack) and only if the opponent has 1 or more Rested Hires (lowered from 2; a Hire attack always has one, since only Rested Hires can be attacked): rest 1 of your ACTIVE cost-2 Hires (this is the cost), then choose up to 1 opposing Hire and rest it, then if it is your turn draw 1 card (the draw happens even if you chose no Hire). Both rests are your card's doing, so Klaudrake and Thunder Roc can react; the AI uses it on its own turn (for the draw) and on defence, where it only rests an Active enemy Hire that could still attack, and only if that leaves no other attacker or stops a Hire worth at least twice the cost-2 Hire it rests), Stratos Colossus (ST02-010: yellow Giant/Thunder Hire, cost 5, 1000 Strength, 2 TP, 2 copies, matching Mountain Ogre; [Blocker]; [Permanent] [Opponent's Turn] while the opponent has 2 or more RESTED Hires in their Battleground it has +200 Strength (1200), a passive that only applies on the opponent's turn, so it counts when it blocks or defends), Stratos Winguard (ST02-011: yellow Human Hire, cost 6, 1200 Strength, 2 TP, 4 copies; [Permanent] During your turn, +100 Strength for each RESTED card on the opponent's field, where the field is the Camp plus the Battleground (a passive with a count and condition yourTurn, recomputed all the time; errata 26 Dec: on the opponent's turn it is plain 1200)), Sunblade Knight (ST02-009: yellow Knight Hire, cost 5, 900 Strength (lowered from 1000), 2 TP, 4 copies; [Optional] [On Recruit] choose 1 RESTED hire with cost 5 or less in the opponent's Battleground: destroy it; if there is no legal target nothing is asked), Skyfall Dragon (ST02-008: yellow Dragon Hire, cost 4, 900 Strength, 1 TP, 2 copies, matching Karis; [Optional] [Once Per Turn] at the end of a battle in which this card attacked a Hire (also a blocked Hire attack), rest 1 ACTIVE hire of yours with cost exactly 2 as the cost: switch this card to active mode. A Destination attack does not count. The rest is your card's effect, so Klaudrake and Thunder Roc can react; event battleEnd), Klaudrake (ST02-005: yellow Dragon Hire, cost 2, 500 Strength, 1 TP, 4 copies; [Optional] [On Rest] when your own cards rest this hire (an effect, or paid as a cost; not the opponent's cards, not attacking), choose 1 yellow hire in your Battleground, itself allowed: +200 strength until end of turn; no once-per-turn limit; engine: restC(s,c,by) emits the rest event with the causing player), Skylight Chariot (ST02-007: yellow Knight Hire, cost 4, 800 Strength, 1 TP, 4 copies; [Optional] [On Attack] choose 1 hire in your opponent's Battleground: Rest the chosen hire; it resolves before blocks, so it can rest a Blocker), Stratos Castle (ST02-017: yellow Sustainable, cost 2 (lowered from 3 on 26 December), lives in the Camp, 2 copies; errata 28 December: [Main] Rest this card: Recover 100 damage from your Destination for each RESTED card on your opponent's field (their Battleground and Camp; the engine counts every rested card there, Hire or not). It readies at the start of your turn like every Camp card, so it is one use per turn. It replaced the earlier +100 Strength boost. The AI uses it at the start of its Main phase, whenever its Destination is damaged and the count is above 0), Revitalization (ST02-014, renamed from Revitalizing Wind on 26 December: yellow Action, cost 1, [Swift]: choose 1 Hire of yours with a cost of exactly 2 in your Battleground (Rested or not): switch it to active mode, and it cannot attack during this turn (mark c.na = the turn number; it ends with the turn, so on your opponent's turn it changes nothing); then its controller draws 1 card (added 26 December; the draw happens whenever it resolves, on either player's turn); 2 copies (cut from 4 on 26 December to make room for Severance); Swift means it can be played in your own Main phase or inside any window, for example while an attack is declared; untapping a Hire that is already being attacked does NOT cancel that attack. The AI plays it only in its own Main phase as fuel: it has a Rested cost-2 Hire and no Active one, and an Active Skyfall Dragon that can attack (with a Rested enemy Hire) or Simeon is waiting to pay with one), Defend the Weak (ST02-013, formerly Stratos Shield: yellow Action, cost 1, [Counter Attack] switch the attack target to a Rested Hire of yours; it answers Hire attacks and Destination attacks, the new target must be a different Rested Hire, a Destination attack becomes a Hire attack; 4 copies; op redirect, ability flag cAny), Severance (ST02-015: yellow Action, cost 4 (lowered from 6 on 26 December), 2 copies, matching Crush the Weak; "[Main] Choose 1 rested hire in your opponent's Battleground: Destroy the chosen hire.", no cost cap), the remaining placeholder Initiates and the Captain Ciradyn (ST02-001, the one real yellow card: Strength 1200, TP 1, hard-coded "ward" ability: 1 Crystal, a Rested enemy Hire deals no combat damage this turn; Descended it also gets -100 Strength). Everything else in the deck is still a placeholder. The Cards page builds itself from every deck's real cards (numbers not starting with PH-) plus the hand-listed red Destination, so a new card appears there as soon as it is added to a deck.

## 7b. Blue (Falwyn): started 28 December

The blue deck is a **placeholder deck** with the real Captain only. Falwyn is \`ST03-001\` (blue is the third starter deck, numbered like \`ST01-001\` Mordanis and \`ST02-001\` Ciradyn; he was \`PH-FALWYN\` on 28 December) and the Destination is \`PH-DEST-BLUE\`. Snapping Sea Turtle (\`ST03-002\`: blue Sea Creature Hire, cost 1, Strength 400, 1 TP, no text; 2 copies like Cave Goblin and Cloud Hatchling) is the first real blue Hire. Trident Cadet (\`ST03-003\`: blue Human/Knight Hire, cost 1, Strength 300, 1 TP, 4 copies; "[Optional] [On Recruit] Choose 1 hire in your opponent's Battleground with a cost of 2 or less: Send the chosen hire to its owner's camp. At the beginning of your next Ready Phase, return the hire to its owner's Battleground."; op camp, same return as Falwyn: Active, no summoning sickness, no On Recruit; the AI says no when the only legal Hire is Rested, since it would come back untapped). Coral Snake (\`ST03-004\`: blue Sea Creature Hire, cost 2, Strength 500, 1 TP, 4 copies; "[Auto] When this card moves from your Camp to your Battleground: Draw 1 card, then place 1 card from your hand on the bottom of your deck."; event fromCamp, op bottom; it fires when it returns from the Camp, whoever sent it there, not when it is recruited). Submerge (\`PH-SUBMERGE\`, number still to come: blue Action, cost 4, 2 copies; "[Main] Choose 1 hire in your opponent's Battleground: Send the chosen hire to its owner's camp."; op camp with stay: no return, so it is hard removal that leaves the Hire in the Camp; any Hire, Active or Rested, any cost; opponent only, since sending your own Hire away with no way back would only be a misplay). Dual removal (\`PH-DUAL\`, name and number still to come: blue Action, cost 5, 2 copies, pairs with Lava Slide and Giant Thunderstorm; "[Main] Choose up to 2 hires with a cost of 5 or less in your opponent's Battleground: Send the first chosen hire to its owner's camp and place the second chosen hire on the bottom of its owner's deck."; ops camp (stay) and deckBottom; Active or Rested targets; one target goes to the Camp). Bluestream Cadet, Pelagos (\`ST03-010\`: blue Human/Knight Hire, cost 4, Strength 900, 1 TP, 2 copies; "[Auto] When this card enters your Battleground: Choose 1 - Draw 1 card, then discard 1 card. - Switch this card to active mode."; new event enter, fired when a Hire is recruited, Priority recruited or returns from the Camp; new modal prompt "Choose 1"; the second option only does something if the card is Rested, and a Hire enters Active today, so the AI picks it only then). Renshar, Falwyn's Vanguard (\`ST03-012\`: blue Human/Knight Hire, cost 6, Strength 1100, 2 TP, 2 copies; "[Optional] At the end of this card's attack, choose 1 hire in your Camp with a cost of 5 or less: Exchange the positions of this card and the chosen card. At the start of your next Ready Phase, return this card to your Battleground."; new event attackEnd (after any attack on a Hire or the Destination, blocked or not) and op exchange: the chosen Hire takes Renshar's place from the Camp (only the positions are swapped: each card keeps its own Rested or Active state, so a Rested Camp Hire stays Rested and Renshar stays Rested in the Camp) (so the Snake and Pelagos trigger, On Recruit does not), and Renshar goes to the Camp with the same return as Falwyn's). Tricky Current (\`ST03-014\`: blue Action, cost 3, 4 copies; "[Main] Choose 1 of your hires: Move the chosen hire from your Camp to your Battleground or your Battleground to your Camp."; op moveCamp; no return tag, so a Hire sent to the Camp stays there until moved back; a Hire moved in is not summoning sick, keeps its Rested state and triggers the Snake and Pelagos but not On Recruit; the AI only uses it to bring a parked Camp Hire in, never to send one out). The other 28 cards are the placeholder Hires 2 to 8 (copies 4, 4, 4, 6, 4, 3, 3). The real blue cards from the earlier ruleset are not in the game yet; the ones needing Push, Camp Hires or the Movement Phase wait on those rules.

**Falwyn, Marine Knight** (Captain, Human/Knight, cost 6, Strength 1200, 1 TP, Descend 5 like Mordanis and Ciradyn; Rush, so he can attack the turn he Descends). Hard-coded in \`capAbility\` as \`fx: 'send'\`.
- Front: [Main] [Once Per Turn] (1) Choose 1 Hire with a cost of 3 or less (either player's, in a Battleground): send it to its owner's Camp. During your next Ready step, return that Hire to its owner's Battleground.
- Descended side: the same, and a returning Hire of yours gets +100 Strength until the end of that turn (it counts as a card effect raising Strength, so it fires Lavalin Mage, Charhound and the Castle). The side is checked when the Hire returns, so a Falwyn who is no longer on the field gives no bonus.
- The return is Active with no summoning sickness. Sending your own Hire after it attacked takes it out of reach for the opponent's turn (only Rested Hires can be attacked or Severed); it comes back ready to attack. Pushing an opposing Hire removes a Blocker for your turn and its attack on their next turn.
- AI: before attacking it tries each opposing Hire with cost 3 or less on a copy and keeps the best re-scored plan; at the end of its turn, with a spare Crystal, it sends its strongest Rested cost-3-or-less Hire out of reach.

## 8. Open items

- Missing art: none for the red deck. No card carries an errata overlay now (the overlay system stays available in errata.js).
- Destinations: red Volcanic Cavern (ST01-019) and yellow Solar Expanse (ST02-019) are named in play (the label of the Destination zone) and listed on the Cards page. Both use the rule defaults (Strength 2000, goal 40) with the breach draw: "[Auto] When this destination becomes breached: Draw 1 card." (the Draw on breach rule, on by default). Blue's is still PH-DEST-BLUE, so it shows plain "Destination" and is not on the Cards page.
- The list and the sim agree on every card (checked 17 December). Only typography can differ from a printed image: Karis's quotes are curly on the picture and straight in the list.
- Games run about 23 turns against the roughly 18 hoped for; the Treasure goal is the obvious lever.
- Ideas not requested: a replay system (the engine is deterministic from a seed plus the action list), tuning the Standard AI weights by self-play, a log collector.
- Rejected, not to be built: a game clock or Overtime, a second marker or third starting Crystal, Gatewarden / Brace the Gate / Bulwark Mason, guaranteed income, partial Destination restore, a defensive Captain ability, a tempo cost, a second switch for [Optional] prompts.

## 9. Balance history

- 15 Dec: Descended Mordanis 2 TP to 1 TP. Lavalin Castle cost 2 to 3.
- 28 Dec: Stratos Castle errata: [Main] Rest this card: Recover 100 damage from your destination for each rested card on your opponent's field (was: +100 Strength to one of your Hires per rested enemy Hire).
- 29 Dec: Severance is ST02-015 (wording changed to match the sheet); Giant Thunderstorm is ST02-016, Stratos Castle ST02-017, Sunblade ST02-018; yellow Destination Solar Expanse ST02-019, shown in play and on the Cards page.
- 29 Dec: blue gets Snapping Sea Turtle (ST03-002, 2 copies), Trident Cadet (ST03-003, 4) and Coral Snake (ST03-004, 4); they replace placeholder Hires so the deck stays at 50. New: op camp, op bottom, event fromCamp.
- 29 Dec: Submerge (blue Action, cost 4, PH-SUBMERGE, 2 copies) added: sends an opposing Hire to its owner's Camp for good.
- 29 Dec: blue dual removal (PH-DUAL, cost 5, 2 copies): first chosen Hire to the Camp, second to the bottom of its owner's deck; new op deckBottom.
- 29 Dec: Bluestream Cadet, Pelagos (ST03-010, 2 copies): new event enter and a Choose 1 prompt.
- 30 Dec: going to the Camp or the bottom of a deck now also removes temporary statuses (freeze, no combat damage, keywords), not just damage and Strength bonuses.
- 1 Jan: card TP is now printed 5 or 10 (it was 1 or 2 with a TP scale of 5); the TP scale default is 1, scoring and the goal of 40 are unchanged, and the errata overlay draws 5/10 on every card with art.
- 1 Jan: the Descended Captain is a Hire for targeting and counting (an effect that removes it sends it back to the Captain zone, Descend locked), and it has Rush again: no summoning sickness the turn it Descends.
- 1 Jan: Block needs a chosen Blocker (disabled button, auto-select of a single Blocker); the Swift prompt is per player with Auto/Off/On.
- 31 Dec: Tricky Current (ST03-014, 4 copies, blue Action cost 3): new op moveCamp.
- 30 Dec: Renshar, Falwyn's Vanguard (ST03-012, 2 copies): new event attackEnd and op exchange.
- 28 Dec: blue started. Falwyn (Captain, first PH-FALWYN, ST03-001 from 29 Dec) and the first Hire-in-the-Camp rule (send, return at your next Ready step). The deck is placeholders until the real cards get numbers.
- 26 Dec: Giant Thunderstorm cost 7 to 5. Revitalizing Wind now also draws 1 card (and on the same day it was renamed Revitalization and cut from 4 copies to 2). Both Castles cost 2: Stratos Castle 3 to 2, and Lavalin Castle 3 to 2 (an errata on a card with art: the printed cost is 3, so src/errata.js draws a 2 over it until new art arrives). Chosen after the 1000-game Standard AI run showed Thunderstorm below par in both matchups. Severance went from cost 6 to 4 and joined the yellow deck as the pair of Crush the Weak (2 copies each), so Revitalization went from 4 copies to 2 to keep the deck at 50.
- Hires costing 5+ lowered 100 Strength (Brute 900, Burgin 1000, Salem 1100; scheme A tested in mirror against a step-size alternative).
- 17 Dec: renumbered to follow the official list: Crush the Weak ST01-015, Lava Slide ST01-016, Lavalin Castle ST01-017, Laval Sword ST01-018 (old saves are fixed by name on load). The Sword gives +300 Strength. The Captain shows no cost.
- Removal cheaper: Lava Slide 7 to 5, Crush the Weak 5 to 3. Goblin Brute destroys 900 or less (was 1000); Lava Slide 1000 or less (was 1100).
- Laval Sword Slash replaced by Fortification.
- Charhound: 900 to 800 Strength, +200 pump replaced by the kill trigger, then 500 to 700.
- Mountain Ogre On Block +100 became +200 to match the print. Laval Captain follows the printed text (rest this card, recover all).
- First player skips the first draw (P1 win rate 65.6% to 57.8% in a Standard mirror). Player 2 energy marker. Opening mulligan.
`;
const outs = [
  path.join(root, 'GRAND-QUEST-EFFECTS.md'),
  ...process.argv.slice(2).map(p => path.resolve(p)),
];
for (const o of outs) {
  fs.writeFileSync(o, doc);
  console.log('wrote ' + o + ' (' + doc.split('\n').length + ' lines)');
}
