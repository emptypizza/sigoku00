import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMeritSave } from '../src/merit-save.js';
import { MERIT_PROTOCOL } from '../src/merit.js';
import { applyMerit, parseMeritKey, readMerit } from '../worker/src/merit-store.mjs';
import { createRoomCore } from '../worker/src/room-core.mjs';

function browser() {
  const data = new Map();
  return { localStorage: {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  } };
}

test('the same browser reuses an opaque key across visits, isolated by endpoint and browser', () => {
  const one = browser();
  const a = createMeritSave('wss://example.org/ws', one);
  const again = createMeritSave('wss://example.org/ws', one);
  assert.deepEqual(a.protocols, again.protocols);
  assert.notDeepEqual(a.protocols, createMeritSave('wss://other.example/ws', one).protocols);
  assert.notDeepEqual(a.protocols, createMeritSave('wss://example.org/ws', browser()).protocols);
  assert.equal(a.protocols[0], MERIT_PROTOCOL);
  assert.match(parseMeritKey(a.protocols.join(', ')), /^[a-f0-9]{64}$/);
  assert.equal(parseMeritKey(null), null);
  assert.throws(() => parseMeritKey(MERIT_PROTOCOL + ', key.10'));
});

test('local modes persist separately and storage restrictions never prevent play', () => {
  const one = browser();
  const local = createMeritSave('', one);
  assert.equal(local.readLocal('solo'), 0);
  local.writeLocal('solo', 15);
  local.writeLocal('p2p', -30);
  local.writeLocal('solo', 1001);
  local.writeLocal('p2p', -1001);
  const again = createMeritSave('', one);
  assert.equal(again.readLocal('solo'), 15);
  assert.equal(again.readLocal('p2p'), -30);
  assert.equal(createMeritSave('', browser()).readLocal('solo'), 0);
  const blocked = { get localStorage() { throw new Error('denied'); } };
  const guest = createMeritSave('wss://example.org/ws', blocked);
  assert.equal(guest.protocols.length, 2);
  assert.doesNotThrow(() => guest.writeLocal('solo', 10));
});

test('the ledger applies actions to its latest balance across rooms, including a saved zero', () => {
  const db = new Map();
  const kv = { get: (k) => db.get(k), put: (k, v) => db.set(k, v) };
  assert.equal(readMerit(kv), 0);
  const create = () => {
    const room = createRoomCore({ botCount: 0 });
    const a = room.join({ id: 'a', ledgerId: 'private', merit: readMerit(kv) }).visitor;
    const b = room.join({ id: 'b' }).visitor;
    room.hydrate(structuredClone([a, b]));
    assert.ok(room.snapshot().every((p) => !('ledgerId' in p) && !('merit' in p)));
    return room;
  };
  const room1 = create(), room2 = create();
  for (const room of [room1, room2]) {
    const hit = room.punch('b', { targetId: 'a', merit: 100 }, 1000);
    const update = hit.meritUpdates[1];
    assert.equal(update.visitor.ledgerId, 'private');
    assert.equal(update.reason, 'patience');
    applyMerit(kv, update.reason);
  }
  assert.equal(readMerit(kv), 10);
  assert.throws(() => applyMerit(kv, 100));
  assert.equal(create().claimMat('a', false).visitor.merit, 10);
  applyMerit(kv, 'strike');
  assert.equal(db.get('balance'), 0);
  assert.equal(create().claimMat('a', false).visitor.merit, 0);
  applyMerit(kv, 'strike');
  assert.equal(create().claimMat('a', false).visitor.merit, -10);
  db.set('balance', 100);
  assert.equal(create().claimMat('a', false).visitor.merit, 100);
  assert.equal(applyMerit(kv, 'breath').value, 105);
});
