// SOUND EFFECTS. Nothing here changes the game. Every sound is made in the browser (Web Audio), so there are no audio files.
// sfxSync() is called by render(): it looks at the log lines added since the last redraw and plays a short sound for the important ones.
// The switch is Menu > Display > Sound (saved as gq.sound). Browsers keep audio silent until you click or tap once.

/* What a log line sounds like, most important first. Lines look like "T13 You: Mordanis BREACHED ...". */
const SFX_RULES = [
  ['breach', /BREACHED/],
  ['score', /follow-up scored/],
  ['destroy', /\(c\d+\) destroyed/],
  ['hit', /dealt \d+ to .*Destination|\d+ damage to the .*Destination/],
  ['descend', /Descends/],
  ['recruit', /: recruited |priority recruits/],
  ['charge', /: charged .* into the Keep/],
  ['attack', / attacks /],
  ['effect', /\[resolve\]/],
];
const SFX_ORDER = SFX_RULES.map(r => r[0]).concat(['win', 'lose', 'turn']);
function sfxKind(line) {
  for (const [k, re] of SFX_RULES) if (re.test(line)) return k;
  return null;
}
// The (up to) three most important kinds in a batch of new log lines, most important first.
function sfxPick(lines) {
  const got = new Set();
  lines.forEach(l => {
    const k = sfxKind(l);
    if (k) got.add(k);
  });
  return SFX_ORDER.filter(k => got.has(k)).slice(0, 3);
}

const SFX = (() => {
  let ctx = null,
    master = null,
    nbuf = null;
  const get = () => {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 0.45;
      master.connect(ctx.destination);
      nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = nbuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };
  // a short note that slides from f0 to f1, with a quick fade in and an exponential fade out
  const tone = (t, f0, f1, dur, type, vol) => {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
  };
  // a burst of noise through a filter that sweeps from f0 to f1
  const noise = (t, dur, vol, f0, f1, type) => {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    s.buffer = nbuf;
    f.type = type || 'lowpass';
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(t);
    s.stop(t + dur + 0.02);
  };
  const KINDS = {
    charge: t => tone(t, 520, 800, 0.13, 'sine', 0.22),
    recruit: t => {
      tone(t, 190, 120, 0.16, 'triangle', 0.4);
      tone(t + 0.07, 380, 380, 0.1, 'sine', 0.14);
    },
    attack: t => noise(t, 0.15, 0.22, 2600, 500, 'bandpass'),
    hit: t => {
      tone(t, 150, 50, 0.22, 'sine', 0.6);
      noise(t, 0.1, 0.3, 1400, 200);
    },
    destroy: t => {
      noise(t, 0.32, 0.4, 3200, 150);
      tone(t, 95, 40, 0.3, 'sawtooth', 0.16);
    },
    breach: t => {
      tone(t, 95, 32, 0.7, 'sine', 0.8);
      noise(t, 0.55, 0.4, 2200, 90);
      tone(t + 0.18, 330, 330, 0.5, 'triangle', 0.13);
      tone(t + 0.18, 415, 415, 0.5, 'triangle', 0.11);
    },
    score: t => {
      tone(t, 660, 660, 0.12, 'square', 0.1);
      tone(t + 0.09, 880, 880, 0.22, 'square', 0.1);
    },
    descend: t => {
      tone(t, 180, 760, 0.5, 'sawtooth', 0.14);
      noise(t, 0.5, 0.18, 400, 3000, 'bandpass');
    },
    effect: t => tone(t, 880, 1320, 0.16, 'sine', 0.12),
    turn: t => {
      tone(t, 660, 660, 0.1, 'sine', 0.14);
      tone(t + 0.1, 880, 880, 0.16, 'sine', 0.14);
    },
    win: t =>
      [523, 659, 784, 1047].forEach((f, i) => tone(t + i * 0.12, f, f, 0.34, 'triangle', 0.22)),
    lose: t =>
      [392, 330, 262, 196].forEach((f, i) => tone(t + i * 0.16, f, f * 0.97, 0.4, 'triangle', 0.2)),
  };
  return {
    // call on a click or tap: browsers only allow sound after one
    unlock: () => {
      try {
        get();
      } catch (e) {}
    },
    // play the given kinds one after another, a little apart
    play: kinds => {
      try {
        const c = get();
        if (!c) return;
        const t0 = c.currentTime + 0.02;
        kinds.forEach((k, i) => KINDS[k] && KINDS[k](t0 + i * 0.13));
      } catch (e) {}
    },
  };
})();

const sfxOn = () => LS.get('gq.sound', true) !== false;
let SFX_G = null,
  SFX_N = 0,
  SFX_T = -1,
  SFX_W = null;
function sfxSync() {
  const n = S.log.length,
    fresh = S.gid !== SFX_G || n < SFX_N,
    from = fresh ? n : SFX_N,
    wasT = SFX_T,
    wasW = SFX_W;
  SFX_G = S.gid;
  SFX_N = n;
  SFX_T = S.turn;
  SFX_W = S.winner;
  if (fresh || !sfxOn() || document.hidden || ui.start) return; // a new or loaded game is silent
  const kinds = sfxPick(S.log.slice(from, n));
  if (S.winner !== null && wasW === null) {
    // 'win' if a person won (or two computers played), 'lose' if the computer beat the person
    kinds.unshift(isAI(0) && isAI(1) ? 'win' : !isAI(S.winner) ? 'win' : 'lose');
  } else if (S.winner === null && S.turn !== wasT && !isAI(S.cur)) kinds.push('turn');
  SFX.play(kinds.slice(0, 3));
}
document.addEventListener('pointerdown', () => sfxOn() && SFX.unlock(), { once: true });
