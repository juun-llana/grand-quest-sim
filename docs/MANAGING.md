# Managing Grand Quest yourself

Everything here can be done from PowerShell on your own computer. The only things that still need Claude are the card-rules code, the hosted artifact on claude.ai, and anything you want designed.

Your project folder: `C:\Users\John C\Home\grand-quest-sim\grand-quest-sim`
To open a terminal there: open the folder in File Explorer, click the address bar, type `powershell`, press Enter.

## 1. What lives where

| Piece | Where | What it does |
|---|---|---|
| The code | GitHub: `juun-llana/grand-quest-sim` | The one true copy of everything |
| The public site | GitHub Pages: juun-llana.github.io/grand-quest-sim | Serves `index.html` from the repo. Updates by itself a minute or two after a push |
| The private copy | Claude artifact (claude.ai) | Only Claude can update it. Optional, the public site is the real one |
| Online play relay | Cloudflare Worker `gq-relay` (folder `relay/`) | Connects two players. Holds nothing |
| Deck store | Cloudflare Worker `gq-decks` + D1 database `gq-decks` (folder `decks/`) | Stores decklists. Admin-only reading |

## 2. Everyday commands

Run these from the project folder.

```
git pull                      get the latest (do this first, always)
node tools/ship.js            check everything: tests, deck rules, build, secret scan. Must end with READY
node tools/ship.js --commit "what I changed" --push     the same, then save and upload to GitHub
```

- If it says anything other than READY, read the lines starting with `FAIL` or `NOT READY`. They name the problem.
- After a push, the public site updates by itself. Give it a couple of minutes and hard-refresh (Ctrl+F5).
- The first push asks you to sign in to GitHub in a browser window. That's normal.
- `node tests/run.js` runs only the tests. All lines should say PASS.

## 3. Changing cards

Card data is in `src/engine.js`. **Always read the "Change checklist" in `CLAUDE.md` first.** It lists everything a card change touches: copies, deck size, tests, the effects doc, errata for cards with art, and the decklist registry.

Simple edits (a Strength number, a cost) are safe to do yourself if you also:
1. Change the matching test in `src/tests.js` (it will fail until you do, which is how you know).
2. Run `node tools/ship.js`. If it says READY, you're fine.

New abilities that don't exist yet need real code. Ask Claude for those.

## 4. The deck database

### Look at the data
```
$env:GQ_DECKS_URL="https://gq-decks.grand-quest.workers.dev"
$env:GQ_ADMIN_TOKEN="<your admin password>"
node tools/deckstats.js stats
node tools/deckstats.js card ST02-002
node tools/deckstats.js export decks.ndjson
node tools/deckstats.js analyze decks.ndjson
```
Those two `$env:` lines only last for that PowerShell window. Don't save the password in a file in the project.

### Ask your own questions (SQL)
```
cd decks
npx wrangler d1 execute gq-decks --remote --command "SELECT COUNT(*) AS different_decks, SUM(times) AS total_sent FROM decks"
npx wrangler d1 execute gq-decks --remote --command "SELECT card, COUNT(*) AS decks, SUM(n) AS copies FROM deck_cards GROUP BY card ORDER BY decks DESC LIMIT 20"
```
SQL shows cards as small numbers, not card numbers. `src/cardids.json` is the key (`"ST02-002": 38` means card 38). `deckstats.js` does that translation for you.

You can also browse it in the Cloudflare dashboard: Storage & Databases, then D1, then `gq-decks`.

### Back it up
```
cd decks
npx wrangler d1 export gq-decks --remote --output=backup.sql
```
Keep `backup.sql` somewhere safe (not in the project folder, it would end up on GitHub). To go back to an earlier moment, D1 also has Time Travel: `npx wrangler d1 time-travel info gq-decks`. Check how many days your plan keeps.

### Rotate or reset the admin password
```
cd decks
npx wrangler secret put ADMIN_TOKEN
```
Type a new long random value. The old one stops working immediately. Do this if you ever lose it or paste it somewhere it shouldn't be.

## 5. Redeploying the Workers

Only needed if the code in `decks/` or `relay/` changed (Claude will say so).
```
git pull
cd decks
npx wrangler deploy
```
For the relay, `cd relay` instead. If it says you're not logged in: `npx wrangler login`.

## 6. When something breaks

| You see | It means | Fix |
|---|---|---|
| `git` or `node` "not recognized" | Program missing, or window opened before installing | Install it, open a new PowerShell window |
| `NOT READY` from ship | A test, a deck rule or the secret scan failed | Read the line above it; it names the file and the problem |
| Stats says **401** | Wrong admin password | Retype it, or rotate it (section 4) |
| Stats says **503** | The `ADMIN_TOKEN` secret isn't set | `npx wrangler secret put ADMIN_TOKEN` |
| Stats shows 0 decks | Nothing has been sent yet | Open the GitHub Pages site and start a game. Each deck sends once per browser, so use a new browser or private window to resend |
| Nothing arrives from the site | Blocked origin, or an old page | Open the browser's developer tools (F12), Network tab, start a game, look for a `deck` request and its status. 403 means the site's address isn't allowed in `decks/worker.mjs` |
| A 429 | One sender sent over 60 decklists in an hour | Wait an hour; it's the spam limit |
| The site shows old content | Cache or Pages still building | Hard-refresh (Ctrl+F5), wait two minutes |
| `git pull` says local changes would be overwritten | You edited a file that changed on GitHub too | `git stash`, `git pull`, then `git stash pop` |

## 7. Rules that keep you safe

- **Never put a password, token or key in a file in this folder** or in a chat. The repo is public. Secrets live only in Cloudflare (`wrangler secret put`).
- `src/cardids.json` only ever grows. Never edit or delete lines in it, or saved decklists change meaning.
- Always `git pull` before you start, and run `node tools/ship.js` before you push.
- If you're unsure, run `node tools/ship.js` without `--push`. It changes nothing online.
- Cloudflare's free plan comfortably covers this project's traffic. Check the pricing page before the site gets much bigger.

## 8. What to ask Claude for

Card abilities that need new code, card art, the hosted claude.ai copy, new site features, and anything you want reviewed. Say which file or error you're looking at, and paste the exact message.
