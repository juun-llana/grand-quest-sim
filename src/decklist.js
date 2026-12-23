/* Decklist codec: turns a decklist into a few bytes the computer can store and read fast, and back.
   Used by the page (src/decks-store.js), the Worker (decks/worker.mjs) and the tools. Not meant to be read by a person.

   A decklist is { captain: 'ST02-001', cards: { 'ST02-002': 4, ... } } (card numbers, never names).
   Card numbers become small numbers through src/cardids.json, which only ever grows (tools/cardids.js), so an old
   saved decklist can always be decoded.

   Format v1 (all numbers are varints, 7 bits per byte, low bits first):
     [1]  [captain id]  [how many different cards]  then for each card, sorted by id:  [card id] [copies]
   One decklist has exactly one byte string, so the same deck always gets the same id (a SHA-256 prefix). */
(function (root) {
  'use strict';
  const VERSION = 1,
    MAX_BYTES = 512,
    MAX_KINDS = 120,
    MAX_COPIES = 99;
  const putVar = (a, n) => {
    while (n >= 128) {
      a.push((n % 128) | 128);
      n = Math.floor(n / 128);
    }
    a.push(n);
  };
  const getVar = (b, p) => {
    let n = 0,
      m = 1;
    for (let i = 0; i < 5; i++) {
      if (p.i >= b.length) throw new Error('decklist is cut short');
      const x = b[p.i++];
      n += (x & 127) * m;
      if (x < 128) return n;
      m *= 128;
    }
    throw new Error('decklist number is too long');
  };
  // deck -> Uint8Array. ids is the card number -> id map from cardids.json.
  function encode(deck, ids) {
    const idOf = no => {
      const id = ids[no];
      if (!id) throw new Error('unknown card number ' + no);
      return id;
    };
    const kinds = Object.keys(deck.cards || {})
      .map(no => [idOf(no), deck.cards[no]])
      .sort((a, b) => a[0] - b[0]);
    for (const [, n] of kinds) if (!Number.isInteger(n) || n < 1 || n > MAX_COPIES) throw new Error('bad copy count ' + n);
    if (!kinds.length || kinds.length > MAX_KINDS) throw new Error('bad number of different cards');
    const a = [VERSION];
    putVar(a, idOf(deck.captain));
    putVar(a, kinds.length);
    for (const [id, n] of kinds) {
      putVar(a, id);
      putVar(a, n);
    }
    return Uint8Array.from(a);
  }
  // Uint8Array -> { captain: id, cards: [[id, copies], ...] }. Throws on anything that is not exactly what encode makes.
  function parse(bytes) {
    if (!bytes || bytes.length < 4 || bytes.length > MAX_BYTES) throw new Error('decklist has a bad size');
    if (bytes[0] !== VERSION) throw new Error('unknown decklist version ' + bytes[0]);
    const p = { i: 1 },
      captain = getVar(bytes, p),
      k = getVar(bytes, p);
    if (k < 1 || k > MAX_KINDS) throw new Error('bad number of different cards');
    const cards = [];
    let last = 0;
    for (let j = 0; j < k; j++) {
      const id = getVar(bytes, p),
        n = getVar(bytes, p);
      if (id <= last) throw new Error('decklist cards are not in order');
      if (n < 1 || n > MAX_COPIES) throw new Error('bad copy count ' + n);
      cards.push([id, n]);
      last = id;
    }
    if (p.i !== bytes.length) throw new Error('decklist has extra bytes');
    return { captain, cards };
  }
  const invert = ids => {
    const o = {};
    for (const no in ids) o[ids[no]] = no;
    return o;
  };
  // Uint8Array -> { captain: 'ST02-001', cards: { no: copies } } (needs the id map to give numbers back)
  function decode(bytes, ids) {
    const inv = invert(ids),
      d = parse(bytes),
      cards = {};
    if (!inv[d.captain]) throw new Error('unknown captain id ' + d.captain);
    for (const [id, n] of d.cards) {
      if (!inv[id]) throw new Error('unknown card id ' + id);
      cards[inv[id]] = n;
    }
    return { captain: inv[d.captain], cards };
  }
  // The engine's deck array (cards with n, plus the Captain entry with cap: true) -> a decklist.
  function fromDeck(list) {
    const out = { captain: null, cards: {} };
    for (const c of list) {
      if (c.cap) out.captain = c.no;
      else out.cards[c.no] = (out.cards[c.no] || 0) + (c.n === undefined ? 1 : c.n);
    }
    // a card with n: 0 is in the list but not in the deck
    for (const no in out.cards) if (out.cards[no] < 1) delete out.cards[no];
    return out;
  }
  const hex = u8 => Array.from(u8, x => x.toString(16).padStart(2, '0')).join('');
  // Deck id: the first 16 bytes of SHA-256 over the bytes, as 32 hex letters.
  async function hash(bytes) {
    const d = new Uint8Array(await root.crypto.subtle.digest('SHA-256', bytes));
    return hex(d.slice(0, 16));
  }
  const toB64 = u8 => {
    let s = '';
    for (const x of u8) s += String.fromCharCode(x);
    return (root.btoa ? root.btoa(s) : Buffer.from(s, 'binary').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const fromB64 = t => {
    const s = t.replace(/-/g, '+').replace(/_/g, '/'),
      bin = root.atob ? root.atob(s) : Buffer.from(s, 'base64').toString('binary');
    return Uint8Array.from(bin, ch => ch.charCodeAt(0));
  };
  const api = { VERSION, MAX_BYTES, encode, parse, decode, fromDeck, hash, toB64, fromB64, invert };
  root.GQDeck = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
