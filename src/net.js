// ONLINE PLAY. Both players run the same game and apply the same actions in the same order ("lockstep").
// Only moves travel over the network, never the whole game. Three ways to connect, tried in this order:
//   1. Cloudflare relay (RELAY_URL; the code is in ../relay/). Survives phone lock and reloads.
//   2. PeerJS room codes (public service, may fail on strict networks).
//   3. Manual copy-paste codes.
// Needs: ui-state.js (S, ui, hist), ui-dispatch.js (D). Used by: render.js, menus.js, init.js.

// NET = the state of the online connection (null-ish when playing offline).
// role is 'host' (Player 1) or 'guest' (Player 2); n counts the actions both sides have applied.
const NET = { on: false, pc: null, dc: null, role: null, me: 0, n: 0, cfg: null };
const RTC =
  window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection;
const NOP =
  'Online play needs WebRTC, and this page is blocking it (common inside the Claude artifact viewer or an in-app browser). Download the HTML file and open it in Safari, Chrome or Firefox.';
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
// Waits until the browser has found all its network addresses (needed for copy-paste codes).
function netGather(pc) {
  return new Promise(r => {
    if (pc.iceGatheringState === 'complete') return r();
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState === 'complete') r();
    });
    setTimeout(r, 5000);
  });
}
// Packs a connection offer/answer into a short code the players can copy and paste (manual mode).
const netEnc = d => {
  const L = d.sdp.split(/\r?\n/),
    g = k => {
      const l = L.find(x => x.startsWith('a=' + k + ':'));
      return l ? l.slice(k.length + 3) : '';
    };
  const fp = g('fingerprint')
      .split(' ')[1]
      .split(':')
      .map(x => parseInt(x, 16)),
    fb = btoa(String.fromCharCode(...fp)).replace(/=+$/, '');
  const cs = L.filter(x => x.startsWith('a=candidate:'))
    .map(x => x.slice(12).split(' '))
    .filter(f => f[2].toLowerCase() === 'udp' && f[1] === '1')
    .map(f => [f[0], f[3], f[4], f[5], f[7]].join(','));
  return [g('ice-ufrag'), g('ice-pwd'), fb, cs.join(';')].join('|');
};
// Unpacks a pasted code back into a connection description. Throws if the code is incomplete.
const netDec = (t, type) => {
  const [u, p, fb, cs] = t.replace(/\s+/g, '').split('|');
  if (!u || !p || !fb) throw Error('code is incomplete');
  const raw = atob(fb),
    fp = [...raw].map(c => c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')).join(':');
  const cands = (cs || '')
    .split(';')
    .filter(Boolean)
    .map(c => {
      const f = c.split(',');
      return 'a=candidate:' + f[0] + ' 1 udp ' + f[1] + ' ' + f[2] + ' ' + f[3] + ' typ ' + f[4];
    });
  const sdp = [
    'v=0',
    'o=- 1 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    'a=ice-ufrag:' + u,
    'a=ice-pwd:' + p,
    'a=fingerprint:sha-256 ' + fp,
    'a=setup:' + (type === 'offer' ? 'actpass' : 'active'),
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    ...cands,
    '',
  ].join('\r\n');
  return { type, sdp };
};
// Ends any online connection (relay, PeerJS or manual) and forgets the saved game.
function netClose() {
  NET.rmMine = NET.rmPeer = false;
  try {
    NET.dc && NET.dc.close();
  } catch (e) {}
  try {
    NET.pc && NET.pc.close();
  } catch (e) {}
  try {
    NET.conn && NET.conn.close();
  } catch (e) {}
  try {
    NET.peer && NET.peer.destroy();
  } catch (e) {}
  try {
    if (NET.ws) {
      const w = NET.ws;
      NET.ws = null;
      w.onclose = null;
      w.close();
    }
  } catch (e) {}
  clearInterval(NET.ping);
  clearTimeout(NET.pt);
  clearTimeout(NET.rt2);
  clearTimeout(NET.st);
  NET.sess = null;
  NET.away = false;
  try {
    localStorage.removeItem('gq.net');
  } catch (e) {}
  NET.on = false;
  NET.pc = NET.dc = NET.conn = NET.peer = null;
  NET.buf = {};
}
// Sends one message to the other player, over whichever connection is in use.
function netSend(m) {
  if (NET.ws) {
    if (NET.ws.readyState === 1) NET.ws.send(JSON.stringify(m));
    return;
  }
  if (NET.conn && NET.conn.open) NET.conn.send(m);
  else if (NET.dc && NET.dc.readyState === 'open') NET.dc.send(JSON.stringify(m));
}
// Handles every message from the other player: 'init' (starting state), 'ready', 'act' (their move,
// which we apply to our own copy), 'hello' / 'sync' (catching up after a dropped connection).
function netHandle(m) {
  if (m.k === 'rematch' && NET.on) {
    NET.rmPeer = true;
    if (NET.role === 'host' && NET.rmMine) return rematchHost();
    ui.msg = 'Your friend wants a rematch. Press Rematch to accept.';
    ui.err = false;
    return render();
  }
  if (m.k === 'init' && NET.role === 'guest') {
    FXQ.atk = null;
    hist = [];
    S = m.state;
    NET.me = 1;
    NET.n = 0;
    netSetup();
    ui.start = false;
    ui.first = false;
    ui.net = null;
    NET.rmMine = NET.rmPeer = false;
    ui.msg = m.rm ? 'Rematch started. You are Player 2.' : 'Connected. You are Player 2.';
    ui.err = false;
    ui.sel = null;
    ui.mode = null;
    render();
    netSave();
    netSend({ k: 'ready', rm: !!m.rm });
  } else if (m.k === 'ready' && NET.role === 'host') {
    NET.me = 0;
    NET.n = 0;
    netSetup();
    ui.start = false;
    ui.first = false;
    ui.net = null;
    ui.msg = m.rm ? 'Rematch started. You are Player 1.' : 'Connected. You are Player 1.';
    ui.err = false;
    ui.sel = null;
    ui.mode = null;
    render();
    netSave();
  } else if (m.k === 'hello' && NET.on) {
    const mn = NET.n,
      ml = S.log.length;
    if (mn > m.n || (mn === m.n && ml !== m.L && NET.role === 'host'))
      netSend({ k: 'sync', n: mn, state: JSON.parse(JSON.stringify(S)) });
  } else if (m.k === 'sync' && NET.on && m.state) {
    FXQ.atk = null;
    hist = [];
    S = m.state;
    NET.n = m.n;
    netSetup();
    ui.sel = null;
    ui.mode = null;
    ui.menu = null;
    ui.msg = 'Back in sync with your friend.';
    ui.err = false;
    netSave();
    render();
  } else if (m.k === 'act' && NET.on) {
    try {
      const B = S;
      S = GQ.act(S, m.a);
      NET.n++;
      fxNote(m.a, B);
      ui.mode = null;
      ui.sel = null;
      ui.menu = null;
      ui.msg = S.log[S.log.length - 1];
      ui.err = false;
      if (m.L !== S.log.length) {
        ui.msg = 'Out of sync with your friend (log length differs). Start a new online game.';
        ui.err = true;
      }
      netSave();
    } catch (e) {
      ui.msg = 'Friend action failed: ' + e.message + '. The games may be out of sync.';
      ui.err = true;
    }
    render();
  }
}
// Online rematch: press it, tell the friend, and when both have pressed the host deals the new game.
function rematchOnline() {
  if (NET.rmMine) return;
  NET.rmMine = true;
  netSend({ k: 'rematch' });
  if (NET.role === 'host' && NET.rmPeer) return rematchHost();
  ui.msg = NET.rmPeer ? 'Rematch accepted.' : 'Rematch requested. Waiting for your friend…';
  ui.err = false;
  render();
}
// Host only: start the new online game with the same rules and send it to the guest (same path as the first start).
function rematchHost() {
  NET.rmMine = NET.rmPeer = false;
  hist = [];
  FXQ.atk = null;
  S = GQ.newGame(Object.assign({}, S.cfg));
  NET.n = 0;
  netSetup();
  Object.assign(ui, { sel: null, mode: null, menu: null, err: false, cc: false });
  ui.msg = 'Rematch started. You are Player 1.';
  netSend({ k: 'init', state: JSON.parse(JSON.stringify(S)), rm: true });
  render();
  netSave();
}
// The connection is open. The host sends the starting game state to the guest.
function netOpened() {
  if (ui.net) ui.net.state = 'open';
  if (NET.role === 'host') {
    /* The game only starts now that both players are here: deal a fresh one (new shuffle, new opening hands) instead of the one made when the room opened, so nobody has seen cards or mulliganed early. */
    if (!NET.on) {
      hist = [];
      FXQ.atk = null;
      S = GQ.newGame(Object.assign({}, S.cfg));
      S.players[0].name = 'You';
      S.players[1].name = 'Friend';
    }
    const st = JSON.parse(JSON.stringify(S));
    netSend({ k: 'init', state: st });
  }
}
// The connection ended for good (manual / PeerJS mode).
function netGone() {
  if (NET.on) {
    NET.on = false;
    ui.msg = 'Your friend disconnected.';
    ui.err = true;
    render();
  } else if (ui.net && ui.net.state === 'open') {
    ui.net.state = 'closed';
    ui.net.err = 'The connection closed before the game started.';
    render();
  }
}
// Hooks up a manual (copy-paste) data channel.
function netWire(dc) {
  NET.dc = dc;
  dc.onopen = netOpened;
  dc.onmessage = ev => {
    let m;
    try {
      m = JSON.parse(ev.data);
    } catch (e) {
      return;
    }
    netHandle(m);
  };
  dc.onclose = netGone;
}
/* ---- room codes through PeerJS's free matchmaking server (the game still runs directly between the two browsers) ---- */
const NETNO =
  'Could not reach the matchmaking server. Check your connection, or use the manual codes below. (This does not work inside the Claude artifact viewer: open your hosted link or the downloaded file.)';
// Makes a random 5-character room code (no look-alike letters such as 0/O or 1/I).
const netCode = () =>
  Array.from(
    { length: 5 },
    () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 31)]
  ).join('');
// Turns a PeerJS error into a message a player can understand.
function netErr(e) {
  const t = e && e.type;
  return t === 'peer-unavailable'
    ? 'No game found with that code. Check it and try again.'
    : t === 'unavailable-id'
      ? 'Code clash, try again.'
      : t === 'webrtc'
        ? NOP
        : NETNO + ' [' + (t || (e && e.message) || 'unknown') + ']';
}
// Hooks up a PeerJS connection.
function netWireConn(c) {
  NET.conn = c;
  c.on('open', netOpened);
  c.on('data', m => {
    if (m && typeof m === 'object') netHandle(m);
  });
  c.on('close', netGone);
  c.on('error', e => {
    if (ui.net) {
      ui.net.err = netErr(e);
      render();
    }
  });
}
/* ---- relay through your own Cloudflare Worker (see the relay folder): both browsers connect to it and it passes their moves along, so it works on any network. Put the worker address in RELAY_URL, like wss://gq-relay.yourname.workers.dev. A dropped connection comes back by itself (same room, same seat, secret key kept in this browser) and a reloaded page can Rejoin. ---- */
const RELAY_URL = 'wss://gq-relay.grand-quest.workers.dev';
// Is the Cloudflare relay set up? (RELAY_URL in this file, or window.GQ_RELAY_URL)
const relayOn = () => !!(window.GQ_RELAY_URL || RELAY_URL);
const NOR =
  'Could not connect to the game relay. Check your connection or any content blocker, or use the manual codes below.';
// Is the relay WebSocket open right now?
const relayUp = () => !!(NET.ws && NET.ws.readyState === 1);
// True while a move would be lost: the friend is away, or we are reconnecting.
// D() refuses moves in this state.
const relayAway = () => !!(NET.on && NET.sess && (NET.away || !relayUp()));
// This device's secret seat token for a room. The relay uses it to know it is the same player coming back.
const netTok = () => {
  try {
    const a = new Uint8Array(12);
    crypto.getRandomValues(a);
    return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  }
};
// Opens (or re-opens) the WebSocket to the relay for a room. Also handles the messages the relay
// itself sends ('srv': peer on/off) and schedules reconnects.
function relayOpen(role, code, tok) {
  return new Promise((res, rej) => {
    const base = String(window.GQ_RELAY_URL || RELAY_URL).replace(/\/+$/, '');
    let ws,
      fin = false;
    try {
      ws = new WebSocket(base + '/room/' + code + '?role=' + role + '&tok=' + tok);
    } catch (e) {
      rej(Error(NOR));
      return;
    }
    NET.ws = ws;
    const ok = () => {
        if (!fin) {
          fin = true;
          clearTimeout(tm);
          res();
        }
      },
      bad = (m, fatal) => {
        if (!fin) {
          fin = true;
          clearTimeout(tm);
          const e = Error(m);
          e.fatal = !!fatal;
          rej(e);
        }
      };
    const tm = setTimeout(() => {
      if (NET.ws === ws) {
        NET.ws = null;
        ws.onclose = null;
        try {
          ws.close();
        } catch (e) {}
      }
      bad(NOR);
    }, 10000);
    ws.onopen = () => {
      clearInterval(NET.ping);
      NET.ping = setInterval(() => relayPing(ws), 20000);
    };
    ws.onmessage = ev => {
      if (typeof ev.data !== 'string') return;
      if (ev.data === 'pong') {
        clearTimeout(NET.pt);
        return;
      }
      let m;
      try {
        m = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (m.srv === 'wait') {
        ok();
        relayPeer(false, true);
      } else if (m.srv === 'peer') {
        ok();
        relayPeer(!!m.on);
      } else netHandle(m);
    };
    ws.onclose = ev => {
      if (NET.ws !== ws) return;
      clearInterval(NET.ping);
      clearTimeout(NET.pt);
      NET.ws = null;
      if (!fin)
        return bad(
          ev.code === 4404
            ? 'No game found with that code. Check it and try again.'
            : ev.code === 4409
              ? role === 'host'
                ? 'CLASH'
                : 'That room is already full.'
              : ev.code === 4001
                ? 'This game was opened in another tab.'
                : NOR,
          ev.code === 4404 || ev.code === 4409 || ev.code === 4001
        );
      if (ev.code === 4001) return relayFail('This game was opened in another tab or window.');
      relayLost();
    };
  });
}
// Heartbeat: pings every 20 seconds and gives up on the socket if no pong arrives within 8.
function relayPing(ws) {
  if (NET.ws !== ws || ws.readyState !== 1) return;
  try {
    ws.send('ping');
  } catch (e) {}
  clearTimeout(NET.pt);
  NET.pt = setTimeout(() => {
    if (NET.ws === ws) {
      NET.ws = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch (e) {}
      relayLost();
    }
  }, 8000);
}
// The friend went away or came back. Updates the banner and, on return, starts a resync.
function relayPeer(on, wait) {
  if (NET.on && NET.sess) {
    if (on) {
      NET.away = false;
      ui.msg = 'Your friend is here.';
      ui.err = false;
      relayHello();
    } else {
      NET.away = true;
      ui.msg = wait
        ? 'Reconnected. Waiting for your friend…'
        : 'Your friend is away. Waiting for them to come back…';
      ui.err = true;
    }
    render();
    return;
  }
  if (on) netOpened();
  else if (ui.net && NET.role === 'host' && ui.net.state === 'open') {
    ui.net.state = 'room';
    render();
  }
}
// Tells the other side how many actions we have applied, so the one that is behind can catch up.
function relayHello() {
  netSend({ k: 'hello', n: NET.on ? NET.n : -1, L: S.log.length });
}
// Our own connection dropped. Show 'Reconnecting' and try again.
function relayLost() {
  if (!NET.sess) return;
  if (NET.on) {
    ui.msg = 'Connection lost. Reconnecting…';
    ui.err = true;
    render();
  }
  relayRetry(0);
}
// Reconnect attempt number i, waiting a little longer each time.
function relayRetry(i, now) {
  clearTimeout(NET.rt2);
  if (!NET.sess || relayUp()) return;
  if (i > 150) return relayFail('Could not get back into the game. Press New and start again.');
  NET.rt2 = setTimeout(
    () => {
      if (!NET.sess || relayUp()) return;
      const q = NET.sess;
      relayOpen(q.role, q.code, q.tok).then(
        () => {},
        e => {
          if (e.fatal || e.message === 'CLASH')
            relayFail(
              /^No game/.test(e.message)
                ? 'That online room has expired. Press New to start a new game.'
                : /already full|CLASH/.test(e.message)
                  ? 'Someone else has this seat in the room.'
                  : e.message
            );
          else relayRetry(i + 1);
        }
      );
    },
    now ? 0 : Math.min(1000 * (i + 1), 5000)
  );
}
// Gives up reconnecting and tells the player why.
function relayFail(m) {
  const was = NET.on;
  NET.on = false;
  NET.sess = null;
  try {
    NET.ws && ((NET.ws.onclose = null), NET.ws.close());
  } catch (e) {}
  NET.ws = null;
  clearInterval(NET.ping);
  clearTimeout(NET.rt2);
  try {
    localStorage.removeItem('gq.net');
  } catch (e) {}
  ui.msg = m;
  ui.err = true;
  if (was || ui.net) {
    if (ui.net) {
      ui.net.err = m;
      ui.net.state = ui.net.role === 'host' ? 'starting' : 'join';
    }
  }
  render();
}
// Reconnect immediately (called when the tab becomes visible, the network returns, or a page is restored).
function relayKick() {
  if (!NET.sess || (NET.ws && NET.ws.readyState === 0)) return;
  if (relayUp()) relayPing(NET.ws);
  else relayRetry(0, true);
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) relayKick();
});
addEventListener('online', relayKick);
addEventListener('pageshow', relayKick);
/* the game state is saved on this device after every move, so a reloaded page can Rejoin */
// Writes the online game to localStorage ('gq.net') so it can be rejoined after a reload.
function netSaveNow() {
  if (!NET.on || !NET.sess) return;
  if (S.winner !== null) {
    try {
      localStorage.removeItem('gq.net');
    } catch (e) {}
    return;
  }
  LS.set('gq.net', { sess: NET.sess, me: NET.me, n: NET.n, t: Date.now(), state: S });
}
// netSaveNow, but only when something changed (called after every move).
function netSave() {
  if (!NET.on || !NET.sess) return;
  clearTimeout(NET.st);
  NET.st = setTimeout(netSaveNow, 400);
}
addEventListener('pagehide', netSaveNow);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) netSaveNow();
});
// Reloads the saved online game and reconnects to the same room and seat.
function netRejoin() {
  const sv = ui.rejoin;
  if (!sv) return;
  ui.rejoin = null;
  netClose();
  LS.set('gq.net', sv);
  NET.sess = sv.sess;
  NET.role = sv.sess.role;
  NET.me = sv.me;
  NET.n = sv.n;
  NET.away = true;
  FXQ.atk = null;
  hist = [];
  S = sv.state;
  netSetup();
  ui.start = false;
  ui.first = false;
  ui.net = null;
  ui.sel = null;
  ui.mode = null;
  ui.menu = null;
  ui.msg = 'Reconnecting…';
  ui.err = false;
  render();
  relayRetry(0, true);
}
async function netHostRelay() {
  netClose();
  NET.role = 'host';
  const tok = netTok();
  let code, err;
  for (let i = 0; i < 3; i++) {
    code = netCode();
    NET.sess = { code, role: 'host', tok };
    try {
      await relayOpen('host', code, tok);
      err = null;
      break;
    } catch (e) {
      err = e;
      if (e.message !== 'CLASH') break;
    }
  }
  if (err) {
    NET.sess = null;
    throw err.message === 'CLASH' ? Error('Could not make a room, try again.') : err;
  }
  if (ui.net) {
    ui.net.code = code;
    ui.net.state = 'room';
    render();
  }
}
async function netJoinRelay(code) {
  netClose();
  NET.role = 'guest';
  code = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) throw Error('Enter the room code your friend gave you.');
  if (ui.net) ui.net.state = 'joining';
  NET.sess = { code, role: 'guest', tok: netTok() };
  try {
    await relayOpen('guest', code, NET.sess.tok);
  } catch (e) {
    netClose();
    if (ui.net) {
      ui.net.err = e.message;
      ui.net.state = 'join';
      render();
    }
  }
}
// Host a game: through the relay if configured, otherwise PeerJS.
const netHostAny = () =>
  relayOn()
    ? netHostRelay().catch(e => {
        if (ui.net) {
          ui.net.err = (e && e.message) || String(e);
          ui.net.state = 'starting';
          render();
        }
      })
    : netHostPeer();
// Join a game by room code: through the relay if configured, otherwise PeerJS.
const netJoinAny = c =>
  relayOn()
    ? netJoinRelay(c).catch(e => {
        if (ui.net) {
          ui.net.err = (e && e.message) || String(e);
          ui.net.state = 'join';
          render();
        }
      })
    : netJoinPeer(c);
// Host through PeerJS (the fallback when no relay is set up).
function netHostPeer() {
  netClose();
  NET.role = 'host';
  if (!window.Peer) throw Error(NETNO);
  const code = netCode(),
    p = (NET.peer = new Peer('gqr-' + code, window.GQ_PEER_OPTS || {}));
  setTimeout(() => {
    if (NET.peer === p && ui.net && ui.net.state === 'starting' && !ui.net.err) {
      ui.net.err = NETNO + ' [timed out]';
      render();
    }
  }, 12000);
  p.on('open', () => {
    if (ui.net) {
      ui.net.code = code;
      ui.net.state = 'room';
      render();
    }
  });
  p.on('connection', c => {
    if (NET.conn) {
      c.close();
      return;
    }
    netWireConn(c);
  });
  p.on('error', e => {
    if (!ui.net) return;
    if (e.type === 'unavailable-id') {
      try {
        netHostPeer();
      } catch (_) {}
      return;
    }
    ui.net.err = netErr(e);
    render();
  });
}
// Join through PeerJS.
function netJoinPeer(code) {
  netClose();
  NET.role = 'guest';
  if (!window.Peer) throw Error(NETNO);
  code = String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) throw Error('Enter the room code your friend gave you.');
  const p = (NET.peer = new Peer(undefined, window.GQ_PEER_OPTS || {}));
  p.on('open', () => {
    const c = p.connect('gqr-' + code, { reliable: true });
    netWireConn(c);
    ui.net.state = 'joining';
    render();
    setTimeout(() => {
      if (NET.conn === c && ui.net && ui.net.state === 'joining') {
        ui.net.err =
          'Could not connect. The host may have closed the game, or a network is blocking direct links. Try the manual codes.';
        ui.net.state = 'join';
        render();
      }
    }, 15000);
  });
  p.on('error', e => {
    if (!ui.net) return;
    ui.net.err = netErr(e);
    ui.net.state = 'join';
    render();
  });
  ui.net.state = 'joining';
}
// Turns the game into an online game: the other seat becomes a 'remote' player controlled by the friend's moves.
function netSetup() {
  NET.on = true;
  const me = NET.me;
  S.ai = { seats: [me !== 0, me !== 1], show: false, lvl: 'remote' };
  S.players[me].name = 'You';
  S.players[1 - me].name = 'Friend';
}
async function netHost() {
  netClose();
  NET.role = 'host';
  const pc = (NET.pc = (() => {
    if (!RTC) throw Error(NOP);
    return new RTC(ICE);
  })());
  netWire(pc.createDataChannel('gq'));
  await pc.setLocalDescription(await pc.createOffer());
  await netGather(pc);
  ui.net.code = netEnc(pc.localDescription);
  ui.net.state = 'offer';
  render();
}
async function netJoin(txt) {
  netClose();
  NET.role = 'guest';
  const pc = (NET.pc = (() => {
    if (!RTC) throw Error(NOP);
    return new RTC(ICE);
  })());
  pc.ondatachannel = e => netWire(e.channel);
  await pc.setRemoteDescription(netDec(txt, 'offer'));
  await pc.setLocalDescription(await pc.createAnswer());
  await netGather(pc);
  ui.net.code = netEnc(pc.localDescription);
  ui.net.state = 'answer';
  render();
}
async function netFinish(txt) {
  await NET.pc.setRemoteDescription(netDec(txt, 'answer'));
  ui.net.state = 'connecting';
  render();
}
// The online dialog (room code, invite link, status, copy buttons).
function netDlg() {
  const n = ui.net,
    host = n.role === 'host';
  let body = '';
  const manual = `<div class="bar"><button type="button" data-net="manual">Use manual codes instead</button></div>`;
  if (host) {
    if (n.state === 'starting')
      body = n.err
        ? `<p>Could not set up a room.</p><div class="bar"><button class="pri" type="button" data-net="retry">Try again</button><button type="button" data-net="manual">Use manual codes instead</button></div>`
        : '<p>Setting up your room…</p>';
    else if (n.state === 'room')
      body = `<p>Tell your friend this room code (or send them the link):</p><div class="roomc" aria-label="Room code ${esc(n.code)}">${esc(n.code)}</div><div class="bar"><button class="pri" type="button" data-net="copycode">Copy code</button><button type="button" data-net="copylink">Copy link</button></div><p>Waiting for your friend to join…</p>${manual}`;
    else if (n.state === 'offer')
      body = `<p>1. Send this code to your friend (message, chat, anything).</p><textarea id="nt-out" readonly rows="4">${esc(n.code)}</textarea><div class="bar"><button type="button" data-net="copy">Copy code</button></div><p>2. Paste the code they send back here:</p><textarea id="nt-in" rows="4" placeholder="Paste your friend's reply code"></textarea><div class="bar"><button class="pri" type="button" data-net="finish">Connect</button></div>`;
    else
      body = `<p>Connecting… the game starts when the link opens. If this takes more than 20 seconds, cancel and try again (some networks block direct connections).</p>`;
  } else {
    if (n.state === 'join')
      body = `<p>Enter the room code from your friend:</p><input id="nt-code" class="roomi" type="text" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(n.code || '')}" placeholder="K7QX2"><div class="bar"><button class="pri" type="button" data-net="joinpeer">Join</button></div>${manual}`;
    else if (n.state === 'joining') body = '<p>Connecting to your friend…</p>';
    else if (n.state === 'answer')
      body = `<p>Send this reply code back to the host. The game starts as soon as they press Connect.</p><textarea id="nt-out" readonly rows="4">${esc(n.code)}</textarea><div class="bar"><button type="button" data-net="copy">Copy code</button></div>`;
    else if (n.state === 'starting') body = '<p>Creating your reply code…</p>';
    else
      body = `<p>Paste the invite code your friend sent you:</p><textarea id="nt-in" rows="4" placeholder="Paste the host's invite code"></textarea><div class="bar"><button class="pri" type="button" data-net="join">Create reply code</button></div>`;
  }
  return `<div id="start" role="dialog" aria-modal="true" aria-labelledby="nt-t"><div class="box"><h2 id="nt-t">${host ? 'Host an online game' : 'Join an online game'}</h2>${body}<div class="err" role="alert">${esc(n.err || '')}</div><div class="bar"><button type="button" data-net="cancel">Cancel</button></div></div></div>`;
}
