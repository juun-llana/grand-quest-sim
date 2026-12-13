// Grand Quest relay: pairs two players by room code and passes their messages along.
// One Durable Object per room. The first player in is the host, the second is the guest.

const ALLOWED = [
  'https://juun-llana.github.io',
];

function originOk(origin, env) {
  if (ALLOWED.includes(origin)) return true;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  const extra = (env.EXTRA_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
  return extra.includes(origin);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{4,8})$/);
    if (!m) return new Response('Grand Quest relay is running.', { status: 200 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a websocket.', { status: 426 });
    if (!originOk(req.headers.get('Origin') || '', env)) return new Response('Not allowed from this site.', { status: 403 });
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
    const role = new URL(req.url).searchParams.get('role') === 'guest' ? 'guest' : 'host';
    const hosts = this.ctx.getWebSockets('host');
    const guests = this.ctx.getWebSockets('guest');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // A browser cannot read an HTTP error from a failed websocket, so refuse by closing with a code.
    const refuse = (code, why) => { server.accept(); server.close(code, why); return new Response(null, { status: 101, webSocket: client }); };
    if (role === 'host' && hosts.length) return refuse(4409, 'Room code already in use');
    if (role === 'guest' && !hosts.length) return refuse(4404, 'No game with that code');
    if (role === 'guest' && guests.length) return refuse(4409, 'Room is full');

    this.ctx.acceptWebSocket(server, [role]);
    if (role === 'host') server.send(JSON.stringify({ srv: 'wait' }));
    else for (const ws of [...hosts, server]) ws.send(JSON.stringify({ srv: 'peer', on: 1 }));
    return new Response(null, { status: 101, webSocket: client });
  }

  others(ws) {
    const role = this.ctx.getTags(ws)[0];
    return this.ctx.getWebSockets(role === 'host' ? 'guest' : 'host');
  }

  webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > 1000000) return;
    for (const o of this.others(ws)) { try { o.send(msg); } catch (e) {} }
  }

  gone(ws) {
    const role = this.ctx.getTags(ws)[0];
    for (const o of this.others(ws)) {
      try { o.send(JSON.stringify({ srv: 'peer', on: 0 })); } catch (e) {}
      if (role === 'host') { try { o.close(4410, 'Host left'); } catch (e) {} }
    }
  }

  webSocketClose(ws, code) { this.gone(ws); try { ws.close(code === 1005 ? 1000 : code); } catch (e) {} }
  webSocketError(ws) { this.gone(ws); }
}
