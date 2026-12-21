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
- The yellow (Ciradyn) deck grows toward 50: new cards are added on top, and no placeholders are cut.
- The Cards page is updated for every card added. It builds itself from the decks, so adding a real (non-`PH-`) card covers it.

## Rules
- Summoning sickness stays ON.
- Swift is a timing keyword, not haste.
- Priority recruit means recruiting without paying the cost. Normal recruit means paying the cost. Keep the two distinct.
- No game clock, no breach-draw rule, and no Battleground cap.

## Shipping
- Run `node tools/ship.js` after every change: it pulls, runs the tests, audits the decks against these rules, builds the page, scans it for secrets, writes the effects doc and the hosted-page file. Add `--commit "message"` (and `--push`) once it says READY.
