import { supportLinks } from '../../support/links.js';
import { teaDay, nextMidnight, addTea, supportRequest } from './support.mjs';
import { DurableObject } from 'cloudflare:workers';
import { createRoomCore, MAX_ROOM_VISITORS } from './room-core.mjs';
import { sanitizeRoomId } from '../../src/names.js';
import { MERIT_MIN, MERIT_MAX, MERIT_PROTOCOL, MERIT_START } from '../../src/merit.js';
import { HP_START, HP_MAX, HP_MINUTE, startRound } from '../../src/time-attack.js';
import { EMOTES, EMOTE_MS, EMOTE_RANGE } from '../../src/emotes.js';
import { parseMeritKey, openProfile, closeProfile, checkpoint, recordAction } from './merit-store.mjs';

const MAX_SHARDS = 20;
const MAX_WS_MESSAGE_BYTES = 1500;
const RELEASE_VERSION = '1.7.2';
const BOT_STORAGE_KEY = 'bots:v1';

function corsHeaders(origin, allowedOrigins) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (origin && isOriginAllowed(origin, allowedOrigins)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return headers;
}

function parseAllowedOrigins(raw) {
  return String(raw || 'https://emptypizza.github.io')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function isOriginAllowed(origin, allowedList) {
  if (!origin) return true;
  if (allowedList.includes(origin)) return true;
  if (allowedList.includes('*.github.io')) {
    try {
      const parsed = new URL(origin);
      return parsed.protocol === 'https:' && parsed.hostname.endsWith('.github.io');
    } catch {
      return false;
    }
  }
  return false;
}

function broadcast(sockets, payload, exclude = null) {
  const encoded = JSON.stringify(payload);
  for (const socket of sockets) {
    if (socket === exclude) continue;
    try {
      socket.send(encoded);
    } catch {
      // Closed sockets are cleaned up by webSocketClose / webSocketError.
    }
  }
}

function deliverEmote(sockets, { ids, event }) {
  const encoded = JSON.stringify(event);
  for (const socket of sockets) {
    if (!ids.has(socket.deserializeAttachment()?.id)) continue;
    try {
      socket.send(encoded);
    } catch {
      // A departing socket must not prevent nearby visitors receiving the event.
    }
  }
}

export class SupportBook extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS tea (day TEXT, digest BLOB, PRIMARY KEY(day, digest))');
  }

  total() {
    return this.ctx.storage.kv.get('total') ?? 0;
  }

  async sendTea(day, digest) {
    const storage = this.ctx.storage;
    const now = Date.now();
    if (teaDay(now) !== day) return null;
    if (storage.kv.get('cleanupDay') !== day) {
      await storage.setAlarm(nextMidnight(now));
      storage.kv.put('cleanupDay', day);
    }
    if (teaDay(Date.now()) !== day) return null;
    return addTea(storage, day, digest);
  }

  alarm() {
    this.ctx.storage.sql.exec('DELETE FROM tea WHERE day < ?', teaDay(Date.now()));
  }
}

export class MeritLedger extends DurableObject {
  connectPlayer(id, retry) {
    return openProfile(this.ctx.storage.kv, id, Date.now(), retry);
  }

  disconnectPlayer(id, now) {
    closeProfile(this.ctx.storage.kv, id, now);
  }

  syncPlayer(id) {
    return checkpoint(this.ctx.storage.kv, id, Date.now());
  }

  applyAction(reason, id, acceptedAt) {
    return recordAction(this.ctx.storage.kv, reason, id, acceptedAt);
  }
}

function sendGameOver(ws, { round, merit }) {
  try {
    ws.send(JSON.stringify({ t: 'gameover', round, merit, serverNow: Date.now() }));
    ws.close(4001, 'game-over');
  } catch {}
}

export class TempleRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair('{"t":"ping"}', '{"t":"pong"}'),
    );
    this.core = createRoomCore({ maxVisitors: MAX_ROOM_VISITORS });
    this.pendingMerit = new Map();
    this.tickRunning = false;
    this.lastBotSaveAt = 0;
    this.lastAlarmCheckAt = 0;
    const records = [];
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = ws.deserializeAttachment();
      if (attachment) records.push(attachment);
    }
    this.core.hydrate(records);
    this.ready = this.ctx.blockConcurrencyWhile(async () => {
      const saved = await this.ctx.storage.get(BOT_STORAGE_KEY);
      if (saved) this.core.hydrateBots(saved);
    });
  }

  async deliverMerit(sockets, updates) {
    if (!updates.length) return;
    const byId = new Map(sockets.map((ws) => [ws.deserializeAttachment()?.id, ws]));
    await Promise.all(updates.map(async ({ visitor, reason, change, healed, acceptedAt }) => {
      const ws = byId.get(visitor.id);
      const id = visitor.ledgerId;
      let previousAura;
      if (id) {
        // Serialize this visitor's actions even if another message arrives during RPC.
        const previous = this.pendingMerit.get(id) || Promise.resolve();
        const pending = previous.then(() => {
          const ledgers = this.env.MERIT_LEDGER;
          return ledgers.get(ledgers.idFromString(id)).applyAction(reason, visitor.id, acceptedAt);
        });
        this.pendingMerit.set(id, pending);
        try {
          const result = await pending;
          if (!result) {
            ws?.close(1011, 'refresh-profile');
            return;
          }
          ({ change, healed } = result);
          visitor.round = result.round;
          previousAura = Math.sign(visitor.merit);
          visitor.merit = change.value;
        } catch {
          // Never acknowledge an unsaved balance. Reconnect and read the committed value.
          try { ws?.close(1011, 'merit-unavailable'); } catch {}
          return;
        } finally {
          if (this.pendingMerit.get(id) === pending) this.pendingMerit.delete(id);
        }
      }
      // A player can stay still for minutes. Share the sign once the new value is committed.
      const aura = Math.sign(change.value);
      if (aura !== (previousAura ?? Math.sign(change.value - change.delta))) {
        broadcast(this.ctx.getWebSockets(), { t: 'aura', id: visitor.id, aura }, ws);
      }
      try {
        ws?.serializeAttachment(visitor);
        ws?.send(JSON.stringify({
          t: 'merit', ...change, round: visitor.round, healed, serverNow: Date.now(),
        }));
      } catch {
        // A disconnect during a save does not undo the committed action.
      }
    }));
  }

  async releaseClock({ ledgerId, id }) {
    if (!ledgerId) return;
    const now = Date.now();
    await this.pendingMerit.get(ledgerId)?.catch(() => {});
    const ledgers = this.env.MERIT_LEDGER;
    await ledgers.get(ledgers.idFromString(ledgerId)).disconnectPlayer(id, now);
  }

  async syncTime(ws, visitor) {
    // Recheck the ledger before ending even an idle run. Another tab may
    // have earned more time in a different room.
    const id = visitor.ledgerId;
    if (id) {
      try {
        await this.pendingMerit.get(id);
        const ledgers = this.env.MERIT_LEDGER;
        const profile = await ledgers.get(ledgers.idFromString(id)).syncPlayer(visitor.id);
        if (this.core.visitor(visitor.id) !== visitor) return;
        if (!profile) {
          // A device can go to sleep without closing its WebSocket. Release
          // the seat and let the browser rejoin from its last confirmed time.
          this.core.leave(visitor.id);
          ws.serializeAttachment(null);
          broadcast(this.ctx.getWebSockets(), { t: 'peer_leave', id: visitor.id }, ws);
          ws.close(4002, 'refresh-profile');
          return;
        }
        visitor.lastTimeSync = Date.now();
        const { round, merit } = profile;
        // Another room may have changed merit even when HP was already full.
        if (round.expiresAt > visitor.round.expiresAt ||
            (round.expiresAt === visitor.round.expiresAt && merit !== visitor.merit)) {
          const aura = Math.sign(merit);
          if (aura !== Math.sign(visitor.merit)) {
            broadcast(this.ctx.getWebSockets(), { t: 'aura', id: visitor.id, aura }, ws);
          }
          visitor.merit = merit;
          visitor.round = round;
        }
        ws.serializeAttachment(visitor);
      } catch {
        try { ws.close(1011, 'time-unavailable'); } catch {}
        return;
      }
    }
    const now = Date.now();
    if (now >= visitor.round.expiresAt) {
      if (this.core.leave(visitor.id)) {
        ws.serializeAttachment(null);
        broadcast(this.ctx.getWebSockets(), { t: 'peer_leave', id: visitor.id }, ws);
        sendGameOver(ws, visitor);
        await this.releaseClock(visitor);
      }
    } else {
      try {
        ws.send(JSON.stringify({ t: 'time', round: visitor.round, merit: visitor.merit, serverNow: now }));
      } catch {}
    }
  }

  async ensureAlarm() {
    if (this.tickRunning || this.ctx.getWebSockets().length === 0) return;
    const now = Date.now();
    if (now - this.lastAlarmCheckAt < 1800) return;
    this.lastAlarmCheckAt = now;
    const current = await this.ctx.storage.getAlarm();
    if (current === null) {
      await this.ctx.storage.setAlarm(now + 90);
    }
  }

  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }
    await this.ready;
    const url = new URL(request.url);
    const roomName = request.headers.get('x-room-name') || 'sanctuary-1';
    const force = url.searchParams.get('force') === '1';

    let key;
    try {
      key = parseMeritKey(request.headers.get('Sec-WebSocket-Protocol'));
    } catch {
      return new Response('Invalid merit protocol', { status: 400 });
    }
    const id = crypto.randomUUID();
    let ledgerId = null;
    let merit = MERIT_START;
    let round = startRound(Date.now());
    if (key && this.core.canJoin(force)) {
      const ledgers = this.env.MERIT_LEDGER;
      const profile = ledgers.idFromName(key);
      ledgerId = profile.toString();
      await this.pendingMerit.get(ledgerId);
      ({ merit, round } = await ledgers.get(profile).connectPlayer(id, url.searchParams.get('retry') === '1'));
    }

    if (!this.core.canJoin(force) || (!force && this.ctx.getWebSockets().length >= MAX_ROOM_VISITORS)) {
      await this.releaseClock({ ledgerId, id });
      return new Response(JSON.stringify({ error: 'room-full' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    const response = new Response(null, {
      status: 101,
      headers: key ? { 'Sec-WebSocket-Protocol': MERIT_PROTOCOL } : {},
      webSocket: client,
    });
    this.ctx.acceptWebSocket(server);
    if (Date.now() >= round.expiresAt) {
      sendGameOver(server, { round, merit });
      await this.releaseClock({ ledgerId, id });
      return response;
    }
    const { visitor, peer } = this.core.join({
      id,
      ledgerId,
      merit,
      round,
      appearance: url.searchParams.get('appearance'),
      name: url.searchParams.get('name'),
    });

    server.serializeAttachment(visitor);

    try {
      server.send(
        JSON.stringify({
          t: 'welcome',
          id: visitor.id,
          name: visitor.name,
          merit: visitor.merit,
          round,
          serverNow: Date.now(),
          room: roomName,
          peers: this.core.snapshot(visitor.id),
        }),
      );
    } catch {
      this.core.leave(visitor.id);
      await this.releaseClock(visitor);
      return new Response('WebSocket init failed', { status: 500 });
    }

    broadcast(this.ctx.getWebSockets(), { t: 'peer_join', peer }, server);
    this.lastAlarmCheckAt = 0;
    await this.ensureAlarm();

    return response;
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > MAX_WS_MESSAGE_BYTES) return;
    await this.ready;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    const attachment = ws.deserializeAttachment();
    if (!attachment?.id) return;
    const id = attachment.id;
    await this.ensureAlarm();

    if (msg.t === 'time') {
      const visitor = this.core.visitor(id);
      const now = Date.now();
      if (visitor && now - (visitor.lastTimeSync || 0) >= 5000) {
        visitor.lastTimeSync = now;
        await this.syncTime(ws, visitor);
      }
      return;
    }

    if (msg.t === 'move') {
      const result = this.core.move(id, msg.state);
      if (!result.ok || result.ignore) return;
      ws.serializeAttachment(result.visitor);
      broadcast(this.ctx.getWebSockets(), { t: 'peer', peer: result.peer }, ws);
      if (result.meritUpdate) await this.deliverMerit([ws], [result.meritUpdate]);
      return;
    }

    if (msg.t === 'mat') {
      const result = this.core.claimMat(id, Boolean(msg.claim), msg.order);
      if (result.visitor) ws.serializeAttachment(result.visitor);
      try {
        ws.send(JSON.stringify({ t: 'mat', reqId: msg.reqId ?? null, mat: result.mat }));
      } catch {}
      return;
    }

    if (msg.t === 'seat') {
      const result = this.core.claimSeat(id, Boolean(msg.claim), msg.preferred);
      if (result.visitor) ws.serializeAttachment(result.visitor);
      try {
        ws.send(JSON.stringify({ t: 'seat', reqId: msg.reqId ?? null, seat: result.seat }));
      } catch {}
      return;
    }

    if (msg.t === 'emote') {
      const delivery = this.core.emote(id, msg);
      if (delivery) {
        ws.serializeAttachment(delivery.visitor);
        deliverEmote(this.ctx.getWebSockets(), delivery);
      }
      return;
    }

    if (msg.t === 'punch') {
      const result = this.core.punch(id, msg);
      if (result.ok) {
        const sockets = this.ctx.getWebSockets();
        broadcast(sockets, result.event, ws);
        for (const peer of result.dirtyPeers || []) {
          broadcast(sockets, { t: 'peer', peer });
        }
        await this.deliverMerit(sockets, result.meritUpdates);
      }
    }
  }

  async alarm() {
    await this.ready;
    if (this.tickRunning) return;
    this.tickRunning = true;
    try {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      for (let step = 0; step < 6; step++) {
        const sockets = this.ctx.getWebSockets();
        if (sockets.length === 0) {
          await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots());
          return;
        }
        const expired = this.core.expired(Date.now());
        if (expired.length) {
          const byId = new Map(sockets.map((ws) => [ws.deserializeAttachment()?.id, ws]));
          await Promise.all(expired.map((v) => {
            const ws = byId.get(v.id);
            if (ws) return this.syncTime(ws, v);
            this.core.leave(v.id);
          }));
        }
        const { peers, punches, meritUpdates, emotes } = this.core.tickBots(Date.now());
        for (const peer of peers) broadcast(sockets, { t: 'peer', peer });
        for (const evt of punches) broadcast(sockets, evt);
        for (const delivery of emotes) deliverEmote(sockets, delivery);
        await this.deliverMerit(sockets, meritUpdates);
        if (step < 5) await sleep(100);
      }
      const sockets = this.ctx.getWebSockets();
      if (sockets.length === 0) {
        await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots());
        return;
      }
      const now = Date.now();
      if (now - this.lastBotSaveAt >= 6000) {
        this.lastBotSaveAt = now;
        await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots());
      }
      await this.ctx.storage.setAlarm(now + 95);
    } finally {
      this.tickRunning = false;
    }
  }

  async webSocketClose(ws, code, reason) {
    const attachment = ws.deserializeAttachment();
    if (attachment?.id && this.core.leave(attachment.id)) {
      broadcast(this.ctx.getWebSockets(), { t: 'peer_leave', id: attachment.id }, ws);
      await this.releaseClock(attachment);
    }
    if (this.ctx.getWebSockets().filter((s) => s !== ws).length === 0) {
      await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots()).catch(() => {});
    }
    try {
      ws.close(code || 1000, reason || 'closed');
    } catch {}
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws, 1011, 'socket-error');
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);

    if (url.pathname === '/support' || url.pathname === '/support/tea') {
      return supportRequest(request, env, corsHeaders(origin, allowedOrigins));
    }

    if (url.pathname === '/health') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders(origin, allowedOrigins) });
      }
      const funding = supportLinks(env.SUPPORT_URLS);
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'sigoku00-sanctuary',
          version: RELEASE_VERSION,
          support: {
            tea: true,
            providers: [...new Set(funding.map(({ id }) => id))],
            itchProjects: funding.filter(({ id }) => id === 'itch').map(({ project }) => project),
          },
          emotes: { count: EMOTES.length, range: EMOTE_RANGE, cooldownMs: EMOTE_MS },
          merit: { min: MERIT_MIN, start: MERIT_START, max: MERIT_MAX, persistence: 'browser-key' },
          timeAttack: { start: HP_START, max: HP_MAX, intervalMs: HP_MINUTE, recovery: 1, clock: 'connected' },
          botsPerRoom: 5,
          maxVisitorsPerRoom: MAX_ROOM_VISITORS,
          maxRooms: MAX_SHARDS,
        }),
        {
          status: 200,
          headers: corsHeaders(origin, allowedOrigins),
        },
      );
    }

    if (url.pathname !== '/ws') {
      return new Response('Not Found', { status: 404 });
    }

    if (origin && !isOriginAllowed(origin, allowedOrigins)) {
      return new Response('Forbidden Origin', { status: 403 });
    }

    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const customRoom = sanitizeRoomId(url.searchParams.get('room'));
    if (customRoom) {
      const id = env.TEMPLE_ROOM.idFromName(`custom:${customRoom}`);
      const stub = env.TEMPLE_ROOM.get(id);
      const nextUrl = new URL(request.url);
      nextUrl.searchParams.set('force', '1');
      const headers = new Headers(request.headers);
      headers.set('x-room-name', customRoom);
      return stub.fetch(new Request(nextUrl, { headers }));
    }

    for (let shard = 1; shard <= MAX_SHARDS; shard++) {
      const roomName = `sanctuary-${shard}`;
      const stub = env.TEMPLE_ROOM.get(env.TEMPLE_ROOM.idFromName(roomName));
      const headers = new Headers(request.headers);
      headers.set('x-room-name', roomName);
      const response = await stub.fetch(new Request(request.url, { headers }));
      if (response.status !== 429 || shard === MAX_SHARDS) {
        return response;
      }
    }

    return new Response('All sanctuaries full', { status: 503 });
  },
};
