// THE MENU DRAWER (the Menu button).

/* ---------- menu drawer: Log | Card art | Display | Help | Debug ---------- */
// The Log tab: every game event, newest first.
const logHtml = () =>
  S.log
    .slice()
    .reverse()
    .map(l => {
      const c =
        l.includes('[stack]') ||
        l.includes('[activate]') ||
        l.includes('[resolve]') ||
        l.includes('[order]')
          ? 'fx'
          : l.includes('***')
            ? 'st'
            : '';
      return `<div class="${c}">${esc(l)}</div>`;
    })
    .join('');
// The Card art tab.
function artHtml() {
  const keys = [];
  const seen = new Set();
  const add = (k, label, alt) => {
    if (!seen.has(k)) {
      seen.add(k);
      keys.push([k, label, alt]);
    }
  };
  Object.values(S.cfg.decks).forEach(d =>
    d.forEach(e => {
      const base = slug(e.no);
      add(base, e.no + ' ' + e.name, slug(e.name));
      if (e.cap)
        add(
          base + '-descended',
          e.no + ' ' + e.name + ' (Descended side, optional)',
          slug(e.name) + '-descended'
        );
    })
  );
  add('card-back', 'Card back (hidden hands, draw pile)');
  // art counts as present under its card number or (older files) its card name
  const have = (k, alt) =>
    ART.map[k] || ART.map[alt]
      ? 'added here'
      : ART.ok.has(k) || ART.ok.has(alt)
        ? 'art/ folder'
        : '';
  return `<h4>Card art</h4><p class="hint">Each card is shown with its PNG when one exists, and with a generated card frame when not. Live values (current Strength, Rested, damage, bonuses) are drawn on top of your art. Cards are 5:7; name each file after the card.</p>
 <div class="drop" id="drop">Drop PNG files here<br><label>or <input type="file" id="artin" accept="image/*" multiple></label></div>
 ${ART.persist ? '' : '<div class="warnbox">This browser is not keeping images between visits here. They stay until you close the page; use the art/ folder for permanent art.</div>'}
 <p class="hint">Or put files in a folder named <b>art</b> next to this HTML file (for example <b>art/st01-004.png</b>) and reload. Files you add here take priority over the folder.</p>
 <div class="bar"><button data-g="artclear">Remove art added here</button></div>
 <table class="art"><tr><th>Card</th><th>File name</th><th>Status</th></tr>${keys.map(([k, l, alt]) => `<tr><td>${esc(l)}</td><td><code>${k}.png</code></td><td class="${have(k, alt) ? 'ok' : 'no'}">${have(k, alt) ? '✓ ' + have(k, alt) : '-'}</td></tr>`).join('')}</table>`;
}
// The Display tab: text size, card size, contrast, layout, animation speed.
function displayHtml() {
  const sp = ['slow', 'normal', 'fast', 'instant']
    .map(
      v =>
        `<option value="${v}" ${ui.speed === v ? 'selected' : ''}>${v[0].toUpperCase() + v.slice(1)}</option>`
    )
    .join('');
  return `<h4>Display</h4><div class="bar"><button data-g="size-" aria-label="Smaller text">A−</button><button data-g="size+" aria-label="Larger text">A+</button><button data-g="card-" aria-label="Smaller cards">Cards −</button><button data-g="card+" aria-label="Larger cards">Cards +</button><button data-g="contrast" aria-pressed="${ui.hc}">High contrast</button><button data-g="look" aria-pressed="${lookNew()}" title="Switch between the new look and the classic look">New look</button><button data-g="sound" aria-pressed="${sfxOn()}" title="Sound effects">Sound</button><label>Layout <select id="lay">${[
    ['auto', 'Auto (by device)'],
    ['desktop', 'Desktop'],
    ['mobile', 'Mobile'],
  ]
    .map(
      o =>
        `<option value="${o[0]}" ${LS.get('gq.layout', 'auto') === o[0] ? 'selected' : ''}>${o[1]}</option>`
    )
    .join('')}</select></label></div>
 <h4>Card art</h4><div class="bar"><button data-g="errata" aria-pressed="${errataOn()}" title="Draws corrected numbers or text over card images that have not been redrawn yet">Errata overlay: ${errataOn() ? 'On' : 'Off'}</button></div>
 ${anyAI() ? `<h4>AI</h4><div class="bar"><label>AI speed <select id="spd">${sp}</select></label><button data-g="pause" aria-pressed="${ui.paused}">${ui.paused ? 'Resume AI' : 'Pause AI'}</button><button data-g="step">Step AI</button></div>` : ''}`;
}
// The Debug tab: manual edits and Config switches (see CFGNOTE in engine.js).
function debugHtml() {
  const cfg = Object.keys(GQ.DEF)
    .filter(k => k !== 'decks' && k !== 'deckSel')
    .map(k => {
      const v = S.cfg[k],
        t = typeof GQ.DEF[k],
        id = 'cf-' + k;
      const inp =
        t === 'boolean'
          ? `<input type="checkbox" id="${id}" data-cfg="${k}" ${v ? 'checked' : ''}> ${k}`
          : t === 'string'
            ? `${k} <select id="${id}" data-cfg="${k}"><option ${v === 'ceil' ? 'selected' : ''}>ceil</option><option ${v === 'floor' ? 'selected' : ''}>floor</option></select>`
            : `${k} <input type="number" id="${id}" data-cfg="${k}" value="${v}">`;
      return `<label class="cfgl" for="${id}">${inp}<span class="hint">${esc(GQ.CFGNOTE[k] || '')}</span></label>`;
    })
    .join('');
  return `<h4>Debug tools</h4><p class="hint">For playtesting and fixing states. Nothing here is needed to play.</p>
 <div class="bar"><button data-dbg="1" aria-pressed="${ui.debug}">${ui.debug ? 'Hide' : 'Show'} manual edit buttons on the board</button><button data-g="drawman">Manual draw 1</button><button data-g="phase">Force Main</button>${anyAI() ? `<button data-g="aihand">${S.ai.show ? 'Hide' : 'Show'} AI hand${S.ai.seats[0] && S.ai.seats[1] ? 's' : ''}</button>` : ''}<button data-g="save">Save JSON</button></div>
 <h4>Selected card</h4><div class="msg">${inspector()}</div>
 <h4>Scenario editor (full state JSON)</h4><div class="bar"><button data-g="export">Export state to box</button><button data-g="load">Load from box</button></div><label class="sr" for="io">State JSON</label><textarea id="io" spellcheck="false"></textarea>
 <h4>Deck lists (JSON; applies on next New game)</h4><label class="sr" for="dk">Deck JSON</label><textarea id="dk" spellcheck="false">${esc(JSON.stringify(S.cfg.decks, null, 1))}</textarea><div class="bar"><button data-g="deck">Apply deck</button></div>
 <h4>Engine tests</h4><div class="bar"><button data-g="tests">Run engine tests</button></div><pre>${esc(ui.tests)}</pre>
 <h4>Config (PROVISIONAL = not official)</h4><div>${cfg}</div>`;
}
// The slide-out menu: Log, Card art, Display, Help, Debug.
function drawerHtml() {
  const T = [
    ['log', 'Log'],
    ['art', 'Card art'],
    ['display', 'Display'],
    ['help', 'Help'],
    ['debug', 'Debug'],
  ];
  const body =
    ui.tab === 'art'
      ? artHtml()
      : ui.tab === 'display'
        ? displayHtml()
        : ui.tab === 'help'
          ? `<h4>How to play and rules</h4><pre>${esc(README)}</pre>`
          : ui.tab === 'debug'
            ? debugHtml()
            : `<h4>Game log</h4><div id="log">${logHtml()}</div>`;
  return `<aside id="drawer" class="${ui.drawer ? 'open' : ''}" ${ui.drawer ? '' : 'inert'} aria-label="Menu"><div class="dh"><b>Menu</b><button id="dclose" data-g="drawer">Close</button></div>
 <div class="tabs" role="tablist">${T.map(([k, l]) => `<button role="tab" aria-selected="${ui.tab === k}" data-tab="${k}">${l}</button>`).join('')}</div><div class="dbody">${body}</div></aside>`;
}
