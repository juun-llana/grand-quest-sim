// AI WORKER: the Smart and Aggressive AIs think for up to a second or two. Run on the page's own thread that freezes every
// animation, so the thinking happens in a Web Worker (a copy of the engine built from the page's own engine source).
// If a Worker cannot be made here (an old browser, a locked-down page), the same call runs on the page thread as before.
const AIW = (() => {
  let w = null,
    seq = 0,
    dead = false;
  const waiting = new Map();
  // Everyone still waiting gets the answer computed on the page thread instead.
  const giveUp = () => {
    dead = true;
    if (w) w.terminate();
    w = null;
    for (const [id, p] of waiting) p.res(p.here());
    waiting.clear();
  };
  const start = () => {
    try {
      const el = document.getElementById('gq-engine-src');
      if (!el || !window.Worker || !window.Blob || !URL.createObjectURL) return giveUp();
      const code =
        el.textContent +
        ';self.onmessage=function(e){var m=e.data,a=null,bad=false;try{a=GQ.ai(m.s,m.seat,m.o)}catch(x){bad=true}self.postMessage({id:m.id,a:a,bad:bad})};';
      w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
      w.onmessage = e => {
        const p = waiting.get(e.data.id);
        if (!p) return;
        waiting.delete(e.data.id);
        p.res(e.data.bad ? p.here() : e.data.a);
      };
      w.onerror = giveUp;
    } catch (e) {
      giveUp();
    }
  };
  return {
    // The computer's action for `seat` in state s, as a Promise (null = nothing to do).
    ask(s, seat, o) {
      const here = () => {
        try {
          return GQ.ai(s, seat, o);
        } catch (e) {
          return null;
        }
      };
      if (!w && !dead) start();
      if (dead || !w) return Promise.resolve(here());
      return new Promise(res => {
        const id = ++seq;
        waiting.set(id, { res, here });
        try {
          w.postMessage({ id, s, seat, o });
        } catch (e) {
          waiting.delete(id);
          res(here());
        }
      });
    },
  };
})();
