// Tests for the decklist database: the codec (src/decklist.js) and the Worker (decks/worker.mjs), with a real SQLite
// database standing in for D1. Prints PASS/FAIL lines like the rules tests. Run by tests/run.js.
const fs = require('fs'),
  path = require('path'),
  vm = require('vm');
const { DatabaseSync } = require('node:sqlite');
const ROOT = path.join(__dirname, '..');
const GQDeck = require(path.join(ROOT, 'src/decklist.js'));
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/cardids.json'), 'utf8'));
const ctx = {};
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src/engine.js'), 'utf8') + ';this.GQ=GQ', ctx);
const DECKS = ctx.GQ.DEF.decks;

// A D1 look-alike on node:sqlite: prepare().bind().run/first/all and batch(). Blobs come back as arrays of numbers, like D1.
function fakeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(ROOT, 'decks/schema.sql'), 'utf8'));
  const fix = a => a.map(v => (v instanceof ArrayBuffer ? new Uint8Array(v) : v));
  const out = row => {
    if (!row) return row;
    const o = {};
    for (const k in row) o[k] = row[k] instanceof Uint8Array ? Array.from(row[k]) : row[k];
    return o;
  };
  const mk = sql => ({
    args: [],
    bind(...a) {
      this.args = fix(a);
      return this;
    },
    async run() {
      db.prepare(sql).run(...this.args);
      return { success: true };
    },
    async first() {
      return out(db.prepare(sql).get(...this.args)) || null;
    },
    async all() {
      return {
        results: db
          .prepare(sql)
          .all(...this.args)
          .map(out),
      };
    },
  });
  return {
    prepare: mk,
    async batch(list) {
      for (const s of list) await s.run();
      return [];
    },
    raw: db,
  };
}

module.exports = async function run() {
  const R = [];
  const ok = (t, c) => R.push((c ? 'PASS ' : 'FAIL ') + t);
  const throws = f => {
    try {
      f();
      return false;
    } catch (e) {
      return true;
    }
  };
  const ids = CAT.ids;
  const DESTS = ctx.GQ.DEF.destinations;
  const decks = Object.fromEntries(
    Object.entries(DECKS).map(([k, v]) => [k, GQDeck.fromDeck(v, DESTS[k].no)])
  );

  // --- registry
  ok(
    'D1 cardids.json has a number for every card in every deck, each deck\u2019s Captain is listed as a Captain (retired numbers such as PH-FALWYN may stay, the list only grows), and every listed Captain has a number',
    Object.values(DECKS).every(d => d.every(c => ids[c.no])) &&
      Object.values(DECKS).every(d => CAT.captains.includes(d.find(c => c.cap).no)) &&
      CAT.captains.every(c => ids[c])
  );
  ok(
    'D2 card numbers in cardids.json are all different and start at 1',
    new Set(Object.values(ids)).size === Object.keys(ids).length &&
      Math.min(...Object.values(ids)) === 1 &&
      CAT.next === Math.max(...Object.values(ids)) + 1
  );

  // --- codec
  for (const k in decks) {
    const b = GQDeck.encode(decks[k], ids),
      back = GQDeck.decode(b, ids);
    ok(
      'D3 ' +
        k +
        ': encode then decode gives the same decklist, in ' +
        b.length +
        ' bytes (a deck of ' +
        Object.values(decks[k].cards).reduce((a, b) => a + b, 0) +
        ' cards)',
      JSON.stringify(back) ===
        JSON.stringify({
          captain: decks[k].captain,
          destination: DESTS[k].no,
          cards: Object.fromEntries(
            Object.entries(decks[k].cards).sort((a, b) => ids[a[0]] - ids[b[0]])
          ),
        }) && b.length < 120
    );
  }
  {
    const d = decks.ciradyn,
      rev = {
        captain: d.captain,
        destination: d.destination,
        cards: Object.fromEntries(Object.entries(d.cards).reverse()),
      };
    ok(
      'D4 the same deck in any order gives the same bytes and the same id, and a one-card change gives a different id',
      GQDeck.toB64(GQDeck.encode(d, ids)) === GQDeck.toB64(GQDeck.encode(rev, ids)) &&
        (await GQDeck.hash(GQDeck.encode(d, ids))) ===
          (await GQDeck.hash(GQDeck.encode(rev, ids))) &&
        (await GQDeck.hash(GQDeck.encode(d, ids))) !==
          (await GQDeck.hash(
            GQDeck.encode(
              {
                captain: d.captain,
                destination: d.destination,
                cards: { ...d.cards, 'ST02-002': 3 },
              },
              ids
            )
          ))
    );
  }
  {
    const good = GQDeck.encode(decks.mordanis, ids),
      bad = f => throws(() => GQDeck.decode(f(Uint8Array.from(good)), ids));
    ok(
      'D5 the decoder refuses a wrong version, cut-short bytes, extra bytes, cards out of order, 0 copies, an unknown card and an empty list',
      bad(b => {
        b[0] = 9;
        return b;
      }) &&
        bad(b => b.slice(0, b.length - 1)) &&
        bad(b => Uint8Array.from([...b, 0])) &&
        throws(() => GQDeck.parse(Uint8Array.from([1, 1, 2, 5, 1, 3, 1]))) &&
        throws(() => GQDeck.parse(Uint8Array.from([1, 1, 1, 5, 0]))) &&
        throws(() => GQDeck.decode(Uint8Array.from([1, 1, 1, 120, 1]), ids)) &&
        throws(() => GQDeck.parse(Uint8Array.from([1, 1, 0, 0])))
    );
  }
  ok(
    'D6 the encoder refuses an unknown card number and a bad copy count',
    throws(() => GQDeck.encode({ captain: 'ST01-001', cards: { 'XX-1': 1 } }, ids)) &&
      throws(() => GQDeck.encode({ captain: 'ST01-001', cards: { 'ST01-002': 0 } }, ids)) &&
      throws(() => GQDeck.encode({ captain: 'ST01-001', cards: { 'ST01-002': 1.5 } }, ids))
  );
  ok(
    'D7 base64 round trip',
    GQDeck.toB64(GQDeck.fromB64(GQDeck.toB64(GQDeck.encode(decks.ciradyn, ids)))) ===
      GQDeck.toB64(GQDeck.encode(decks.ciradyn, ids))
  );

  // --- Worker
  const { handle } = await import(path.join(ROOT, 'decks/worker.mjs'));
  const ORIGIN = 'https://juun-llana.github.io';
  const env = () => ({ DB: fakeD1(), ADMIN_TOKEN: 'test-admin-token', IP_SALT: 's' });
  const post = (e, bytes, o = {}) =>
    handle(
      new Request('https://gq-decks.test/deck' + (o.q || ''), {
        method: 'POST',
        body: bytes,
        headers: {
          ...(o.origin === null ? {} : { origin: o.origin || ORIGIN }),
          'cf-connecting-ip': o.ip || '1.2.3.4',
        },
      }),
      e,
      CAT,
      o.now || 1700000000000
    );
  const adm = (e, p, o = {}) =>
    handle(
      new Request('https://gq-decks.test' + p, {
        method: o.method || 'GET',
        headers:
          o.token === null ? {} : { authorization: 'Bearer ' + (o.token || 'test-admin-token') },
      }),
      e,
      CAT
    );
  const cm = GQDeck.encode(decks.mordanis, ids),
    cc = GQDeck.encode(decks.ciradyn, ids);

  {
    const e = env();
    const r1 = await post(e, cm, { q: '?src=builder' }),
      j1 = await r1.json();
    const r2 = await post(e, cm),
      j2 = await r2.json();
    const n = e.DB.raw.prepare('SELECT COUNT(*) c FROM decks').get().c,
      cardsN = e.DB.raw.prepare('SELECT COUNT(*) c FROM deck_cards').get().c;
    const row = e.DB.raw
      .prepare('SELECT times, source, size, captain, destination FROM decks')
      .get();
    ok(
      'D8 a valid decklist is stored (201); the same deck again is not duplicated (200), only counted',
      r1.status === 201 &&
        j1.new &&
        j1.id === (await GQDeck.hash(cm)) &&
        r2.status === 200 &&
        !j2.new &&
        n === 1 &&
        row.times === 2 &&
        row.source === 'builder' &&
        row.size === 50 &&
        row.captain === ids['ST01-001'] &&
        row.destination === ids['ST01-019'] &&
        cardsN === Object.keys(decks.mordanis.cards).length
    );
  }
  {
    const e = env();
    const bad = async (bytes, o) => (await post(e, bytes, o)).status;
    const nonCap = GQDeck.encode({ captain: 'ST01-002', cards: decks.mordanis.cards }, ids);
    ok(
      'D9 refused: another origin 403, no origin 403, garbage 400, a non-Captain as Captain 400, too big 413; nothing is stored',
      (await bad(cm, { origin: 'https://evil.example' })) === 403 &&
        (await bad(cm, { origin: null })) === 403 &&
        (await bad(Uint8Array.from([9, 9, 9, 9, 9]))) === 400 &&
        (await bad(nonCap)) === 400 &&
        (await bad(new Uint8Array(600))) === 413 &&
        e.DB.raw.prepare('SELECT COUNT(*) c FROM decks').get().c === 0
    );
  }
  {
    const e = env();
    let last = 0;
    for (let i = 0; i < 61; i++) last = (await post(e, cm, { now: 1700000000000 })).status;
    const other = (await post(e, cm, { ip: '9.9.9.9' })).status,
      later = (await post(e, cm, { now: 1700000000000 + 2 * 3600000 })).status;
    ok(
      'D10 rate limit: the 61st decklist in an hour from one sender is refused (429); another sender and the next hours are fine; no address is stored',
      last === 429 &&
        other === 200 &&
        later === 200 &&
        !JSON.stringify(e.DB.raw.prepare('SELECT * FROM rl').all()).includes('1.2.3.4')
    );
  }
  {
    const e = env();
    const pre = o =>
      handle(
        new Request('https://gq-decks.test/deck', { method: 'OPTIONS', headers: { origin: o } }),
        e,
        CAT
      );
    const a = await pre(ORIGIN),
      b = await pre('https://evil.example');
    await post(e, cm);
    const adminRes = await adm(e, '/admin/stats');
    ok(
      'D11 CORS: the game site may send; other sites get 403 on the preflight; admin answers carry no CORS headers at all',
      a.status === 204 &&
        a.headers.get('access-control-allow-origin') === ORIGIN &&
        b.status === 403 &&
        !adminRes.headers.get('access-control-allow-origin')
    );
  }
  {
    const e = env(),
      e2 = { ...env(), ADMIN_TOKEN: undefined };
    await post(e, cm);
    await post(e, cc);
    await post(e, cc);
    const s401 = (await adm(e, '/admin/stats', { token: null })).status,
      s401b = (await adm(e, '/admin/stats', { token: 'wrong' })).status;
    const s503 = (await adm(e2, '/admin/stats')).status,
      post405 = (await adm(e, '/admin/stats', { method: 'POST' })).status;
    ok(
      'D12 admin: no token or a wrong token is 401, an unset ADMIN_TOKEN switches admin off (503), and only GET is allowed',
      s401 === 401 && s401b === 401 && s503 === 503 && post405 === 405
    );
    const st = await (await adm(e, '/admin/stats')).json();
    ok(
      'D13 admin stats: 2 different decks, 3 sent, counted by Captain and by card with real card numbers',
      st.decks === 2 &&
        st.sent === 3 &&
        st.byCaptain.length === 2 &&
        st.byCaptain[0].captain === 'ST02-001' &&
        st.byCaptain[0].sent === 2 &&
        st.topCards.length > 5 &&
        /^(ST|PH)/.test(st.topCards[0].card)
    );
    const ex = await (await adm(e, '/admin/export?limit=1')).json(),
      ex2 = await (await adm(e, '/admin/export?after=' + ex.next)).json();
    const got = [...ex.rows, ...ex2.rows].map(r => GQDeck.decode(GQDeck.fromB64(r.b64), ids));
    ok(
      'D14 admin export pages through every deck and each row decodes back to a stored decklist',
      ex.rows.length === 1 &&
        ex.next &&
        ex2.rows.length === 1 &&
        ex2.next === null &&
        got.some(d => d.captain === 'ST01-001') &&
        got.some(d => d.captain === 'ST02-001')
    );
    const one = await (await adm(e, '/admin/deck/' + ex.rows[0].id)).json(),
      none = (await adm(e, '/admin/deck/' + '0'.repeat(32))).status;
    ok(
      'D15 admin deck lookup returns the decklist with its numbers, an unknown id is 404',
      one.deck && one.deck.captain && one.times >= 1 && none === 404
    );
    const cd = await (await adm(e, '/admin/card/ST02-002')).json(),
      unk = (await adm(e, '/admin/card/NOPE-1')).status;
    ok(
      'D16 admin card lookup: how many decks play the card, the average copies, and which cards it is played with',
      cd.decks === 1 &&
        cd.avgCopies === 2 &&
        cd.playedWith.length > 5 &&
        cd.playedWith.every(p => p.card !== 'ST02-002') &&
        unk === 404
    );
  }
  // --- the page side (src/decks-store.js) with a pretend browser
  {
    const mkWin = url => {
      const calls = [],
        store = {};
      const w = {
        GQ_DECKS_URL: url,
        GQ_CARD_IDS: CAT,
        crypto: globalThis.crypto,
        atob: globalThis.atob,
        btoa: globalThis.btoa,
      };
      const c = vm.createContext({
        window: w,
        GQ: ctx.GQ,
        console,
        crypto: globalThis.crypto,
        Uint8Array,
        Promise,
        JSON,
        Math,
        Set,
        Object,
        Array,
        Error,
        encodeURIComponent,
        Buffer,
        localStorage: {
          getItem: k => (k in store ? store[k] : null),
          setItem: (k, v) => {
            store[k] = v;
          },
        },
        fetch: async (u, o) => {
          calls.push({ u, n: o.body.length, m: o.method });
          return { status: w.fail ? 500 : 201 };
        },
      });
      vm.runInContext(
        fs.readFileSync(path.join(ROOT, 'src/decklist.js'), 'utf8') + ';this.GQDeck=GQDeck;',
        c
      );
      vm.runInContext(
        fs
          .readFileSync(path.join(ROOT, 'src/decks-store.js'), 'utf8')
          .replace(/const DECKS_URL = '[^']*'/, "const DECKS_URL = ''") + ';this.GQDecks=GQDecks;',
        c
      );
      return { c, w, calls, store };
    };
    const S = { cfg: { deckSel: ['mordanis', 'ciradyn'], decks: DECKS } };
    const tick = () => new Promise(r => setTimeout(r, 30));
    const a = mkWin('');
    a.c.GQDecks.recordGame(S);
    await tick();
    const b = mkWin('https://gq-decks.test/');
    b.c.GQDecks.recordGame(S);
    await tick();
    b.c.GQDecks.recordGame(S);
    await tick();
    const f = mkWin('https://gq-decks.test');
    f.w.fail = true;
    f.c.GQDecks.recordGame(S);
    await tick();
    const bad = await b.c.GQDecks.submit({ captain: 'NOPE', cards: {} }, 'builder');
    ok(
      'D17 page side: sends nothing until a store address is set; then each different deck once (never again); a failed send is not remembered and never throws; a bad decklist is just dropped',
      a.calls.length === 0 &&
        b.calls.length === 2 &&
        b.calls.every(
          x => x.m === 'POST' && x.u.startsWith('https://gq-decks.test/deck?src=preset')
        ) &&
        f.calls.length === 2 &&
        !f.store['gq.decks.sent'] &&
        bad === false
    );
  }
  // --- Destination in the decklist (v2) and the Captain + Destination pair
  {
    const v1 = GQDeck.encode({ captain: 'ST01-001', cards: decks.mordanis.cards }, ids),
      v2 = GQDeck.encode(decks.mordanis, ids);
    ok(
      'D18 v2 carries the Destination (first byte 2) and round trips; a decklist without one is still written and read as v1 (first byte 1, destination null)',
      v2[0] === 2 &&
        v1[0] === 1 &&
        GQDeck.decode(v2, ids).destination === 'ST01-019' &&
        GQDeck.decode(v1, ids).destination === null &&
        v2.length === v1.length + 1
    );
    ok(
      'D19 refused: a v2 decklist with destination 0, and one whose Destination is not a known number',
      throws(() => GQDeck.parse(Uint8Array.from([2, 1, 0, 1, 5, 1]))) &&
        throws(() => GQDeck.decode(Uint8Array.from([2, 1, 99, 1, 5, 1]), ids))
    );
    const e = env();
    const notDest = GQDeck.encode(
      { captain: 'ST01-001', destination: 'ST01-002', cards: decks.mordanis.cards },
      ids
    );
    ok(
      'D20 the Worker refuses a Destination that is not a Destination (400) and still takes an old v1 decklist, stored with destination 0',
      (await post(e, notDest)).status === 400 &&
        (await post(e, v1)).status === 201 &&
        e.DB.raw.prepare('SELECT destination d FROM decks').get().d === 0
    );
  }
  {
    const e = env();
    const a = decks.mordanis,
      b = { ...a, cards: { ...a.cards, 'ST01-003': 1 } },
      c = decks.ciradyn;
    for (const d of [a, b, c]) await post(e, GQDeck.encode(d, ids));
    await post(e, GQDeck.encode({ captain: 'ST01-001', cards: a.cards }, ids)); // an old v1 deck: Captain with no Destination
    const pr = await (await adm(e, '/admin/pair/ST01-001/ST01-019')).json(),
      none = await (await adm(e, '/admin/pair/ST01-001/none')).json();
    const row = pr.cards.find(x => x.card === 'ST01-003'),
      want = (a.cards['ST01-003'] + 1) / (2 * 4);
    const st = await (await adm(e, '/admin/stats')).json();
    ok(
      'D21 pair statistics: a Captain + Destination pair counts only its own different decks (2, not the old v1 one), and each card scores copies / (decks x 4)',
      pr.decks === 2 &&
        row &&
        row.copies === a.cards['ST01-003'] + 1 &&
        Math.abs(row.score - want) < 0.001 &&
        pr.cards.every(x => x.score > 0 && x.score <= 1) &&
        none.decks === 1
    );
    ok(
      'D22 pair lookups for an unknown pair are 404, and stats list each pair with its Destination (and none for an old deck)',
      (await adm(e, '/admin/pair/ST01-001/ST01-002')).status === 404 &&
        (await adm(e, '/admin/pair/ST01-002/ST01-019')).status === 404 &&
        st.byPair.length === 3 &&
        st.byPair.some(
          p => p.captain === 'ST01-001' && p.destination === 'ST01-019' && p.decks === 2
        ) &&
        st.byPair.some(p => p.destination === null)
    );
  }
  return R.join('\n');
};
