// Grand Quest relay: pairs two players by room code and passes their messages along.
// One Durable Object per room. The first player in is the host, the second is the guest.

const ALLOWED = ['https://juun-llana.github.io'];

function originOk(origin, env) {
  if (ALLOWED.includes(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  const extra = (env.EXTRA_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{4,8})$/);
    if (!m) return new Response('Grand Quest relay is running.', { status: 200 });
    if (req.headers.get('Upgrade') !== 'websocket')
      return new Response('Expected a websocket.', { status: 426 });
    if (!originOk(req.headers.get('Origin') || '', env))
      return new Response('Not allowed from this site.', { status: 403 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase()));
    return room.fetch(req);
  },
};

export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    // Keeps connections alive without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req) {
    const q = new URL(req.url).searchParams;
    const role = q.get('role') === 'guest' ? 'guest' : 'host';
    const tok = (q.get('tok') || '').slice(0, 64);
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // A browser cannot read an HTTP error from a failed websocket, so refuse by closing with a code.
    const refuse = (code, why) => {
      server.accept();
      server.close(code, why);
      return new Response(null, { status: 101, webSocket: client });
    };
    if (tok.length < 8) return refuse(4400, 'Missing key');

    // Each seat is claimed by a secret key the player's browser makes, so only that player can come back to it.
    const toks = (await this.ctx.storage.get('toks')) || {};
    if (role === 'host') {
      if (toks.host && toks.host !== tok) return refuse(4409, 'Room code already in use');
      if (!toks.host) {
        toks.host = tok;
        await this.ctx.storage.put('toks', toks);
      }
    } else {
      if (!toks.host) return refuse(4404, 'No game with that code');
      if (toks.guest && toks.guest !== tok) return refuse(4409, 'Room is full');
      if (!toks.guest) {
        toks.guest = tok;
        await this.ctx.storage.put('toks', toks);
      }
    }
    await this.ctx.storage.deleteAlarm();

    // A seat has one connection. A new one from the same player replaces the old, stale one.
    for (const old of this.ctx.getWebSockets(role)) {
      try {
        old.serializeAttachment({ replaced: true });
        old.close(4001, 'Replaced');
      } catch (e) {}
    }
    this.ctx.acceptWebSocket(server, [role]);
    const others = this.ctx.getWebSockets(role === 'host' ? 'guest' : 'host');
    if (others.length) {
      for (const ws of [...others, server]) {
        try {
          ws.send(JSON.stringify({ srv: 'peer', on: 1 }));
        } catch (e) {}
      }
    } else server.send(JSON.stringify({ srv: 'wait' }));
    return new Response(null, { status: 101, webSocket: client });
  }

  others(ws) {
    const role = this.ctx.getTags(ws)[0];
    return this.ctx.getWebSockets(role === 'host' ? 'guest' : 'host');
  }

  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 1000000) return;
    for (const o of this.others(ws)) {
      try {
        o.send(msg);
      } catch (e) {}
    }
  }

  async gone(ws) {
    const att = ws.deserializeAttachment && ws.deserializeAttachment();
    if (att && att.replaced) return; // replaced by the same player's new connection: nobody left
    for (const o of this.others(ws)) {
      try {
        o.send(JSON.stringify({ srv: 'peer', on: 0 }));
      } catch (e) {}
    }
    const live = this.ctx.getWebSockets().filter(w => w !== ws);
    // Empty room: forget the seats after 30 minutes.
    if (!live.length) await this.ctx.storage.setAlarm(Date.now() + 30 * 60 * 1000);
  }

  async alarm() {
    if (!this.ctx.getWebSockets().length) await this.ctx.storage.deleteAll();
  }

  async webSocketClose(ws, code) {
    await this.gone(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch (e) {}
  }
  async webSocketError(ws) {
    await this.gone(ws);
  }
}
