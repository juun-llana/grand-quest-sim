/* Sends decklists to the deck store (the Worker in decks/). Used by the page.
   - Does nothing at all if DECKS_URL (or window.GQ_DECKS_URL) is empty, so the page works the same without it.
   - Never throws and never makes the game wait: a failed send is simply forgotten and tried again next time.
   - A browser sends each different decklist once (it remembers the ids it already sent in localStorage).
   - No names, no accounts, no addresses: only the card numbers and copy counts.
   A deck builder, when there is one, calls GQDecks.submit({ captain: 'ST02-001', destination: 'ST01-019', cards: { 'ST02-002': 4, ... } }, 'builder'). */
const GQDecks = (() => {
  const DECKS_URL = 'https://gq-decks.grand-quest.workers.dev'; // the deck store (see decks/README.md)
  const KEY = 'gq.decks.sent',
    url = () => (window.GQ_DECKS_URL || DECKS_URL || '').replace(/\/+$/, '');
  const sent = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || '[]');
    } catch (e) {
      return [];
    }
  };
  const remember = id => {
    try {
      localStorage.setItem(KEY, JSON.stringify(sent().concat(id).slice(-300)));
    } catch (e) {}
  };
  // Returns true if it sent the decklist, false if it did nothing (not set up, already sent, or it failed).
  async function submit(deck, source) {
    try {
      const base = url();
      if (!base) return false;
      const bytes = GQDeck.encode(deck, window.GQ_CARD_IDS.ids),
        id = await GQDeck.hash(bytes);
      if (sent().includes(id)) return false;
      const r = await fetch(base + '/deck?src=' + encodeURIComponent(source || 'game'), {
        method: 'POST',
        body: bytes,
        headers: { 'content-type': 'application/octet-stream' },
        keepalive: true,
      });
      if (r.status === 200 || r.status === 201) {
        remember(id);
        return true;
      }
    } catch (e) {}
    return false;
  }
  // Both decks of a game that is starting. These are the built-in decks, so they go in as 'preset'.
  function recordGame(S) {
    try {
      if (!url()) return;
      const seen = new Set();
      for (const name of S.cfg.deckSel) {
        if (seen.has(name) || !S.cfg.decks[name]) continue;
        seen.add(name);
        const dest = GQ.DEF.destinations && GQ.DEF.destinations[name];
        submit(GQDeck.fromDeck(S.cfg.decks[name], dest && dest.no), 'preset');
      }
    } catch (e) {}
  }
  return { submit, recordGame };
})();
