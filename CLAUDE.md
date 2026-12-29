# Grand Quest simulator: working preferences

Saved with Task Observer. These are standing rules for this project.

## How to work
- Run win-rate stats only when asked.
- Keep replies short and plain.
- Answers to design questions are text only. Do not implement an idea until the user says go ahead, and never implement an idea the user rejected.
- Every approved change is built and tested, then: delivered with SendUserFile (the HTML and GRAND-QUEST-EFFECTS.md), updated on the hosted artifact, and pushed to GitHub.
- Say the artifact was "created" or "updated", never "published".
- Never put secrets or keys in the page or the repo.

## Cards and decks
- Never invent cards or card numbers. Placeholders use `PH-` numbers.
- Identify cards by card number (`no`), never by name, in code.
- Mordanis stays at 50 cards plus the Captain.
- The yellow (Ciradyn) deck grows toward 50: new real cards replace `PH-` placeholders so the deck stays at 50.
- The Cards page is updated for every card added. It builds itself from the decks, so adding a real (non-`PH-`) card covers it.

## Starter-deck pairs (copy ratios)
Cards designed as a pair keep the same number of copies in each deck: Mordanis/Ciradyn, Cave Goblin (ST01-002)/Cloud Hatchling (ST02-002), Blazing Parry (ST01-013)/Defend the Weak (ST02-013), Laval Sword (ST01-018)/Sunblade (ST02-018), Goblin Brute (ST01-010)/Sunblade Knight (ST02-009), Lava Slide (ST01-016)/Giant Thunderstorm (ST02-016), Karis (ST01-008)/Skyfall Dragon (ST02-008), Salem (ST01-011)/Simeon (ST02-012), Mountain Ogre (ST01-009)/Stratos Colossus (ST02-010), Crush the Weak (ST01-015)/Severance (ST02-015 until its real number is given). These are the only pairs. Unpaired yellow cards are 4 copies, except Stratos Castle (ST02-017) and Revitalization (ST02-014), which are 2 each; `PH-` placeholders only fill to 50 (Severance is a PH- card with 2 copies until its real number arrives). Reference only: it does not change any rule or AI.

## Rules
- Summoning sickness stays ON.
- Swift is a timing keyword, not haste.
- Priority recruit means recruiting without paying the cost. Normal recruit means paying the cost. Keep the two distinct.
- No game clock and no Battleground cap. Draw on breach (the breached player draws 1 card) is ON by default, with a tick box in the New game box to turn it off.

## Shipping
- Run `node tools/ship.js` after every change: it pulls, runs the tests, audits the decks against these rules, builds the page, scans it for secrets, writes the effects doc and the hosted-page file. Add `--commit "message"` (and `--push`) once it says READY.

## Change checklist (read before every change, then tick each line)
Every request touches more than one place. Before saying "done", go through the list for the kind of change it was.

**Any card change (new card, errata, number or text edit)**
1. Card data in `src/engine.js`: the card's own entry AND its `n` (copies) in the deck list. Identify the card by `no`.
2. Deck size: Mordanis stays 50 + Captain. Yellow stays 50: new real cards replace `PH-` placeholders (`PH_FILL`), never go above 50.
3. Tests in `src/tests.js`: update the old asserts (strength, cost, copies, deck size, `YN`) and add a test that checks real behaviour, not a vacuous pass.
4. Effects doc: edit that card's line in `tools/effectsdoc.js` (it generates `GRAND-QUEST-EFFECTS.md`).
5. Help text in `src/help.js` if a rule or keyword changed.

**Errata (a printed number or text changes on a card that already has official art)**
6. Change the card in `engine.js` AND add its line to `ERRATA` in `src/errata.js` (keyed by card number, `-b` for a Captain's back; printed TP, not scaled). The build stops if they disagree.
7. Cards with no art yet need no overlay: the card is drawn from the engine data. Say so in the reply. Check `src/art-data.js` first (keys are lowercase, e.g. `st02-003`). `tools/ship.js` fails if a card with art differs from `tools/printed.json` and has no errata line.
8. When new art arrives, put it in `src/art-data.js` and delete that card's `ERRATA` line.

**Card art**
9. Art goes in `src/art-data.js`; add the card's printed cost/str/tp to `tools/printed.json` (ship fails without it); check the Cards page shows it; remove any errata line for that card.

**Decklist database (`decks/`, `src/decklist.js`, `src/cardids.json`)**
- `src/cardids.json` maps every card number to a small number. It only ever GROWS, never renumber or delete. `tools/ship.js` adds new cards to it; commit it with the card.
- Decklists are stored by card number, never by name. Never put `ADMIN_TOKEN`, `IP_SALT` or any key in the repo or the page; they are Worker secrets.
- A deck builder must call `GQDecks.submit(deck, 'builder')` when a deck is saved. Changing the codec format needs a new version byte, never an edit of version 1.

**Always last**
10. `node tools/ship.js --commit "msg" --push` and wait for READY; update the hosted artifact; SendUserFile the HTML and `GRAND-QUEST-EFFECTS.md`.
11. In the reply, name which of the places above were updated, and which were skipped and why.
