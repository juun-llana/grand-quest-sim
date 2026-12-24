// Grand Quest decklist store: a Cloudflare Worker with a D1 database.
// A decklist is a Captain, a Destination and the cards. The Captain + Destination pair is what the card statistics are grouped by.
//   POST /deck?src=builder|preset|game   body = the compact decklist bytes (src/decklist.js). From the game site only.
//   GET  /admin/stats | /admin/export | /admin/deck/<id> | /admin/pair/<captain>/<destination> | /admin/card/<number>   needs  Authorization: Bearer <ADMIN_TOKEN>
// The admin routes send no CORS headers: they are for the command line (tools/deckstats.js), never for a web page.
import GQDeck from '../src/decklist.js';
import CATALOG from '../src/cardids.json' with { type: 'json' };

const ALLOWED = ['https://juun-llana.github.io'];
const SOURCES = ['builder', 'preset', 'game'];
const PER_HOUR = 60; // decklists one sender may send per hour
const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

function originOk(origin, env) {
  if (ALLOWED.includes(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return (env.EXTRA_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean).includes(origin);
}
const cors = origin => ({
  'access-control-allow-origin': origin,
  'access-control-allow-methods': 'POST, OPTIONS',
  'access-control-allow-headers': 'content-type',
  'access-control-max-age': '86400',
  vary: 'origin',
});
const toBytes = v => (v instanceof Uint8Array ? v : v instanceof ArrayBuffer ? new Uint8Array(v) : Array.isArray(v) ? Uint8Array.from(v) : new Uint8Array(0));
const toBuf = u8 => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
const sha = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));

// Admin check. Accounts are not a thing yet: one secret token. When they are, only this function changes.
async function isAdmin(req, env) {
  if (!env.ADMIN_TOKEN) return null; // not configured: admin is switched off
  const m = /^Bearer (.+)$/.exec(req.headers.get('authorization') || '');
  if (!m) return false;
  const a = await sha(m[1]), b = await sha(env.ADMIN_TOKEN);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function store(req, env, url, catalog, now) {
  const origin = req.headers.get('origin') || '';
  if (!originOk(origin, env)) return json({ error: 'not allowed from this site' }, 403);
  const h = cors(origin);
  const src = SOURCES.includes(url.searchParams.get('src')) ? url.searchParams.get('src') : 'game';
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > GQDeck.MAX_BYTES) return json({ error: 'too big' }, 413, h);
  // The bytes must be exactly a well-formed decklist whose cards are all known, and the captain a real captain.
  let deck, size = 0;
  try {
    deck = GQDeck.decode(bytes, catalog.ids);
    if (!catalog.captains.includes(deck.captain)) throw new Error('not a captain');
    if (deck.destination && !catalog.destinations.includes(deck.destination)) throw new Error('not a destination');
    for (const no in deck.cards) size += deck.cards[no];
    if (size < 1 || size > 200) throw new Error('bad deck size');
  } catch (e) {
    return json({ error: 'not a valid decklist: ' + e.message }, 400, h);
  }
  const id = await GQDeck.hash(bytes);
  // Rate limit by a salted hash of the sender address (the address itself is never stored).
  const ip = req.headers.get('cf-connecting-ip') || 'local';
  const k = GQDeck.toB64(await sha((env.IP_SALT || 'gq') + ip)).slice(0, 22), w = Math.floor(now / 3600000);
  const r = await env.DB.prepare('INSERT INTO rl (k, w, n) VALUES (?, ?, 1) ON CONFLICT (k, w) DO UPDATE SET n = n + 1 RETURNING n').bind(k, w).first();
  if (r && r.n > PER_HOUR) return json({ error: 'too many decklists, try again later' }, 429, h);
  if (r && r.n === 1) await env.DB.prepare('DELETE FROM rl WHERE w < ?').bind(w - 2).run();
  const had = await env.DB.prepare('SELECT 1 AS x FROM decks WHERE id = ?').bind(id).first();
  const ids = Object.keys(deck.cards).map(no => catalog.ids[no]);
  const stmts = [
    env.DB.prepare(
      'INSERT INTO decks (id, blob, captain, destination, size, first_seen, last_seen, times, source) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?) ' +
        'ON CONFLICT (id) DO UPDATE SET times = times + 1, last_seen = excluded.last_seen'
    ).bind(id, toBuf(bytes), catalog.ids[deck.captain], deck.destination ? catalog.ids[deck.destination] : 0, size, now, now, src),
  ];
  if (!had)
    for (const no in deck.cards)
      stmts.push(env.DB.prepare('INSERT OR IGNORE INTO deck_cards (deck_id, card, n) VALUES (?, ?, ?)').bind(id, catalog.ids[no], deck.cards[no]));
  await env.DB.batch(stmts);
  return json({ id, new: !had, cards: ids.length }, had ? 200 : 201, h);
}

async function admin(req, env, url, catalog) {
  const ok = await isAdmin(req, env);
  if (ok === null) return json({ error: 'admin is not set up (no ADMIN_TOKEN secret)' }, 503);
  if (!ok) return json({ error: 'no' }, 401);
  const inv = GQDeck.invert(catalog.ids), name = id => inv[id] || '#' + id;
  const p = url.pathname;
  if (p === '/admin/stats') {
    const tot = await env.DB.prepare('SELECT COUNT(*) AS decks, COALESCE(SUM(times), 0) AS sent, MIN(first_seen) AS first, MAX(last_seen) AS last FROM decks').first();
    const src = await env.DB.prepare('SELECT source, COUNT(*) AS decks, SUM(times) AS sent FROM decks GROUP BY source').all();
    const cap = await env.DB.prepare('SELECT captain, COUNT(*) AS decks, SUM(times) AS sent FROM decks GROUP BY captain ORDER BY sent DESC').all();
    const pair = await env.DB.prepare('SELECT captain, destination, COUNT(*) AS decks, SUM(times) AS sent FROM decks GROUP BY captain, destination ORDER BY sent DESC').all();
    const top = await env.DB.prepare(
      'SELECT dc.card AS card, COUNT(*) AS decks, SUM(dc.n) AS copies, SUM(d.times) AS sent FROM deck_cards dc JOIN decks d ON d.id = dc.deck_id GROUP BY dc.card ORDER BY sent DESC, card LIMIT 25'
    ).all();
    return json({
      ...tot,
      bySource: src.results,
      byCaptain: cap.results.map(r => ({ ...r, captain: name(r.captain) })),
      byPair: pair.results.map(r => ({ ...r, captain: name(r.captain), destination: r.destination ? name(r.destination) : null })),
      topCards: top.results.map(r => ({ ...r, card: name(r.card) })),
    });
  }
  if (p === '/admin/export') {
    const after = Math.max(0, parseInt(url.searchParams.get('after') || '0', 10) || 0);
    const limit = Math.min(2000, Math.max(1, parseInt(url.searchParams.get('limit') || '1000', 10) || 1000));
    const rows = await env.DB.prepare('SELECT rowid AS rid, id, blob, times, first_seen, last_seen, source FROM decks WHERE rowid > ? ORDER BY rowid LIMIT ?').bind(after, limit).all();
    const list = rows.results;
    return json({
      rows: list.map(r => ({ id: r.id, b64: GQDeck.toB64(toBytes(r.blob)), times: r.times, first: r.first_seen, last: r.last_seen, source: r.source })),
      next: list.length === limit ? list[list.length - 1].rid : null,
    });
  }
  let m = /^\/admin\/deck\/([0-9a-f]{32})$/.exec(p);
  if (m) {
    const r = await env.DB.prepare('SELECT id, blob, times, first_seen, last_seen, source FROM decks WHERE id = ?').bind(m[1]).first();
    if (!r) return json({ error: 'no such deck' }, 404);
    return json({ id: r.id, times: r.times, first: r.first_seen, last: r.last_seen, source: r.source, deck: GQDeck.decode(toBytes(r.blob), catalog.ids) });
  }
  m = /^\/admin\/pair\/([A-Za-z0-9-]{3,20})\/([A-Za-z0-9-]{3,20}|none)$/.exec(p);
  if (m) {
    const cap = catalog.ids[m[1]], dst = m[2] === 'none' ? 0 : catalog.ids[m[2]];
    if (!cap || !catalog.captains.includes(m[1]) || (m[2] !== 'none' && !catalog.destinations.includes(m[2]))) return json({ error: 'unknown captain or destination number' }, 404);
    const tot = await env.DB.prepare('SELECT COUNT(*) AS decks, COALESCE(SUM(times), 0) AS sent FROM decks WHERE captain = ? AND destination = ?').bind(cap, dst).first();
    const rows = await env.DB.prepare(
      'SELECT dc.card AS card, COUNT(*) AS decks, SUM(dc.n) AS copies FROM deck_cards dc JOIN decks d ON d.id = dc.deck_id WHERE d.captain = ? AND d.destination = ? GROUP BY dc.card ORDER BY copies DESC, card'
    ).bind(cap, dst).all();
    // score = total copies over every different deck of the pair, divided by (decks x 4): 1 = "always 4 copies", 0.5 = "about 2 on average"
    const cards = rows.results.map(r => ({ card: name(r.card), decks: r.decks, copies: r.copies, score: Math.round((r.copies / (tot.decks * 4)) * 1000) / 1000 }));
    return json({ captain: m[1], destination: m[2], decks: tot.decks, sent: tot.sent, cards });
  }
  m = /^\/admin\/card\/([A-Za-z0-9-]{3,20})$/.exec(p);
  if (m) {
    const cid = catalog.ids[m[1]];
    if (!cid) return json({ error: 'unknown card number' }, 404);
    const own = await env.DB.prepare(
      'SELECT COUNT(*) AS decks, COALESCE(SUM(d.times), 0) AS sent, COALESCE(AVG(dc.n), 0) AS avgCopies FROM deck_cards dc JOIN decks d ON d.id = dc.deck_id WHERE dc.card = ?'
    ).bind(cid).first();
    const with_ = await env.DB.prepare(
      'SELECT b.card AS card, COUNT(*) AS decks FROM deck_cards a JOIN deck_cards b ON a.deck_id = b.deck_id AND b.card <> a.card WHERE a.card = ? GROUP BY b.card ORDER BY decks DESC, card LIMIT 25'
    ).bind(cid).all();
    return json({ card: m[1], ...own, playedWith: with_.results.map(r => ({ card: name(r.card), decks: r.decks })) });
  }
  return json({ error: 'unknown admin route' }, 404);
}

export async function handle(req, env, catalog = CATALOG, now = Date.now()) {
  const url = new URL(req.url);
  if (url.pathname === '/deck') {
    if (req.method === 'OPTIONS') {
      const origin = req.headers.get('origin') || '';
      return originOk(origin, env) ? new Response(null, { status: 204, headers: cors(origin) }) : new Response(null, { status: 403 });
    }
    if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
    return store(req, env, url, catalog, now);
  }
  if (url.pathname.startsWith('/admin/')) {
    if (req.method !== 'GET') return json({ error: 'GET only' }, 405);
    return admin(req, env, url, catalog);
  }
  return new Response('Grand Quest deck store is running.', { status: 200 });
}

export default { fetch: (req, env) => handle(req, env) };
