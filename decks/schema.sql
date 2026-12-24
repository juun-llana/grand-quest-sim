-- Grand Quest decklist store (Cloudflare D1 / SQLite). Safe to run more than once.
-- decks: one row per different decklist (the same deck sent again only raises "times").
--   destination is 0 for an old decklist that had none. blob is the compact decklist from src/decklist.js; id is a SHA-256 prefix of it.
-- deck_cards: the same deck split into one row per card, so "which cards are played most / together" is one SQL query.
CREATE TABLE IF NOT EXISTS decks (
  id         TEXT PRIMARY KEY,
  blob       BLOB NOT NULL,
  captain    INTEGER NOT NULL,
  destination INTEGER NOT NULL DEFAULT 0,
  size       INTEGER NOT NULL,
  first_seen INTEGER NOT NULL,
  last_seen  INTEGER NOT NULL,
  times      INTEGER NOT NULL DEFAULT 1,
  source     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS decks_captain ON decks (captain);
-- a Captain and Destination together are the "pair" the card statistics are grouped by
CREATE INDEX IF NOT EXISTS decks_pair ON decks (captain, destination);
CREATE INDEX IF NOT EXISTS decks_last ON decks (last_seen);
CREATE TABLE IF NOT EXISTS deck_cards (
  deck_id TEXT NOT NULL,
  card    INTEGER NOT NULL,
  n       INTEGER NOT NULL,
  PRIMARY KEY (deck_id, card)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS deck_cards_card ON deck_cards (card, deck_id);
-- rl: how many decklists one sender (a salted hash, never the address) sent in one hour.
CREATE TABLE IF NOT EXISTS rl (
  k TEXT NOT NULL,
  w INTEGER NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (k, w)
) WITHOUT ROWID;
