// Isolated, loopback-only. Run with a clean local Worker and no other visitors.
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { EMOTES } from '../src/emotes.js';

const url = new URL(process.argv[2] || 'ws://127.0.0.1:8808/ws');
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.protocol, 'ws:');
const percentile = (a, ratio) => Math.ceil(a[Math.ceil(a.length * ratio) - 1]);

async function exercise(dense) {
  const clients = [];
  const sent = new Map(), times = [], errors = [];
  if (dense) url.searchParams.set('room', 'load-' + crypto.randomUUID().slice(0, 8));
  function join() {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const c = { ws, received: new Set() };
      clients.push(c);
      const timer = setTimeout(() => reject(new Error('no welcome')), 15000);
      ws.onerror = () => { errors.push('socket error'); reject(new Error('socket error')); };
      ws.onmessage = ({ data }) => {
        const m = JSON.parse(data);
        if (m.t === 'welcome') {
          clearTimeout(timer);
          Object.assign(c, { id: m.id, room: m.room });
          resolve();
        } else if (m.t === 'emote' && !m.bot) {
          const sender = sent.get(m.id);
          if (!sender || sender.room !== c.room || sender.kind !== m.kind ||
              c.received.has(m.id)) errors.push('unexpected ' + data);
          else times.push(performance.now() - sender.at);
          c.received.add(m.id);
        } else if (m.t === 'merit' || m.t === 'gameover') errors.push('gameplay effect');
      };
    });
  }
  try {
    for (let i = 0; i < 10; i++) await Promise.all(Array.from({ length: 10 }, join));
    const rooms = Object.values(Object.groupBy(clients, (c) => c.room)).map((group) => group.length);
    assert.deepEqual(rooms.sort((a, b) => b - a), dense ? [100] : [24, 24, 24, 24, 4]);
    const expected = rooms.reduce((n, size) => n + size * size, 0);
    for (const [i, c] of clients.entries()) {
      const kind = EMOTES[i % EMOTES.length].id;
      sent.set(c.id, { kind, room: c.room, at: performance.now() });
      const msg = JSON.stringify({ t: 'emote', kind });
      c.ws.send(msg);
      c.ws.send(msg); // same frame, must be dropped
    }
    const deadline = performance.now() + 10000;
    while (times.length < expected && performance.now() < deadline) await delay(50);
    await delay(400);
    times.sort((a, b) => a - b);
    console.log(JSON.stringify({ rooms, expected, delivered: times.length,
      errors: errors.length, p50ms: percentile(times, 0.5), p95ms: percentile(times, 0.95),
      maxMs: Math.ceil(times.at(-1)) }));
    assert.deepEqual(errors.slice(0, 3), []);
    assert.equal(times.length, expected);
    assert.ok(clients.every((c) => c.ws.readyState === WebSocket.OPEN));
  } finally {
    for (const { ws } of clients) ws.close();
  }
}

await exercise(false);
await exercise(true);
