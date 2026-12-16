// THE TABLE: one player's half of the board.

/* ---------- one player's half of the table ---------- */
// The Wayside pile of player i.
function pileZ(i) {
  const p = S.players[i],
    n = p.discard.length,
    top = p.discard[n - 1],
    nm = esc(p.name);
  return `<div class="zone dis" role="group" aria-label="${nm} Wayside, ${n} card${n === 1 ? '' : 's'}"><div class="zl">Wayside<em>${n}</em></div><div class="cs"><div class="pilez" data-pile="${i}" role="button" tabindex="0" aria-label="${nm} Wayside, ${n} card${n === 1 ? '' : 's'}. Activate to see all">${top ? `<div class="pstack s${Math.min(n, 3)}">${cardH(top, 'discard')}</div>` : '<div class="pempty"></div>'}</div></div></div>`;
}
// The deck of player i.
function deckZ(i) {
  const p = S.players[i],
    nm = esc(p.name);
  return `<div class="zone deckz" role="img" aria-label="${nm} Deck, ${p.deck.length} cards"><div class="zl">Deck</div><div class="cs"><div class="deckp"><div class="slot back"><div class="card back"><div class="frame"><div class="fa">?</div></div></div></div><span class="pcnt n">${p.deck.length}</span></div></div></div>`;
}
// The pop-up that lists every card in a Wayside pile.
function pileDlg() {
  if (ui.pile === null || ui.pile === undefined) return '';
  const p = S.players[ui.pile];
  ui.zp = p.name;
  return `<div id="pilemd" role="dialog" aria-modal="true" aria-label="${esc(p.name)} Wayside"><div class="pbox"><div class="ph"><b>${esc(p.name)} Wayside <em>${p.discard.length}</em></b><span class="hint">newest first</span><button id="pclose" data-g="pileclose">Close</button></div><div class="pgrid">${
    p.discard.length
      ? p.discard
          .slice()
          .reverse()
          .map(c => cardH(c, 'discard'))
          .join('')
      : '<span class="empty">The Wayside is empty.</span>'
  }</div></div></div>`;
}
// The Crystal Keep of player i (gems, Active or Rested).
function keepH(i) {
  const p = S.players[i],
    nm = esc(p.name),
    dbg = ui.debug,
    act = p.keep.filter(c => !c.rested).length;
  return `<div class="zone keepz" role="group" aria-label="${nm} Crystal Keep, ${act} of ${p.keep.length} Active${p.energy > 0 ? ', plus ' + p.energy + ' one-time energy marker' : ''}"><div class="zl">Crystal Keep</div><div class="gems">${p.keep.map(c => cardH(c, 'keep')).join('')}</div><div class="kn"><b>${act}/${p.keep.length}</b> Active${p.energy > 0 ? ` <span class="en" title="One-time energy marker: counts as 1 extra Crystal once, then it is gone">⚡ ${p.energy}</span>` : ''}${dbg ? `<button class="mini" data-cry="${i}|-1" aria-label="Remove a Crystal for ${nm}">−</button><button class="mini" data-cry="${i}|1" aria-label="Add a Crystal for ${nm}">+</button>` : ''}${p.charged ? ' <span class="hint">charged</span>' : ''}</div></div>`;
}
// One player's whole half of the table: Destination, Battleground, Camp, Captain, Keep, hand.
// pos is 'me' (bottom) or 'opp' (top).
function side(i, pos) {
  const p = S.players[i],
    hid = isAI(i) && !S.ai.show,
    d = p.dest,
    nm = esc(p.name),
    dbg = ui.debug;
  ui.zp = p.name;
  const ab = (k, dl, what) =>
    dbg
      ? `<button class="mini" data-adj="${i}|${k}|${dl}" aria-label="${dl > 0 ? 'Increase' : 'Decrease'} ${what} for ${nm}">${dl > 0 ? '+' : '−'}</button>`
      : '';
  const nx =
    d.cur === 0
      ? 'Breached: the next unblocked attack scores its TP'
      : S.cfg.instRecover
        ? 'Unblocked attacks deal Strength; reaching 0 scores and restores it at once. Any damage restores a breached one'
        : 'Unblocked attacks deal Strength; at 0 it breaches. Any damage to a breached one restores it';
  const capn = ((S.cfg.decks[p.dk] || []).find(e => e.cap) || { name: 'Captain' }).name,
    thr = S.cfg.threshold,
    on = S.cur === i && S.winner === null && S.phase !== 'mull';
  const sc = S.cfg.tpScale || 1,
    no = Math.ceil(thr / sc),
    full = Math.floor(p.treasure / sc),
    part = p.treasure % sc,
    ex = Math.max(0, p.treasure - thr),
    orbs =
      Array.from(
        { length: no },
        (_, k) => `<i class="${k < full ? 'on' : k === full && part ? 'half' : ''}">${sc}</i>`
      ).join('') + (ex ? `<i class="xtra" title="${ex} Treasure beyond ${thr}">+${ex}</i>` : '');
  const plate = `<div class="plate ${on ? 'on' : ''}"><h3>${nm}</h3>${isAI(i) && !/AI/.test(p.name) ? '<span class="tag">AI</span>' : ''}${on ? '<span class="turnflag">Turn</span>' : ''}</div>`;
  const orbz = `<div class="zone orbz" role="img" aria-label="${nm} Treasure ${p.treasure} of ${thr}${ex ? ', ' + ex + ' beyond the goal' : ''}, Aether ${p.ae.pool}"><div class="ot"><span class="tl">Treasure</span><span class="tv">${p.treasure}<small>/${thr}</small></span>${ab('treasure', -sc, 'Treasure')}${ab('treasure', sc, 'Treasure')}</div><div class="pips" aria-hidden="true" style="--cols:${Math.ceil((no + (ex ? 1 : 0)) / 2)}">${orbs}</div><div class="ae">Aether <b>${p.ae.pool}</b>${ab('ae.pool', -1, 'Aether')}${ab('ae.pool', 1, 'Aether')}${dbg ? ` <button class="mini" data-lock="${i}" aria-label="Toggle the Descend lock for ${nm}">${esc(capn)} ${p.locked ? 'locked' : 'ready'}</button>` : ''}</div></div>`;
  const hand = hid
    ? `<div class="zone hand" role="group" aria-label="${nm} hand, hidden, ${p.hand.length} cards"><div class="zl">Hand<em>${p.hand.length}</em></div><div class="cs">${p.hand.map(backH).join('')}</div></div>`
    : zone('Hand', p.hand, 'hand', 'hand');
  const flip = !!ui.capFlip[i],
    capz = p.capz.length
      ? zone(
          'Captain',
          flip ? p.capz.map(c => Object.assign({}, c, { flipped: true })) : p.capz,
          'cap',
          'cpz',
          `<button type="button" class="flipb" data-g="capflip" data-pi="${i}" aria-pressed="${flip}" title="${flip ? 'Showing the Descended side. Press to see the front again.' : 'Look at the back (Descended) side of this Captain.'}">Flip</button>`
        )
      : `<div class="zone cpz"><div class="zl">Captain</div><div class="cs"><span class="empty">${p.locked ? 'left the field' : 'on the field'}</span></div></div>`;
  const right = `<div class="right"><div class="zone dz${(ui.mode === 'attack' && i !== S.cur && S.winner === null) || (ui.fxLegal && ui.fxLegal.includes('dest' + i)) ? ' tgt' : ''}" data-dest="${i}" role="group" aria-label="${nm} Destination, Strength ${d.cur} of ${d.max}${d.cur === 0 ? ', breached' : ''}"><div class="zl">Destination</div><div class="dest"><div class="dn"><span class="dv">${d.cur}</span><small>/${d.max}</small>${d.bb ? ` <span class="chip up">+${d.bb} this battle</span>` : ''} ${d.cur === 0 ? '<span class="tag st">Breached</span>' : ''}</div><div class="hp" role="meter" aria-label="Destination Strength" aria-valuemin="0" aria-valuemax="${d.max}" aria-valuenow="${d.cur}"><i class="gh"></i><i class="fl" style="width:${d.max ? Math.round((d.cur / d.max) * 100) : 0}%"></i></div><div class="nx">${nx}</div>${dbg ? `<div class="nx">Edit: current ${ab('dest.cur', -100, 'Destination current Strength')}${ab('dest.cur', 100, 'Destination current Strength')} max ${ab('dest.max', -100, 'Destination maximum Strength')}${ab('dest.max', 100, 'Destination maximum Strength')}</div>` : ''}</div></div>${pileZ(i)}</div>`;
  return `<section class="side ${pos} p${i} ${on ? 'cur' : ''}" aria-label="${nm}${isAI(i) ? AIT() : ''} board"><div class="capcol">${capz}${plate}</div>${zone('Camp', p.camp, 'camp', 'camp')}${zone('Battleground', p.bg, 'bg', 'field')}${right}${orbz}${keepH(i)}${hand}${deckZ(i)}</section>`;
}
