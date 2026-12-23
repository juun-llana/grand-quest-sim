# Grand Quest decklist database

Stores every decklist the site sends, in a compact form the computer reads fast. Only an admin can read it back.

## What is stored

- One row per **different** decklist (`decks`): a short byte string (about 30 to 40 bytes for a 50-card deck, made by `src/decklist.js`), its id (a SHA-256 prefix), the Captain, how many times it was sent, first and last time seen, and where it came from (`builder`, `preset`, `game`).
- The same deck split into one row per card (`deck_cards`), so "which cards are played most" and "which cards go together" are single SQL queries.
- Nothing about the player: no name, no address, no account. The rate limiter keeps only a salted hash of the sender, per hour.
- Card numbers become small numbers through `src/cardids.json`. That file only ever grows (`node tools/cardids.js`, run by `tools/ship.js`), so an old decklist can always be read back, even after a card is renamed or changed.

## Set it up once (about 5 minutes)

You need the Cloudflare account that already runs the relay.

1. `cd decks`
2. `npx wrangler d1 create gq-decks` and paste the `database_id` it prints into `wrangler.toml` (an id is not a secret).
3. `npx wrangler d1 execute gq-decks --remote --file=schema.sql`
4. `npx wrangler secret put ADMIN_TOKEN` and type a long random string. This is the admin password. Keep it in a password manager. **Never put it in a file in this repo.** (Optional: `npx wrangler secret put IP_SALT`, any random string.)
5. `npx wrangler deploy`, then give Claude the `https://gq-decks.<name>.workers.dev` address. It goes into `DECKS_URL` in `src/decks-store.js`. Until then the page sends nothing.

Without `ADMIN_TOKEN` the admin side answers 503, so a forgotten secret can never leave it open.

## Reading it (admin only)

```
export GQ_DECKS_URL=https://gq-decks.<name>.workers.dev
export GQ_ADMIN_TOKEN=<the ADMIN_TOKEN>
node tools/deckstats.js stats                 totals, by source, by Captain, most played cards
node tools/deckstats.js card ST02-002         how many decks play it, average copies, cards played with it
node tools/deckstats.js deck <id>             one decklist with card numbers
node tools/deckstats.js export decks.ndjson   every decklist, one line each
node tools/deckstats.js analyze decks.ndjson  offline: card use, pairs, colour mix, Captains
```

Or run SQL straight on the database: `npx wrangler d1 execute gq-decks --remote --command "SELECT ..."`.

## Who can send

Only pages from the game site (and localhost) may send, each decklist must decode exactly and use known cards with a real Captain, and one sender can send 60 an hour. The admin routes send no CORS headers, so no web page can read them.

## When accounts exist

Only `isAdmin()` in `worker.mjs` decides who is an admin. Swap it for a check against the account system; nothing else changes. If decklists should belong to accounts, add an `owner` column to `decks` (a new table keyed by deck id and owner, since the same deck can have many owners).

## Adding a deck builder

Call `GQDecks.submit({ captain: 'ST02-001', cards: { 'ST02-002': 4, ... } }, 'builder')` when a deck is saved. Card numbers only, never names.

## Tests

`node tests/run.js` covers the codec, the Worker (against a real SQLite database standing in for D1) and the page side (`D1` to `D17`). It was also run once against Cloudflare's local runtime (`wrangler dev`) to check D1 itself.
