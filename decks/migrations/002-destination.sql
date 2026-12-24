-- For a database created BEFORE decklists carried a Destination (schema.sql was the older one). Run once:
--   npx wrangler d1 execute gq-decks --remote --file=migrations/002-destination.sql
-- Decklists stored earlier keep destination 0 ("none"). A brand new database does not need this: schema.sql already has it.
ALTER TABLE decks ADD COLUMN destination INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS decks_pair ON decks (captain, destination);
