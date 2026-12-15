# Grand Quest: effects system (foundation)

Everything lives in `grand-quest-simulator.html`. The engine is the pure `GQ` object in the first `<script>`; `GQ.act(state, action)` returns a new state or throws. The effects system is **opt-in**: `state.fx.on` stays `false` until a card carries abilities, so vanilla games run exactly as before. No real cards have been added; every card in the 13 effect tests is a throwaway fixture.

## 1. File map (inside the engine)

| Section | Contains | Add here when you want to... |
|---|---|---|
| 1 | utilities, `DEF` / `CFGNOTE`, deck data | add a deck, a config switch |
| 2 | zones, card and player constructors, `newGame` | add a zone or a card field |
| 3 | core rules: destroy, damage, scoring, attacks, turn steps | change a base rule (they only `emit()` events) |
| 4a | registry: `EVENTS`, `KEYWORDS`, `COSTS`, `OPS` | add an event, keyword, cost or instruction |
| 4b-4c | `abilities()`, `sources()`, target specs, `cond()` | add a target filter or condition |
| 4d | `emit()`, `processTriggers()` | change trigger placement or ordering |
| 4e | `activate()`, `legalResp()` | change activation rules |
| 4f | `refs()`, `resolveStack()` | change resolution |
| 4g | `actWin()` (pass, order, target) | change priority |
| 4h | `recalc()` (passives), `sba()` | add a continuous-effect type |
| 4i | `settle()`, `runResume()` | change how deferred game actions resume |
| 5 | `act()` dispatcher | add an action type |
| 6 | `fxAI`, `aiH`, `aiSearch` | change AI |

Rule of thumb: card data says **what**; section 4 decides **when and whether**; sections 3 and 5 never contain card names.

## 2. The colon rule as implemented

`activate()` does three separate things:

1. **Validate**: timing, controller, zone, once-per-turn, condition, targets, and that every cost can be paid.
2. **Pay pre-colon costs immediately and completely.** No response is possible in the middle. They are never refunded if the effect later fails.
3. **Push the post-colon effect** onto the stack, then open or continue the window.

`resolveStack()` pops entries LIFO and resolves each one fully. Nothing is added to the stack while it runs. Triggers produced during resolution are recorded in `fx.trig` and placed only once the stack is empty. Each instruction in an effect resolves independently: if a target is no longer valid, that instruction does nothing (logged) and the rest still resolve.

## 3. Response windows

One generic window, kept in state (`fx.win = {pi, passes, reason, after}`), never as a blocking call.

- `pi` is the player with priority; `passes` counts consecutive passes; `after` is the deferred game action that resumes when the window closes.
- A window opened by a game action or trigger gives the turn player priority first. After an activation, priority goes to the other player.
- Two consecutive passes: if the stack has entries, all of it resolves, then the window closes (or continues if new triggers were placed); if it is empty, the window closes and the deferred action runs.
- A player with no legal response is passed automatically. `cfg.fxPause` turns that off.
- Windows currently wrap: attack declaration (before damage or the block choice), the block choice (before damage), turn end (before the turn passes), turn start (before draw), and any trigger. Recruit has no window before the Hire enters; its On Recruit triggers use one after.

## 4. Card data format (illustrative template, not a card)

A deck entry is plain data. Fields the engine understands:

```js
{ name, cost, str, tp, n,            // existing fields
  type: 'hire'|'action'|'sustainable'|'equipment',
  col: 'red',                        // stored; no deckbuilding checks yet
  kw: ['blocker'],                   // registry keywords
  text: 'display text',
  eq: 2,                             // Equipment only: the equip cost (Crystals)
  ab: [ ability, ... ],              // abilities (below)
  eff: [ instruction, ... ],         // Actions only: the effect after the implicit cost
  tg: { t1: spec },                  // Actions only: target slots
  timing: 'main'|'swift' }           // Actions only
```

An ability:

```js
{ id, text,
  kind: 'triggered'|'activated'|'passive',
  zone: ['bg'],                      // optional; default comes from the card type
  // triggered
  on: 'destroyed', who: 'self'|'ally'|'enemy'|'any', role: 'src'|'tgt'|'any',
  // activated
  timing: 'main'|'swift', once: 'turn',
  cost:   [ { op:'restSelf' }, { op:'crystals', n:1 }, ... ],   // BEFORE the colon
  targets:{ t1: { owner:'opp', zone:'bg', type:'hire', is:'rested', cost:{max:2}, kw:'blocker', opt:true, nocheck:true } },
  effect: [ { op:'draw', n:1 }, { op:'strength', n:200, to:'t1', until:'eot'|'perm' }, ... ],  // AFTER the colon
  cond:   [ { c:'yourTurn' }, { c:'count', spec:{...}, min:1 } ],
  // passive
  mod: { op:'strength'|'keyword'|'restrict', n, kw, what:'attack'|'block', to:'self'|'attached'|spec } }
```

Costs (`COSTS`): `restSelf`, `restTarget`, `crystals`, `aether`, `payCost`, `payEquip`, `discardSelf`, `moveSelf`, `exileSelf`.
Instructions (`OPS`): `draw`, `aether`, `treasure`, `destination`, `strength`, `noDamage`, `damage`, `destroy`, `rest`, `ready`, `bounce`, `exile`, `keyword`, `attach`, `if`.
Events (`EVENTS`): recruit, attack, battle, destroyed, rest, ready, turnStart, turnEnd, damage, score, breach.
Target references in instructions: `'self'`, `'t1'` (a chosen slot), `'evSrc'` / `'evTgt'` (event participants), or `{all: spec}`.

## 5. How to extend

- **New instruction**: add a function to `OPS`; it receives `(ctx, instruction)` and uses `eachTgt()` for card targets.
- **New cost**: add `{can(ctx,k), pay(ctx,k)}` to `COSTS`. `can` must work when `ctx.tg` is undefined (it is used for "does the player have a response").
- **New event**: add its name to `EVENTS` and call `emit(s, 'name', {src, tgt, pi})` at the point in section 3 where it happens.
- **New keyword**: register it in `KEYWORDS`, then read it with `hasKw(c,'name')` where the rule applies (Blocker is the worked example).
- **New action type**: add a `case` in `act()`, and if it should open a window, set `s.fx.next = {k, ..., win:true}` and handle `k` in `runResume()`.
- **New card**: it should need only data. If a card needs engine code, that is a missing instruction, cost or condition; add that first.

## 6. Assumptions I made (please confirm or change)

1. After a player activates something, the **other** player gets priority, even in a newly opened window. The turn player goes first only in windows opened by a game action or a trigger.
2. Triggers created during stack resolution wait and go on the stack after it empties, then open a fresh window (this follows your stated preference).
3. When a player orders simultaneous triggers, the first one listed resolves first. The turn player's triggers are placed first, so the opponent's resolve first.
4. A trigger's targets are chosen as it is placed. If exactly one legal target exists it is chosen automatically; if none exists the trigger does not go on the stack.
5. Equipment: you **play** it to your Camp by paying its play cost. It then has a separate **Equip** ability (Main timing, override with `eqTiming`): pay the equip cost (`eq`, before the colon), and on resolution it attaches to one of your Hires. Its bonus applies only while attached, and it cannot be equipped again while attached. If the Hire leaves, the Equipment stays in your Camp unattached. A Sustainable enters the Camp as part of paying its cost.
6. A resolved or removed source still counts for its own "On Destruction" trigger (the card that left is used as the source).

## 7. Not done yet

- Captain abilities (Mordanis, Ciradyn) are still hard-coded in `capAbility`. They should migrate once the system has a real card using each pattern.
- No deckbuilding check for Captain / Destination colors (there are no Destination cards yet). Destinations can already carry abilities (`dest.ab`, ids `dest0` / `dest1`) and be sources, but cannot be targeted from the UI.
- `power`, `arsenal` and `reload` are registered but have no rules.
- The AI orders its triggers, picks targets and passes. It does not activate abilities yet; that needs real cards to tune against.
- Moving Equipment from one Hire to another is not modeled; there is no re-equip while attached.
- No text parser: abilities are written as data, not parsed from card text like "Rest this Hire: Draw 1."

## Captains are not Hires

A Captain, including a Descended one standing in the Battleground, is never a Hire for the purposes of card text. It takes part in combat normally (it attacks, blocks, takes damage and is destroyed like a Hire), but anything that targets or counts Hires ignores it: Ciradyn's abilities, Actions, and any effect whose target spec says `type:'hire'`. Engine rule: the target matcher rejects any card with `cap` set when the spec asks for `hire`. If a future card should affect Captains, give its target spec a different type (for example `type:'captain'`). Covered by test 50.

## Combat rule: attackers take no damage (optional; default is OFF, attackers do take damage)

Default (`atkSafe:true`): when a Hire attacks a Hire, only the defender is damaged, by the attacker's Strength. Turn `atkSafe` off for the old simultaneous-damage rule. Blocker reciprocity (`blockRecip`) is separate. Note for card design: "takes no combat damage" effects (Ciradyn's front) now matter only to a Hire being attacked.

## Radiant Fox (yellow Hire, Ciradyn deck)
Cost 2, Strength 300, 1 TP. "[Optional] [On Play]: Play 1 Hire not named Radiant Fox with a cost of 2 from your hand."
- "Play" puts the Hire into the Battleground for free (no Crystals paid); it counts as having entered this turn (summoning sickness applies) and fires its own On Play.
- Optional triggers always ask, with a Decline button. New ops/filters: `play`, `notName`, `name`, `ab.optional`.
- Ciradyn deck: 2 copies of Radiant Fox replace 2 of the 4 generic "Hire 2" (deck stays 40 cards).

## Cave Goblin (ST01-002, red)

- Hire, cost 1, Strength 400, TP 1 (5 at the default TP scale of 5), tribe Goblin. No effect text.
- Four copies in the Mordanis deck; they replace the placeholder "Hire 1" (also cost 1, Strength 400), so the deck stays at 40 cards plus the Captain.
- The card image is embedded as art key `cave-goblin`. The printed TP on the image is the unscaled 1.

## Mordanis: Rush removed

- The Mordanis front text no longer says the Descended Captain gains [Rush]. It now reads: "[Descend] (5): Flip this card over, play it to your Battleground. Then, you cannot activate [Descend] for the duration of the game."
- In the simulator the Descended Mordanis has summoning sickness the turn it Descends (it cannot attack that turn) and attacks normally from the next turn. This is controlled by the card data flag `rush:false`; Captains without the flag, such as Ciradyn, keep their existing behaviour.
- The front card image was replaced with the updated art. The back image was not resent, so the back is unchanged.

## Dynamite Goblin (ST01-003)
Red Hire, cost 2, Str 500, TP 1, tribe Goblin. `[Optional] [On Recruit] Choose a Destination: Deal 200 damage to the chosen Destination.` 4 copies in the Mordanis deck (replacing generic Hire 2s).

## Destination damage rule
- Any damage to a breached Destination (effect or combat) restores it to full.
- Effect damage to a Destination cannot reduce it below 0 and never scores TP.
- Combat on a breached Destination still scores and restores as before.

## Activate effect? prompt
When an optional triggered effect would go on the stack, its controller gets a modal: title "Activate effect?", the card name and effect text, and only **Yes** / **No** buttons. Yes proceeds to target selection (if any); No skips the effect. The AI answers automatically (No when a Destination-damage effect has no useful target).

### AI use of Dynamite Goblin
The AI recruits it before attacking when it restores its own breached Destination, or when chipping the opponent's changes this turn's attack plan enough (breach becomes reachable). Otherwise it recruits normally. It always answers the Activate effect? prompt Yes except when the damage would heal an opposing breached Destination or hit an un-breached own one.

## Winning rule (delayed win)
You no longer win the moment you reach the goal (40 by default). You win at the beginning of your own turn if you have at least the goal in Treasure. Treasure keeps counting beyond the goal; everything beyond it shows as one extra blue circle ("+N") after the regular circles. If both players are over the goal, whichever turn starts first wins. No effect currently stops the win; this leaves room for defender interaction later.

## Animations and naming
Attacks play a lunge and impact; field cards sent to the Wayside (discard pile, shown as "Wayside" in the UI) fly there. Cosmetic only; honours AI speed (Instant = off) and reduced motion.

## Hand cards: playable border and menu
Playable hand cards get a yellow border. Selecting one opens a card menu like the board's: Recruit (Hires) or Activate (Actions/others) and Charge. Activate has no effect text on it; if several effects are usable, a second menu lists them. Greyed buttons explain why on click (e.g. not enough Active Crystals).

## Turn banner
A band opens across the screen at the start of each turn (cosmetic, non-blocking, honours AI speed and reduced motion).

## Armor X keyword and Burgin the Brute (ST01-012)

**[Armor X]**: during combat, this Hire takes X less combat damage.
- Applies whenever the Hire is in combat: attacking a Hire, being attacked, or blocking.
- It never reduces effect damage (Dynamite Goblin, damage effects) and does not apply to Destinations.
- Reduction cannot go below 0. The card shows an "Armor X" chip, and the hover text explains it.
- Armor is stored on the card (`c.armor`) and applied only inside the combat damage calls.

**Burgin the Brute** — Red Hire, cost 6, Strength 1100, 2 TP (x5 at the default scale = 10), Human/Knight.
- Text: [Armor 200]. [Optional] [On Attack] Choose 1 Hire in your Battleground: it gets +100 Strength until end of turn.
- Burgin may choose himself. Captains are not Hires, so they cannot be chosen.
- Assumption: 4 copies in the Mordanis deck, replacing all placeholder "Hire 6" cards (deck stays 40). The Ciradyn deck is unchanged.
- AI: it answers the Activate effect? prompt, prefers an active (not Rested) friendly Hire as the target, and counts Armor when judging whether an attack kills or survives.

## Lava Bat (ST01-004) and the Swift prompt

**Lava Bat** — Red Beast Hire, cost 2, Strength 500, 1 TP (x5 at the default scale).
- [Swift] Switch this card to rest mode (the cost). Choose up to 1 Hire in your Battleground: it gets +100 Strength until end of turn.
- The target is optional: after pressing Activate you click a highlighted Hire or press "Choose no target". It may choose itself. It cannot be used while Rested.
- Assumption: 4 copies, replacing the four placeholder Initiates in the Mordanis deck (stays 40). Ciradyn is unchanged.

**Swift prompt (UI):** whenever a human player holds priority in an Effect Window (for example right after an attack is declared) and can activate something, a notice "Activate an effect?" with a No button appears at the top. The cards that can respond get a yellow outline. Click one, then Activate (several effects: pick one in a second menu), then choose targets. The window still stays closed automatically when nobody can respond.

**AI:** uses a +Strength Swift effect only in the window after a Hire-vs-Hire attack, only when the boost flips that combat (it kills when it would not, or survives when it would not); otherwise it passes.

## Mobile layout

- Chosen automatically on phone-sized portrait screens (width up to 700px, or a touch screen up to 900px wide held upright). Menu > Display > Layout can force Auto, Desktop or Mobile. The desktop layout is untouched (identical screenshots before and after at 1400x900 and 1100x700).
- One column: opponent on top, a turn strip (Menu, Undo, New, End turn), then you. Decluttered: no zone captions (counts are small badges), no boxes around the Captain, Wayside/Deck, Treasure and Crystals, and Camp only appears when it holds cards. The two Battleground panels take all spare height, and their cards shrink only as far as needed to keep every Hire on screen. Fixed rows scale with the screen height so the table fits without page scrolling (checked at 390x844, 375x667, 360x640).
- Hand cards are small and the hand scrolls sideways; the Battleground row also scrolls sideways when it holds more cards than fit.
- No hover on phones: tap a card to select it. Your own cards show the action menu (it gains an Inspect button that opens the large card preview). Other cards open the preview directly.
- Rested/Active pills are hidden (Rested cards are shown turned sideways); chips such as +100 and Armor stay. Landscape phones keep the older stacked layout.

## Smart AI lethal check
At the start of its Main phase (after charge and descend) the Smart AI looks for a line that reaches the Treasure goal this turn: Destination attacks, a Dynamite recruit first, the Captain boost, and its own Swift +Strength, played on cloned states with the real engine. It plays that line only when the opponent has no counterplay: no Blocker, no ready Swift effect other than pure +Strength (which cannot change a Destination attack), and the opponent not already at the goal. Otherwise it falls back to the normal search. Switch off with the option `nolethal:true`.

## Lavalin Mage (ST01-005) and the discard choice
Red Wizard, cost 3, Strength 700, TP 1, 4 copies assumed, replacing the placeholder Hire 3 in the Mordanis deck. No art yet: it shows the placeholder face (add art as `lavalin-mage`).
- New event `strength`: emitted when an effect gives a card +Strength (instruction `strength`, and the Captain boost). Passive Strength modifiers do not emit it.
- New condition `byYou`: the event came from your own effect.
- Lavalin's trigger: `on:'strength', role:'tgt', who:'self', once:'turn', cond byYou`, effect Draw 1 then Discard 1.
- New instruction `discard` (n cards, chosen by the controller on resolution): if the hand has no more than n cards they are all discarded, otherwise an `fx.ask` of kind `discard` pauses the stack. The rest of the effect waits in `fx.pend`. Answer with `{t:'fxTarget', id}`; the AI discards its weakest Hire.
- Triggered abilities with `once:'turn'` now mark themselves used when the trigger fires.

## Laval Captain (ST01-006), trigger costs, [Optional] once per turn
Red Human, cost 4, Strength 900, TP 1, 4 copies assumed, replacing the placeholder Hire 4 in the Mordanis deck. No art yet (placeholder face; add art as `laval-captain`).
- Ability: `on:'breach', role:'tgt', who:'ally', optional:true, once:'turn', cost:[restSelf]`, effect `recover` (new instruction: your Destination back to full health).
- Triggered abilities can now carry a `cost`. It is checked when the trigger fires (an unpayable cost means no prompt) and paid when you accept.
- `once:'turn'` rules: [Auto] (not optional) marks the use as spent when it first triggers, accepted or not; [Optional] only when you accept. Declining leaves it available.
- The breach has already scored for the attacker when the prompt appears. Effect damage never counts as a breach, so it never offers this.

## Smart AI: hold up the Laval Captain
When the Smart AI has an Active Hire whose ability answers a breach of its Destination by Resting itself (Laval Captain), it does not attack with it if the opponent's Hires have enough total Strength to take its Destination to 0 next turn. One such Hire is held. A winning line (the lethal check) still overrides the hold. Switch off with the option `noguard:true`.

## Charhound (ST01-007)
Red Beast, cost 4, Strength 900, TP 1, 4 copies assumed. No cost-4 placeholder was left (Laval Captain took Hire 4), so it replaces the placeholder Hire 5. No art yet (placeholder face; add as `charhound`).
- `[Main] (1): This card gains +200 strength until the end of this turn.` An activated Main ability with a 1-Crystal cost and no once-per-turn limit: use it as many times as you can pay.
- AI: before attacking it spends Crystals on the boost only when the extra Strength flips something (a Rested enemy Hire that is just out of reach, or a Destination just out of reach). The Smart AI's lethal check also counts Charhound boosts (and now has a 350 ms / 1200 node budget so a turn never stalls).

## Crimson Squire, Karis (ST01-008)
Red Human/Knight, cost 4, Strength 900, TP 1, 4 copies assumed. Cost 4 again (Laval Captain and Charhound took the Hire 4 and Hire 5 slots), so it replaces the placeholder Hire 7. No art yet (placeholder face; add as `crimson-squire-karis`).
- `[Auto]`: triggers on the `strength` event when the target is one of your cards and the source is your Mordanis Captain (new condition `evSrc`: source is a Captain named Mordanis, controlled by you). Effect: this card gains +200 until end of turn. No once-per-turn limit (the Captain's own ability is once per turn).
- It also triggers when Mordanis boosts Karis himself (his strength was increased by the Captain), giving 900 + 200 + 200. Two Karis on the field both trigger; you are asked to order simultaneous triggers.
- The Captain's own +200 (capAbility) now counts as a `strength` event, like effect-based boosts (this is what also lets Lavalin Mage loot off it).

## Mountain Ogre (ST01-009): the first Blocker
Red Ogre, cost 4, Strength 900, TP 1, keyword Blocker, 4 copies assumed. Cost 4 again, so it replaces the last placeholder, Hire 8 (no generic placeholder Hires remain in the Mordanis deck). No art yet (placeholder face; add as `mountain-ogre`).
- New event `block`: emitted when a Blocker blocks (source = the blocker, target = the attacker). Ability: `on:'block', role:'src', who:'self', optional:true`, effect +100 Strength to self. The prompt comes before block damage, so the bonus counts in the fight.
- Block rules unchanged: an Active Blocker may block a Destination attack, it Rests when it blocks, the attack is stopped (no TP, no Destination damage) and the Blocker and attacker damage each other (`blockRecip`, still provisional).
- AI: a defender blocks when the blocker (counting an On Block +Strength bonus) would survive, or when not blocking loses the Destination, a breach, or the game. The attack planner counts the bonus when judging whether an attacker is safe from a Blocker. The Smart AI's lethal check treats any Active Blocker as counterplay.

## Battleground cap (experiment, off by default)
Config `bgCap` (default 0 = off). When on, recruiting a Hire onto a board that already holds `bgCap` Hires (the Descended Captain counts toward the limit but can never be the one sent away) requires `drop: <id of your Hire>`; that Hire goes to the Wayside (not destroyed, no triggers). The AIs give up their weakest Hire and only recruit a Hire stronger than it when full. It is a setting in the New game box ("Battleground Hire limit", 0 = no limit). When you recruit onto a full board the Battleground Hires are highlighted and you click the one to send to the Wayside (Esc cancels). First test with a limit of 5: it changed game length and stall rate very little.

## Goblin Brute (ST01-010)
Red, cost 5, Strength 1000, TP 2 (cost 5 follows TP = ceil(cost/4)), tribe Goblin, 4 copies.
`[Optional] [On Recruit] Choose 1 hire in your opponent's Battleground with 1000 or less strength: Destroy the chosen hire.`
Data: `triggered`, `on:'recruit'`, `who:'self'`, `optional:true`, target `{owner:'opp',zone:'bg',type:'hire',str:{max:1000}}`, effect `destroy`. It can pick an Active or a Rested Hire (not a Descended Captain). The check uses the target's current Strength, including bonuses. With no legal target the trigger does not go on the stack. The AI always says Yes and picks the strongest legal target.
Deck: no placeholder Hire was left, so the 4 copies were added and the Mordanis deck is now 44 cards, with Crush the Weak kept (the plan is to grow decks toward 50).

## Crimson Tactician, Salem (ST01-011)
Red, cost 6, Strength 1200, TP 2, Human, 4 copies (assumed). Mordanis deck is now 48 cards.
`[Optional] When your card's strength is increased by your card's effect, choose 1 hire in your opponent's Battleground: Give the chosen hire -300 strength until the end of this turn.`
Data: `triggered`, `on:'strength'`, `role:'tgt'`, `who:'ally'`, `cond:[{c:'byYou'}]`, `optional:true`, target `{owner:'opp',zone:'bg',type:'hire'}`, effect `strength -300 to t1`. Not once per turn: every +Strength from one of your effects (Lava Bat, Charhound, Burgin, the Captain boost, Karis, Ogre, Salem himself) asks again. A Hire whose Strength falls to its damage or below is destroyed. Negative Strength does not itself trigger anything. The AI always says Yes and prefers a Hire the -300 would destroy, else the strongest.

## Blazing Parry (ST01-013)
Red Action, cost 1, 4 copies (assumed). The Mordanis deck is now 52 cards.
`[Counter Attack]: Your defending hire gains +500 strength until the end of this battle.`
Timing `counter`: playable only by the defending player, only while the declared attack is still the last thing that happened: in the Effect Window the attack just opened, before anything has been played in response (`w.resp` is set when any non-trigger effect goes on the stack). Once a Blocker blocks, or any response is played, it is too late. It also cannot be played in your own turn or outside a battle.
Defending card: for a Hire attack, the attacked Hire. For a Destination attack, your Destination (an assumption: the rule text does not say). The Destination gets +500 for the battle: the attack deals its Strength minus 500 (an attack of 500 or less is stopped completely, nothing scores), and the bonus is gone after the battle.
`defender` target and `until:'battle'` on `strength` (stored in `bb`, shown in the +N chip and on the Destination). On a Hire the bonus ends after the battle's damage, so damage then at or above the Hire's own Strength destroys it (a trade-up; open design question whether it should survive).
AI: Hire attack: only when the +500 makes its Hire destroy an attacker it would not otherwise destroy. Destination attack with no Blocker to use: only when it stops a breach (or cancels a follow-up hit).

## Deck size
The Mordanis deck is kept at 50 cards (plus the Captain). Salem (the boss) is now 2 copies. From now on, when a new card is added, other cards are cut to 2 copies as needed to stay at 50.

## Laval Sword Slash (ST01-014)
Red Action, cost 2 (lowered from 3), tribe Knight/Flame, Swift, 2 copies (Crimson Squire, Karis was cut from 4 to 2 to keep the deck at 50).
`[Swift] If you control a hire with 1400 or more strength, choose 1 hire in your opponent's Battleground: Give the chosen hire -600 strength until the end of this turn.`
New card-level `cond` (copied by fxAttach, used as the play condition) and new condition `ctrlStr` (you control a Hire, not a Captain, with at least n Strength, temporary bonuses included). The instruction also carries `ifCtrlStr:1400`, so the condition is checked again on resolution: if your big Hire is gone in response, the effect does nothing (logged). Target: opposing Hire (Active or Rested), -600 until end of turn.
AI: it can play it when the shrink flips a Hire attack (its Hire survives or kills when it would not) or stops a breach it cannot Block. Measured: it is legal in about 15% of games but the Standard AI never found a good use in 300 games, because it does not pump a Hire to 1400 on purpose.

## Lava Slide (ST01-015)
Red Action, cost 7, tribe Flame, Main, 2 copies (Crush the Weak was cut from 4 to 2 to keep the deck at 50).
`[Main] Choose up to 2 hires on your opponent's field with 1100 or less strength: Destroy the chosen hires.`
"Up to 2" is two target slots: `t1` (required: you need at least one legal target to play it) and `t2` (optional, `distinct:'t1'` = a different Hire). Both use `str:{max:1100}`, checked on selection and again on resolution. New spec key `distinct:'tN'` (not the card chosen for slot tN). In the UI you pick the first target, then pick a second or press "Choose no target".
AI: it now considers every Main action in hand (not only the first), and for a card with a second opposing target it picks the best second Hire too.

## Laval Sword (ST01-017)
Red Equipment, cost 2, Knight/Flame, [Equip 2], 2 copies (Mountain Ogre was cut from 4 to 2 to keep the deck at 50).
`[Equip 2] - Red hire. [Permanent] The equipped card deals +300 damage.`
Uses the existing Equipment rules: play it to your Camp for its cost (2), then pay Equip 2 to attach it to one of your Hires. Equip is limited to RED Hires (`eqTg:{col:'red'}`; new target key `col`). It stays in the Camp if the wielder leaves and can be equipped again.
New passive op `dmgplus` (stored as `c.dp`): the equipped card deals +300 in combat: attacking a Hire, defending, blocking, and attacking a Destination. It does not change Strength (so it does not survive more damage, and does not count toward Strength conditions like Salem or Slash). Effect damage from other cards is not increased.
AI: plays the Sword when it has 5+ spare Crystals and a red Hire, then equips its strongest red Hire. Attack planning does not count the +300 yet.

## State check (zero Strength)
After every change to the game state, any Hire whose damage is at least its Strength is destroyed. This now also covers a Hire at 0 or less Strength with no damage on it (before, it needed damage above 0), and it runs even when no card effects are in play.

## Blockers vs Hire attacks
A Blocker (Active, with [Blocker]) can now block an attack against a Hire as well as against a Destination. After the attack is declared and the Effect Window (counter attacks, swift effects) closes, the defender is asked to Block or Decline. Blocking redirects the attack to the Blocker (the original target is not hurt; the Blocker Rests, and both deal damage under the blockRecip setting); declining resolves the attack on the original target. A Rested Blocker, or the attacked Hire itself, cannot block. AI defender: blocks when a Blocker survives the attacker and the target would die, or the Blocker would kill the attacker; otherwise declines.
UI: the attack animation waits until the block decision is made, then plays against the Blocker (if blocked) or the original target (if declined).

## AI reasoning upgrade (Standard AI, also the base of the Smart AI)
New principles, each switchable for A/B tests (`GQ.AIX.off` = feature names, `GQ.AIX.legacy` = a seat that plays the old way):
- `pw`: attack planning counts [Permanent] damage bonuses (Laval Sword +300), for Hire kills and Destination hits.
- `blk`: it expects blocks. A Hire attack is not planned into an Active opposing Blocker that would survive the attacker; the action loop already re-plans after each removal, so removing the Blocker first (Crush, Slash, Slide) falls out of the same search.
- `trade`: a losing trade is taken only when the target is worth clearly more (cost +2 or more) than the attacker, and the plan value subtracts the attacker lost.
- `guard`: the "hold up the guard" rule (keep a Hire that answers a breach Active when the foe could take our Destination to 0) is now on by default, not only for the Smart AI.
- `equip`: equipping is judged by re-planning the attack with the bonus on each red Hire; playing the Sword to the Camp is only done when no Hire recruit is given up for it.
Test (200 games, seats alternated, same engine): new AI 60.5% vs the old AI 39.5%. Turning off any single feature drops it to 51-54%, so all five contribute (about +/-3.5 points noise). Not done: reading the opponent's open Crystals for Parry, an explicit Treasure race clock.

## New game box: starting basic Crystals
A drop down (0, 1 or 2, default 0) sets how many basic Crystals each player starts with (`startCrystals`). With 1 or more, Player 1 starts with all of theirs Rested (`p1Rested` = the same number; they refresh on Player 1's next turn). Player 2's start Active. The choice is remembered when the box is reopened.

## Charhound reworked (ST01-007)
Now 800 Strength (was 900), cost 4, TP 1, 4 copies. The old [Main] (1) +200 pump is gone.
`[Auto] [Once Per Turn] When this card's strength is increased by your card effect: Choose up to one hire in your opponent's Battleground with 500 or less strength and destroy it.`
One optional target slot (`opt`, `str:{max:500}`), so "up to one" can be skipped. Active or Rested targets are both legal. "Up to one" means 0 is a valid choice: the trigger always goes off and always uses up its once-per-turn, even when there is no legal target. When there is a target (even exactly one) the player is asked, with a "Choose no target" button; choosing none destroys nothing. Sources of +Strength in the Mordanis deck: the Captain's boost and similar effects. Tests 70 were rewritten around a test-only pump; the Salem tests (75) use a test-only self pump as their strength source.
AI: a Captain boost aimed at an unused Charhound counts as a kill of the best opposing Hire with 500 or less Strength.
Stats (300 Standard AI games, P2 marker on): P1 62.7%, 17.0 turns, the trigger fires about 0.33 times per game.

## Aggressive AI
A third option in the New game box under "AI plays": Aggressive. It plays like the Standard AI for everything except attacking (recruiting, effects, blocking and responses are Standard) and attacks with every Hire that can attack, every turn, without weighing the trade. Any Hire with an effect whose cost Rests itself (Lava Bat, and similar) is left Active so the effect stays usable. Each attacker goes for a Rested Hire it can kill and survive, otherwise the Destination, strongest attacker first. Engine call: `GQ.ai(state, seat, {aggro:true})`.

## Online play (peer to peer)
New game > "Online: play a friend". Host (uses the settings in the box) gets an invite code; the friend picks "Join a friend's game", pastes it and sends back a reply code; the host pastes that and presses Connect. No server: a direct WebRTC data channel (Google STUN for NAT). Host is Player 1, guest Player 2. The host sends the full starting state (so shuffles match); after that each side sends every action and applies it with the same engine. Opponent's hand is hidden in the UI (not secret in devtools). Undo and Load are off in online games. Some networks (strict NAT) block direct links.

## Equipment in the Camp (UI)
Selecting an Equipment card in your Camp now shows the same popup as other cards: an Equip button (with its Crystal cost) plus Inspect. If it cannot be used the button is greyed and tapping it says why (already equipped to X, needs a red Hire, or costs N Crystals). Pick the button, then the Hire. An equipped Equipment card is drawn tucked under its Hire (its edge peeks out behind the Hire) instead of in the Camp, and the Hire gets one small gold hammer medal per Equipment; hovering a medal shows that Equipment's card. If the Hire leaves, the Equipment goes back to showing in the Camp.

## Blazing Parry: Hires only
Blazing Parry (ST01-013) now only works on a Hire in your Battleground: the attacked Hire only. It is played right after the attack is declared, before the Block choice; once a Blocker has blocked it is too late (unchanged rule). It can no longer be played against an attack on your Destination (it is not offered, and playing it is refused). Text: "[Counter Attack]: Your Hire that is being attacked gains +500 strength until the end of this battle." The old Destination-attack tests were replaced; the AI no longer considers Destination attacks for it.

## Card preview (hover) redesign
The hover/inspect panel is restyled: gold-trimmed panel, name banner with type, tribe, colour dot, card number and Active/Rested; Cost / Strength / TP gems (Strength turns green or red when buffed or debuffed and shows "base +N"); a damage bar when hurt; keyword tags and ability text with coloured keyword chips ([Optional], [Counter Attack], [Permanent], [Equip]...). A "Buffs & effects" box lists every current modifier: +/- Strength until end of turn, until end of battle, permanent counters, passive Strength, extra combat damage (+300 from the Sword), granted keywords, damage reduction, restrictions, attached Equipment (names and text), "just recruited" and "ability used this turn".

## New game menu
Two tabs: "Players" and "Rules & decks". Players shows four option cards (Hotseat, Vs the AI, Watch AI vs AI, Online with a friend). The chosen card is highlighted; the others grey out and their sub-options (who goes first, Host/Join) become unclickable. AI strength is only enabled for the two AI modes. Rules & decks groups the settings into Winning and pacing, Combat and board, and Decks; the Start button stays pinned at the bottom.

## Combat feedback (cosmetic)
Floating numbers over a Hire or Captain whenever its remaining Strength changes (red minus for damage, green plus for buffs and healing, larger for bigger changes); an ember burst and a "Destroyed" label where a Hire dies, before it flies to the Wayside; a screen shake and red flash when a Destination is breached (a lighter shake on any Destination hit); and a gold "+N Treasure" pop with a glow on the Treasure box when a player scores. These follow the animation speed setting and are off for Instant speed and reduced motion. They are skipped at turn changes and for debug edits.

## Smooth Hire removal
When a Hire is destroyed, an empty slot is kept where it stood until its flight to the Wayside has finished, then the gap closes with a short slide, so the other Hires no longer jump sideways while the card is still dying.

## Online play with room codes (PeerJS)
Host: New game > Online with a friend > Start. A 5-letter room code appears (Copy code / Copy link). The friend picks Online > Join a friend, types the code (or just opens the link, which ends in #join=CODE) and presses Join. PeerJS's free public server is used only to introduce the two browsers; the game itself then runs directly between them (same lockstep as before). PeerJS 1.5.5 is inlined in the HTML (about 87 KB). If the matchmaking server is down or blocked, "Use manual codes instead" falls back to the earlier copy-and-paste codes. A wrong code reports "No game found" after about 5 seconds. Needs your hosted link or the downloaded file; not the Claude artifact viewer. For testing, window.GQ_PEER_OPTS can point at your own PeerServer.

## Online relay (Ably) - optional, more reliable
If RELAY_KEY (near the top of the online code in the HTML) holds an Ably API key, room codes use Ably's free relay instead of PeerJS: both browsers connect to Ably, which forwards every action between them, so it works on any network (no direct link needed). Channel name gq-CODE, presence tells the host when the friend arrives, messages over 24 KB (the starting state) are split into chunks. With RELAY_KEY empty the PeerJS path is used as before; manual codes remain the last fallback. Tested only against a local stand-in for Ably, not the real service. Use a key limited to channel gq-* with Publish, Subscribe and Presence only, because the key is visible to anyone who opens the page.

## Phone: hand kept above the bottom edge
- On phones the page height now follows the visible screen height (`--vh`, from `visualViewport`), and the board keeps 16px free at the bottom so a browser bar or home indicator can't cover your hand.

## Online play through your own Cloudflare relay
- Replaced the Ably path with a small Cloudflare Worker (folder `relay/`: `worker.js`, `wrangler.toml`). One room per code; the first player in is the host, the second is the guest; moves are passed along as they are.
- The game connects when `RELAY_URL` (near the online code in the HTML) is set to the worker address. With it empty the game still uses PeerJS, then manual codes.
- The worker only accepts connections from `https://juun-llana.github.io` and from localhost. To allow another site, add it to `ALLOWED` in `worker.js`.
- Room codes that don't exist say "No game found"; a third player says "That room is already full"; if the host leaves, the guest sees "Your friend disconnected."
- Tested locally against the worker (wrangler dev): host code, join by code, join by link, 14 and 16 turns with identical state on both sides, bad code, third player, host leaving.

## Phone: no pinch-zoom or panning
- On phones the page is locked in place: pinch-zoom is turned off (viewport settings, gesture blocking, `touch-action: pan-x pan-y`) and the page can no longer be dragged around. Cards are still inspected with the Inspect button.

## Charhound now destroys 700 or less (ST01-007)
`[Auto] [Once Per Turn] When this card's strength is increased by your card effect: Choose up to one hire in your opponent's Battleground with 700 or less strength and destroy it.` (was 500). Everything else is unchanged. The Standard and Smart AI now count a boost aimed at an unused Charhound as a kill of the best opposing Hire with 700 or less Strength. Test 70c now uses a 700 Hire.
Note: Swift effects (Lava Bat) can only be used inside an Effect Window (after an attack is declared, or while a trigger is on the stack). A plain recruit with no [On Recruit] effect opens no window, so Lava Bat cannot respond to it on the opponent's turn.

## Every recruit opens an Effect Window
After any Hire is recruited (and its [On Recruit] triggers have resolved) an Effect Window opens, like after an attack: both players may use [Swift] effects (Lava Bat and so on) before the game goes on. The window passes by itself when neither player has anything that can respond, so it only stops the game when someone really has a response. The recruiter gets priority first, then the other player.
This is what makes the Lava Bat + Charhound gate work: with both Active, a Hire with 700 or less Strength that the opponent recruits can be destroyed (Swift: rest Lava Bat, +100 to Charhound, Charhound's trigger destroys it). Charhound is still once per turn, so it stops one Hire per turn.
Side effect: a player holding an Active Lava Bat is asked "Activate an effect?" after each of their own recruits too. The AI passes in this window (it has no gate logic yet). Tests 70m to 70o. The suite is 224 PASS.

## Swift prompt switch
A switch ("Swift prompt", just "Swift" on phones) sits next to Menu, Undo and New. On by default. It takes effect immediately and is remembered on the device (`gq.swp`).
- On: unchanged. When you hold priority in an Effect Window and can respond, the "Activate an effect?" notice appears.
- Off: no notice. A window where you could respond is passed for you straight away, so Swift effects and Counter Attacks (Blazing Parry) are skipped until you turn it back on. Windows where you have nothing to play behave as before. Turning it off while a notice is open closes it and passes.
- It only affects the device you flip it on. In online games each player has their own switch (the pass is sent like any other move).

## Fixed: turn strip on desktop
The new-game menu's option cards used the class `mc`, which the turn strip also uses (Ready/Draw/Main/End chips and End turn). The menu's styles stacked the strip vertically, so on desktop Menu, Undo, New and End turn were pushed out of view. The menu cards are now `opc`. Phones were not affected. Also reworded the Online option text ("Play over the internet with a room code.").

## Online games survive a dropped connection and a reload
**Relay (worker.js, must be redeployed):** each seat is claimed by a secret key the player's browser makes, so only that player can take it back. A player dropping no longer ends the room: the other player stays connected and is told "friend is away", and is told again when they return. A new connection from the same player replaces the old one. An empty room is forgotten after 30 minutes.
**Game:**
- A lost connection reconnects by itself (retries every 1 to 5 seconds, also right away when the tab comes back to the front or the network returns). A ping every 20 seconds notices dead connections that the phone did not report.
- While you or your friend are away, moves are blocked with a message ("Your friend is away. Waiting for them to come back…" / "Reconnecting…") so the two games cannot drift apart.
- When both are back they swap move counts (`hello`). The side that is ahead sends its whole state (`sync`), so a move that was lost in the drop is repaired.
- The game is saved on the device after every move (and when the page is hidden). After a reload or after the phone killed the tab: opening the same invite link rejoins automatically, and opening the page normally shows "Online game in progress, Rejoin / Forget" at the top of the New game box. The save is dropped when the game ends, on Forget, or on New.
- Saves older than 6 hours are ignored. If the room expired, the game says so and asks you to press New.
Tested with two browsers against a local copy of the worker: drop and auto-reconnect, a move made while the other side was away (blocked), a lost move (resynced), reload of the joiner (auto rejoin), reload of both (Rejoin), Forget, and a stranger trying the room (refused).

## Cards are identified by card number

Every card has a unique `no` (ST01-004 = Lava Bat) and the whole codebase refers to cards by it: target rules use
`no` / `notNo` (were `name` / `notName`), the Karis condition uses the Captain's number (ST01-001), card art is found
by number first (`art/st01-004.png`) then by name, and tests look cards up by number. `GQ.CARD[no]` is the registry;
loading fails on a missing or duplicate number. Old saved games get their numbers filled in by name when loaded.
Placeholder cards use `PH-...` numbers. Crush the Weak has no real number yet (`TEMP-CRUSH`).

## Lavalin Castle (ST01-016)

Red Sustainable, cost 2, 2 copies. Text: [Optional] When your card's strength is increased by your card's effect, rest this card: Recover damage from your destination equal to the increase in strength.
- It goes to the Camp (the existing Sustainable play). The trigger is an optional triggered ability on the Strength event (any of your cards, raised by your own card effect) with the cost "rest this card", so it can trigger once until it readies.
- New: `destination` instruction accepts `n: 'ev'`, meaning the amount from the triggering event (here the Strength increase). It never goes above the Destination's full health.
- New rule: Camp cards ready at the start of their controller's turn, like Crystals and Hires (the Camp was not readied before).
- Deck: Cave Goblin cut from 4 to 2 copies to make room; the Mordanis deck is still 50 cards.
- AI: plays a Castle from hand when it costs no Hire play and none is out yet; it always answers Yes to the optional prompt.
- Tests 72a to 72g.

## Concede, Rematch and the Rules-tab fix

- **Concede** is an engine action (`{t:'concede', pi}`), so it works online like any move: the other player wins at once, the log says who conceded, and open Effect Windows are cleared. The button sits next to Menu / Undo / New and needs two presses (the first shows "Sure?" for 4 seconds). It is hidden in AI vs AI. Seat: your own seat online, the human seat against the AI, the player to move in hotseat.
- **Rematch** starts a new game with exactly the same settings, decks, names and AI. It is in the game-over box (now Rematch / New game / View final board) and next to "Game over." on the board. Online, both players must press it (the button shows "Waiting for your friend..." / "Accept rematch"); then the host deals the new game.
- **Rules tab bug fixed:** a bad number on the Rules tab now switches to that tab before the error is shown.
- Tests 73a to 73d.

## Opening mulligan

- Setting `mulligan` (New game > Rules > "Opening mulligan", on by default in the New game box; off in the raw engine defaults so old tests are unaffected). The opening hand was already 5 cards (`handSize`).
- Before turn 1 the game waits in phase `mull`. The first player decides, then the second: Keep, or Mulligan = shuffle the hand back into the deck and draw a fresh hand of the same size (no penalty). Once per game, by nature (it only exists at the start).
- It is the engine action `{t:'mulligan', pi, take, seed}`. The shuffle uses the seed (mulberry32) so both players in an online game get the identical new hand; a mulligan without a seed is refused. While deciding, no other action is allowed.
- AI: keeps a hand with at least two Hires costing 3 or less, otherwise mulligans.
- Tests 74a to 74h.

## First player skips the first draw

The first player does not draw on turn 1 (the resource gain of the draw / resources step still happens; the log says "skips the draw on the first turn"). Setting `firstDraw` (default off) turns the draw back on. Mirror match with the Standard AI: Player 1 wins 57.8% (was 65.6%), 1000 games, with the Player 2 energy marker. Tests 75a, 75b; test 23 updated (5 cards, not 6).

## Laval Captain (ST01-006): official text and art

The card now follows the official printed card: cost 4, Strength 900, "[Optional] When your Destination is breached, rest this card: Recover all damage from your destination." The separate [Once Per Turn] wording was dropped; resting the card is the only limit, and it readies at the start of your turn. Card art added.

## Charhound (ST01-007): card art, Once Per Turn kept

The printed card reads: [Auto] [Once Per Turn] When this card's strength is increased by your card's effect, choose up to 1 hire in your opponent's Battleground with 700 or less strength: Destroy the chosen hire. This matches the game's rules (once per turn, 800 Strength, cost 4). Card art added. (A first version of the card image had no Once Per Turn; it was briefly removed and put back.)

## Karis (ST01-008): printed art

The printed card is named "Crimson Squire, Karis" with “Mordanis” in quotes in its text. Rules unchanged: cost 4, Strength 900, 2 copies. Card art added.

## Mountain Ogre (ST01-009): printed card and art

The printed card says [Optional] [On Block]: This hire gets +200 strength until the end of this turn (was +100 in the game). Cost 4, Strength 900, Ogre, 2 copies. Card art added. The final printed card shows [Blocker] and the On Block effect, matching the game.
(Test numbering: the later tests were renumbered 90 to 94 so no two tests share a number.)


## AI tricks (Standard AI)

Each is a switchable feature (`GQ.AIX.off.add('name')`, or `'name:seat'` for one seat) so it can be A/B tested.

- `batHound`: before attacking, rests an active Lava Bat to give an unused Charhound +100, which triggers the Charhound kill on an opposing Hire with 700 or less Strength. Judged by re-planning the turn with the Hire gone and the Bat Rested.
- `houndPump`: when a +Strength effect (Burgin On Attack, Bat) must pick one of the AI's own Hires, it picks an unused Charhound if a small enough victim exists.
- `slashMain`: with a Hire of 1400+ Strength out, plays Laval Sword Slash in the Main phase on the opposing Hire whose shrink makes the re-planned attacks clearly better (+4 over the best other line).

Measured (Standard AI, mirror, 1600 games, seats swapped): 51.5% for the AI with the tricks, within noise. They fire rarely (Slash 13 times and Bat 33 times per 1600 games).


## Captain: each side uses its own once-per-turn ability

When a Captain Descends it flips into a new card, so its once-per-turn ability is ready again that turn even if the front side already used its own. Mordanis can give +200 from the Captain zone, Descend, then give +300 with the Descended side, all in one turn. Each side is still limited to once per turn, and both ready again on the next turn. Implemented by clearing `used` in the `descend` action (it applies to every Captain). Tests 97a to 97b.


## Balance changes, 15 December

- **Mordanis, Descended side: 2 TP became 1 TP** (1200 Strength unchanged). Captains cannot be targeted by effects, so the scoring power was lowered instead. Test 98a.
- **Lavalin Castle (ST01-016): cost 2 became cost 3.** Its effect (rest: Recover damage equal to the Strength increase) is unchanged. Test 90a.
