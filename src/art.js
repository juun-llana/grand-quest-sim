// CARD ART. Built-in art lives in art-data.js (base64). Art you add yourself is stored in this browser (IndexedDB).
// An image whose file name matches a card name (lava-bat.png) is used for that card.

// The address to put in <img src> for art key k. Built-in art is a long data: address; each redraw would send
// megabytes of it back to the browser, so it is turned into a short blob: address once and reused.
const ART_BLOB = {};
function artSrc(k) {
  const u = ART.map[k];
  if (!u || u.slice(0, 5) !== 'data:' || !window.URL || !URL.createObjectURL) return u;
  const c = ART_BLOB[k];
  if (c && c.u === u) return c.b;
  try {
    const i = u.indexOf(','),
      bin = atob(u.slice(i + 1)),
      a = new Uint8Array(bin.length);
    for (let j = 0; j < bin.length; j++) a[j] = bin.charCodeAt(j);
    const b = URL.createObjectURL(new Blob([a], { type: u.slice(5, u.indexOf(';')) }));
    ART_BLOB[k] = { u, b };
    return b;
  } catch (e) {
    return u;
  }
}
// Card art for key k loaded: show it and hide the placeholder.
function ARTOK(k, el) {
  if (!ART.ok.has(k)) {
    ART.ok.add(k);
    ART.miss.delete(k);
  }
  const s = el.closest('.slot');
  if (s) s.classList.add('hasart');
}
// Card art for key k missing: fall back to the text card.
function ARTMISS(k, el) {
  if (ART.map[k]) return;
  ART.miss.add(k);
  el.remove();
  clearTimeout(ART.t);
  ART.t = setTimeout(render, 60);
}
// Opens the browser's own database where art you add through Menu > Card art is kept.
const artDB = () =>
  new Promise((res, rej) => {
    try {
      const r = indexedDB.open('gq-art', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('img');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    } catch (e) {
      rej(e);
    }
  });
async function artLoad() {
  try {
    const db = await artDB(),
      tx = db.transaction('img'),
      st = tx.objectStore('img'),
      ks = await new Promise(r => {
        const q = st.getAllKeys();
        q.onsuccess = () => r(q.result);
      }),
      vs = await new Promise(r => {
        const q = st.getAll();
        q.onsuccess = () => r(q.result);
      });
    const kv = {};
    ks.forEach((k, i) => {
      kv[k] = vs[i];
    });
    // Once: art you added before Crush the Weak got ST01-015 moves up with its card (Lava Slide 016, Castle 017, Sword 018).
    if (!LS.get('gq.artRenum', false)) {
      LS.set('gq.artRenum', true);
      const moves = [
        ['st01-017', 'st01-018'],
        ['st01-016', 'st01-017'],
        ['st01-015', 'st01-016'],
        ['temp-crush', 'st01-015'],
      ].filter(([o]) => kv[o] !== undefined);
      if (moves.length) {
        const w = db.transaction('img', 'readwrite').objectStore('img');
        moves.forEach(([o, n]) => {
          const v = kv[o];
          delete kv[o];
          kv[n] = v;
          w.delete(o);
          w.put(v, n);
        });
      }
    }
    Object.keys(kv).forEach(k => {
      ART.map[k] = kv[k];
    });
    render();
  } catch (e) {
    ART.persist = false;
  }
}
async function artSave(k, url) {
  if (!ART.persist) return;
  try {
    const db = await artDB();
    db.transaction('img', 'readwrite').objectStore('img').put(url, k);
  } catch (e) {
    ART.persist = false;
  }
}
async function artClear() {
  ART.map = {};
  ART.ok.clear();
  ART.miss.clear();
  try {
    const db = await artDB();
    db.transaction('img', 'readwrite').objectStore('img').clear();
  } catch (e) {}
  render();
}
// Turns a file-name key into the card-number key when it is a card's name:
// 'lava-bat' -> 'st01-004', 'mordanis-descended' -> 'st01-001-descended'. Other names are kept as they are.
function artKeyOf(k) {
  const m = /-descended$/.exec(k),
    base = m ? k.slice(0, m.index) : k,
    e = Object.values(GQ.CARD).find(x => slug(x.name) === base);
  return e ? slug(e.no) + (m ? '-descended' : '') : k;
}
// Adds image files (dropped or picked) as card art. The file name decides the card: lava-bat.png.
function artFiles(files) {
  const jobs = [...files]
    .filter(f => /^image\//.test(f.type) || /\.(png|webp|jpe?g)$/i.test(f.name))
    .map(
      f =>
        new Promise(res => {
          const k = artKeyOf(slug(f.name.replace(/\.[a-z0-9]+$/i, ''))),
            fr = new FileReader();
          fr.onload = () => {
            const im = new Image();
            im.onload = () => {
              let url = fr.result;
              const H = 760;
              if (im.height > H) {
                const c = document.createElement('canvas');
                c.height = H;
                c.width = Math.round((im.width * H) / im.height);
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
                try {
                  url = c.toDataURL('image/webp', 0.92);
                  if (!url.startsWith('data:image/webp')) url = c.toDataURL('image/png');
                } catch (e) {}
              }
              ART.map[k] = url;
              ART.miss.delete(k);
              artSave(k, url);
              res(k);
            };
            im.onerror = () => res(null);
            im.src = fr.result;
          };
          fr.onerror = () => res(null);
          fr.readAsDataURL(f);
        })
    );
  Promise.all(jobs).then(ks => {
    ui.msg = 'Added art for ' + ks.filter(Boolean).length + ' card(s).';
    ui.err = false;
    render();
  });
}
/* ---------- cards ---------- */
