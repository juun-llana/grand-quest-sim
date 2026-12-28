# Quest Fingering A (Grand Quest playtest simulator)

A card-game playtest simulator: play against an AI, watch AI games, or play a friend online.
Open `index.html` in a browser to play. It is one self-contained page and needs no server.

## Where things live

`index.html` is **built**. Do not edit it by hand. Edit the files in `src/`, then run the build.

| File in `src/` | What it holds |
| --- | --- |
| `index.html` | The page shell. Each `{{file}}` in it is replaced by that file when building. |
| `styles.css`, `theme.css`, `mobile.css`, `landing.css`, `makeover.css` | All styling. `mobile.css` is the phone layout. `makeover.css` is the "Twilight Arena" look, scoped under `body.mk`; Menu > Display > New look switches it off to give the classic look. |
| `engine.js` | The rules engine `GQ`: card data, core rules, the effects engine, the AIs, save-state migration. No screen code. |
| `tests.js` | The rules acceptance tests (`runTests`). |
| `ui-state.js` | Screen state, layout mode, preferences. |
| `net.js` | Online play: Cloudflare relay (reconnect, rejoin), PeerJS room codes, manual codes. |
| `ui-dispatch.js` | `D(action)`, the one place the screen sends a move to the engine. |
| `art-data.js`, `art.js` | The built-in card art (large) and the code that picks art for a card. |
| `cards.js`, `table.js` | Drawing cards, the hover preview, one player's half of the table. |
| `drawer.js`, `menus.js` | The side menu and the card pop-up menus. |
| `arrow.js`, `fx.js` | The attack arrow and all animation and feedback effects. |
| `render.js` | The main `render()`, dialogs (New game, win), starting a game, AI driver. |
| `events.js` | Click, keyboard and touch handling. |
| `help.js`, `init.js` | The in-game rules text and the startup code. |
| `vendor/peerjs.min.js` | PeerJS 1.5.5 (MIT), inlined for the room-code fallback. |

All the `.js` files are joined in that order into one script, so they share names like one big file.
The order is the order in `src/index.html`.

## Everyday commands

```
node build.js     # rebuild index.html from src/
node tests/run.js # run the rules tests (about a minute, no browser needed)
```

To also write the page somewhere else: `node build.js --out path/to/copy.html`.
`build.js` checks every script file for typos first and names the file if there is one.

## Online play

`relay/` is the small Cloudflare Worker that passes moves between two players. See `relay/README.md`.
The game finds it through `RELAY_URL` in `src/net.js`.

## Notes

`GRAND-QUEST-EFFECTS.md` is the current reference for the rules, every card, the AIs and the tools. It is generated: run `node tools/effectsdoc.js` after changing a card or rule (the prose lives in `tools/effectsdoc.js`).

## Formatting

The code is formatted with Prettier (settings in `.prettierrc.json`). After editing, run:

    npx prettier --write "src/*.js" "src/*.css"

then `npm run build` and `npm test`. `src/art-data.js` and `src/vendor/` are left alone on purpose.
Each source file starts with a comment saying what it is for, and every function has a one-line comment above it.

## Cards are identified by card number

Every card has a unique number in its `no` field (for example `ST01-004` is Lava Bat). Use the number,
never the name, anywhere the code needs to point at a card: target rules (`no` / `notNo`), conditions,
art file names (`art/st01-004.png`; the card name still works as a fallback), deck lists and tests.
`GQ.CARD['ST01-004']` returns a card's definition. The game refuses to load if a card has no number or two
cards share one, and tests 71a to 71f check this. Numbers starting `PH-` are placeholders for cards that do not
exist yet. A `TEMP-` number would mark a card whose real number is not known yet (there are none now).
Names can still be changed freely: they are only what the player reads.


## Errata overlay and Flip

`src/errata.js` patches an old card image on screen when a card's cost, Strength, TP, name or rules text changed and the image has not been redrawn yet. Add one line keyed by card number (`'ST01-016': { cost: 4 }`; `'ST01-001-b'` is the Captain's flipped side). The numbers are the printed ones. The build stops if an errata cost, Strength or TP disagrees with `engine.js`, so change the card there too. When the new image arrives, put it in `art-data.js` and delete that line. Players can switch every patch off under Menu > Display > Errata overlay.

The Captain's hover preview has a Flip button (on a phone, it is in the Captain's tap menu) that shows the Descended side of the Captain, in the zone and in the preview. It is only a view: it changes nothing in the game.

## Testing the AI

`node tools/match.js N seed A B` plays N games between two AIs (seats alternate) and prints wins with a 95% interval. AI names: `std`, `aggro`, `s2:K:margin` (the Smart AI: K guessed worlds per move), `sage:K:K1:caution` (the Sage AI, see below), plus the old `smart` and `mc`/`wr` search experiments. Run two copies for the two CPU cores. The Smart AI picks its next move by playing each candidate out to the end of the game against sampled hidden cards, then replans after every action. It wins about 78% against Standard and 86% against Aggressive. The older whole-turn search (`aiSearch`) lost to Standard because it committed to a fixed plan for the whole turn; it is kept only for its tests.

## Value trading

The AIs spend a removal spell cost for cost (`removalTax` in `src/engine.js`): a cost-4 spell on a cost-1 Hire is marked down by the 12 points the trade loses (the AI counts 4 points per cost). The mark-down is waived, and the flat price of spending a card with it, when the target is a real threat: it is strong enough to breach the AI's Destination, the AI's Destination is already at 0, or the opponent is within 10 Treasure of winning. Smart and Sage never even try a bad trade. `aiTrade` in the rules config scales the mark-down (1 by default, 0 turns it off).

## Blue (Falwyn)

The blue deck is a placeholder deck so far: **Falwyn** (card `PH-FALWYN` until his real number is known, Destination `PH-DEST-BLUE`) and 50 placeholder Hires. His ability, and the first rule for Hires in the Camp, are in `GRAND-QUEST-EFFECTS.md` section 7b. The engine side is `sendToCamp` and `returnFromCamp` in `src/engine.js`. The real blue cards wait on rules for Push and the Camp.

## The Sage AI

Sage is Smart plus two things (`aiSage` in `src/engine.js`). Pick it in New game > AI strength; it is off by default.

1. **It guesses your deck.** Every deck it has heard of is a guess: the decks of the game plus `src/metadecks.json`. Each guess is scored by how well it explains the cards you have shown (field, Keep, discard, exile), so after two or three cards it is nearly sure. It deals your unseen cards from the guessed deck into an imagined hand and library; it never reads your real hand or library.
2. **It checks your threats.** For each card that could hurt it (a removal, damage, Rest, a Swift pump, a Counter Attack, an On Recruit removal) and that you can pay for, it knows the chance you hold it. For its best few moves it plays the turn through in a world where you really hold that card, and marks the move down by the worst threat (weighted by its chance) and by the average threat. `caution` (default 1) sets how big the mark-down is; 0 turns the check off.

The page cannot read the deck database (it is admin-only, and the admin token must never be in the page). To teach Sage the decks people really play: `node tools/deckstats.js export decks.ndjson`, then `node tools/metadecks.js decks.ndjson 40`, then ship. The two built-in decks are always known.

## Game logs and analysis

When a game ends, the Game over box (and the line under the board) has **Download log** and **Copy log**. Either gives one JSON file for that game: both players, decks and Treasure, who went first, who won and why, the rules used, a list of events with card numbers (recruits, charges, attacks, breaches, effects, mulligans) and the raw log. Online, both players can download it; the file has the game id, so the same game is counted once.

Download does not work inside the Claude artifact viewer. Use the GitHub Pages page or the downloaded HTML file (Copy log works as a fallback where the clipboard is allowed).

Put the files in a folder and run:

```
node analyze/analyze.js logs/                          # report in the terminal
node analyze/analyze.js logs/ --csv cards.csv          # per-card table for a spreadsheet
node analyze/analyze.js logs/ --mode online --humans   # only online games with a person in them
node analyze/simulate.js 1000 logs-sim standard        # play 1000 computer games into a folder (standard, aggro or smart)
```

The report gives win rate by who went first and by seat, by player type and deck, game length, breaches, and for each card how often it is played, charged, used and destroyed, plus the win rate of players who played it. "Win% played" shows what goes with winning, not what causes it.

`GQ.record(state, meta)` in `src/engine.js` builds the record. Lines in the log that belong to one player (`[activate]`, `[resolve]`, destroyed) store that player's seat in `s.lseat`, so effects on the opponent's turn are credited to the right player.

## Landing page and card list
The page opens on a landing page (`src/landing.js`, `src/landing.css`) with Play (the simulator) and Cards (every card in the red deck with its full text, an Errata badge and the errata overlay applied). `ui.view` is `home`, `cards` or `game`; `render()` hands the screen to `landingRender()` unless it is `game`. An invite link, a saved online game or `#play` in the address skips straight to the game. The New game box and the Cards page have Home buttons.
