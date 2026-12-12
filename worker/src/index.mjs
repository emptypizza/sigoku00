import { DurableObject } from 'cloudflare:workers';
import { createRoomCore, MAX_ROOM_VISITORS } from './room-core.mjs';
import { sanitizeRoomId } from '../../src/names.js';
import { MERIT_MIN, MERIT_MAX, MERIT_PROTOCOL, MERIT_START } from '../../src/merit.js';
import { applyMerit, parseMeritKey, readMerit } from './merit-store.mjs';

const MAX_SHARDS = 20;
const MAX_WS_MESSAGE_BYTES = 1500;
const RELEASE_VERSION = '1.4.0';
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

export class MeritLedger extends DurableObject {
  balance() {
    return readMerit(this.ctx.storage.kv);
  }

  applyAction(reason) {
    return applyMerit(this.ctx.storage.kv, reason);
  }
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
    await Promise.all(updates.map(async ({ visitor, reason, change }) => {
      const ws = byId.get(visitor.id);
      const id = visitor.ledgerId;
      let previousAura;
      if (id) {
        // Serialize this visitor's actions even if another message arrives during RPC.
        const previous = this.pendingMerit.get(id) || Promise.resolve();
        const pending = previous.then(() => {
          const ledgers = this.env.MERIT_LEDGER;
          return ledgers.get(ledgers.idFromString(id)).applyAction(reason);
        });
        this.pendingMerit.set(id, pending);
        try {
          change = await pending;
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
        ws?.send(JSON.stringify({ t: 'merit', ...change }));
      } catch {
        // A disconnect during a save does not undo the committed action.
      }
    }));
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
    let ledgerId = null;
    let merit = MERIT_START;
    if (key && this.core.canJoin(force)) {
      const ledgers = this.env.MERIT_LEDGER;
      const profile = ledgers.idFromName(key);
      ledgerId = profile.toString();
      await this.pendingMerit.get(ledgerId);
      merit = await ledgers.get(profile).balance();
    }

    if (!this.core.canJoin(force) || (!force && this.ctx.getWebSockets().length >= MAX_ROOM_VISITORS)) {
      return new Response(JSON.stringify({ error: 'room-full' }), {
        status: 429,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const id = crypto.randomUUID();
    const { visitor, peer } = this.core.join({
      id,
      ledgerId,
      merit,
      appearance: url.searchParams.get('appearance'),
      name: url.searchParams.get('name'),
    });

    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(visitor);

    try {
      server.send(
        JSON.stringify({
          t: 'welcome',
          id: visitor.id,
          name: visitor.name,
          merit: visitor.merit,
          room: roomName,
          peers: this.core.snapshot(visitor.id),
        }),
      );
    } catch {
      this.core.leave(visitor.id);
      return new Response('WebSocket init failed', { status: 500 });
    }

    broadcast(this.ctx.getWebSockets(), { t: 'peer_join', peer }, server);
    this.lastAlarmCheckAt = 0;
    await this.ensureAlarm();

    return new Response(null, {
      status: 101,
      headers: key ? { 'Sec-WebSocket-Protocol': MERIT_PROTOCOL } : {},
      webSocket: client,
    });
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
        const { peers, punches, meritUpdates } = this.core.tickBots(Date.now());
        for (const peer of peers) broadcast(sockets, { t: 'peer', peer });
        for (const evt of punches) broadcast(sockets, evt);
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
    }
    if (this.ctx.getWebSockets().filter((s) => s !== ws).length === 0) {
      await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots()).catch(() => {});
    }
    try {
      ws.close(code || 1000, reason || 'closed');
    } catch {}
  }

  async webSocketError(ws) {
    const attachment = ws.deserializeAttachment();
    if (attachment?.id && this.core.leave(attachment.id)) {
      broadcast(this.ctx.getWebSockets(), { t: 'peer_leave', id: attachment.id }, ws);
    }
    if (this.ctx.getWebSockets().filter((s) => s !== ws).length === 0) {
      await this.ctx.storage.put(BOT_STORAGE_KEY, this.core.serializeBots()).catch(() => {});
    }
    try {
      ws.close(1011, 'socket-error');
    } catch {}
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);

    if (url.pathname === '/health') {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: corsHeaders(origin, allowedOrigins) });
      }
      return new Response(
        JSON.stringify({
          ok: true,
          service: 'sigoku00-sanctuary',
          version: RELEASE_VERSION,
          merit: { min: MERIT_MIN, start: MERIT_START, max: MERIT_MAX, persistence: 'browser-key' },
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
