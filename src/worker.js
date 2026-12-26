import { DurableObject } from 'cloudflare:workers';
import { newMatch, step, TPS } from '../public/core.js';

const CODE = /^[A-Z]{5}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ws = url.pathname.match(/^\/ws\/([A-Z]{5})$/);
    if (ws) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket erwartet', { status: 426 });
      const origin = req.headers.get('Origin');
      if (origin && new URL(origin).host !== url.host) return new Response('Fremde Seite', { status: 403 });
      return env.ROOM.get(env.ROOM.idFromName(ws[1])).fetch(req);
    }
    if (url.pathname === '/manifest.webmanifest') {
      // Der Raumcode wandert in die Startadresse, damit das Homescreen-Icon direkt in den Raum führt.
      const raum = url.searchParams.get('raum') || '';
      return Response.json({
        id: '/', name: 'Ladenschluss', short_name: 'Ladenschluss', lang: 'de',
        start_url: CODE.test(raum) ? `/?raum=${raum}` : '/', scope: '/',
        display: 'fullscreen', display_override: ['fullscreen', 'standalone'], orientation: 'landscape',
        background_color: '#2b1a3d', theme_color: '#2b1a3d',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      }, { headers: { 'content-type': 'application/manifest+json', 'cache-control': 'no-store' } });
    }
    return env.ASSETS.fetch(req);
  },
};

const FRAME = 1000 / TPS, IDLE_MS = 3 * 60_000, SILENT_MS = 7000, HOLD_MS = 1500;

// Ein Raum für zwei. Der Server rechnet das Spiel und verschickt den Zustand 15-mal pro Sekunde.
// Eingehende Nachrichten zählen bei Cloudflare, ausgehende nicht: Handys senden nur geänderte Tasten.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.match = null;
    this.timer = null;
    this.input = [0, 0];
    this.ack = [[0, 0], [0, 0]]; // je Spieler: Takt des Handys und seither gerechnete Schritte
    this.heard = [0, 0];
    this.active = 0;
    ctx.blockConcurrencyWhile(async () => { this.match = (await ctx.storage.get('match')) ?? null; });
  }
  seats() {
    const s = [null, null];
    for (const ws of this.ctx.getWebSockets()) {
      const a = ws.deserializeAttachment();
      if (a && !a.gone && ws.readyState === WebSocket.OPEN) s[a.seat] = ws;
    }
    return s;
  }
  async fetch(req) {
    const id = (new URL(req.url).searchParams.get('id') || '').slice(0, 40);
    const pair = new WebSocketPair(), ws = pair[1], seats = this.seats();
    const ids = seats.map(s => s?.deserializeAttachment().id);
    this.ctx.acceptWebSocket(ws);
    let seat = id ? ids.indexOf(id) : -1;
    if (seat >= 0) this.drop(seats[seat], 4001, 'ersetzt');
    else {
      // Wer schon einmal hier saß, bekommt nach Möglichkeit seinen alten Platz.
      const old = (await this.ctx.storage.get('ids')) ?? [];
      seat = id && old[0] === id && !seats[0] ? 0 : id && old[1] === id && !seats[1] ? 1 : seats.findIndex((s, i) => !s && !old[i]);
      if (seat < 0) seat = seats.findIndex(s => !s);
      if (seat < 0) {
        ws.serializeAttachment({ gone: true });
        ws.send('{"k":"full"}'); ws.close(4000, 'voll');
        return new Response(null, { status: 101, webSocket: pair[0] });
      }
      old[seat] = id; await this.ctx.storage.put('ids', [old[0] ?? '', old[1] ?? '']);
    }
    ws.serializeAttachment({ seat, id });
    this.input[seat] = 0; this.heard[seat] = Date.now();
    ws.send(JSON.stringify({ k: 'hello', seat }));
    this.update();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  drop(ws, code, why) {
    const a = ws.deserializeAttachment() ?? {};
    ws.serializeAttachment({ ...a, gone: true });
    try { ws.close(code, why); } catch { /* schon zu */ }
  }
  // Startet oder pausiert das Spiel je nachdem, wer da ist.
  update() {
    const s = this.seats();
    if (s[0] && s[1]) {
      this.match ??= newMatch(0);
      this.active = Date.now();
      this.heard = [Date.now(), Date.now()];
      if (!this.timer) { this.last = Date.now() + HOLD_MS; this.n = 0; this.timer = setInterval(() => this.tick(), 1000 / 30); }
    } else {
      this.pause();
      this.send({ k: 'wait' });
    }
  }
  pause() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null; this.input = [0, 0];
    if (this.match) this.ctx.storage.put('match', this.match);
  }
  send(o) {
    const t = JSON.stringify(o);
    for (const ws of this.seats()) try { ws?.send(t); } catch { /* wird über close aufgeräumt */ }
  }
  tick() {
    const now = Date.now();
    let steps = Math.max(0, Math.floor((now - this.last) / FRAME)); // kurz warten nach dem Start
    if (steps > 30) { steps = 30; this.last = now; } else this.last += steps * FRAME;
    const round = this.match.round;
    for (let i = 0; i < steps; i++) { step(this.match, this.input); this.ack[0][1]++; this.ack[1][1]++; }
    if (this.match.round !== round) this.ctx.storage.put('match', this.match);
    if (++this.n % 2 === 0) this.send({ k: 's', m: this.match, i: this.input, a: this.ack, h: now < this.last });
    const seats = this.seats();
    const lost = seats.findIndex((s, i) => s && now - this.heard[i] > SILENT_MS);
    if (lost >= 0) { this.drop(seats[lost], 4002, 'still'); this.update(); }
    else if (now - this.active > IDLE_MS || this.match.over) {
      this.send({ k: 's', m: this.match, i: this.input, a: this.ack });
      if (!this.match.over) this.send({ k: 'idle' });
      this.pause();
    }
  }
  webSocketMessage(ws, data) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone || typeof data !== 'string' || data.length > 200) return;
    let o; try { o = JSON.parse(data); } catch { return; }
    this.heard[a.seat] = Date.now();
    if (o?.k === 'i' && Number.isInteger(o.b) && Number.isInteger(o.t)) {
      this.input[a.seat] = o.b & 63;
      this.ack[a.seat] = [o.t, 0];
      if (o.b & 63) {
        this.active = Date.now();
        if (!this.timer && this.match && !this.match.over) this.update();
      }
    } else if (o?.k === 'again' && this.match?.over) {
      this.match = newMatch(this.match.no + 1);
      this.update();
    }
  }
  webSocketClose(ws) { this.gone(ws); }
  webSocketError(ws) { this.gone(ws); }
  gone(ws) {
    const a = ws.deserializeAttachment();
    if (!a || a.gone) return;
    ws.serializeAttachment({ ...a, gone: true });
    this.update();
  }
}
