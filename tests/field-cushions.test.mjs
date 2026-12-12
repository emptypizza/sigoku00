import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRunner, FIELD_CUSHIONS, fieldSeat, nearestCushion, MOTION } from '../src/course.js';
import { createRoomCore } from '../worker/src/room-core.mjs';

const between = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
const approach = (p) => ({
  area: p.area, x: p.x, y: p.base, z: p.z, surfaceId: p.surfaceId, mode: 'idle',
});

test('all pads are 5–7 m from a neighbour and the main route has no long gaps', () => {
  assert.equal(FIELD_CUSHIONS.length, 42);
  for (const [i, pad] of FIELD_CUSHIONS.entries()) {
    assert.equal(fieldSeat(pad.id), pad);
    const d = Math.min(...FIELD_CUSHIONS.filter((q) => q !== pad).map((q) => between(pad, q)));
    assert.ok(d >= 5 && d <= 7, 'nearest to ' + pad.id + ' is ' + d);
    if (i > 0 && i < 36) assert.ok(between(pad, FIELD_CUSHIONS[i - 1]) <= 7);
  }
  assert.equal(fieldSeat(0), undefined);
  assert.equal(fieldSeat(1), undefined);
});

test('every pad supports seated breathing and a safe dismount without advancing the summit quest', () => {
  for (const pad of FIELD_CUSHIONS) {
    const r = createRunner();
    Object.assign(r.state, approach(pad));
    r.step(0.02);
    assert.equal(r.state.y, pad.y);
    assert.equal(r.nearby(), 'cushion');
    assert.equal(nearestCushion(r.state), pad);
    assert.equal(r.sit(0), false);
    assert.ok(r.sit(pad.id));
    assert.equal(r.state.y, pad.y);
    r.meditation.choose('free');
    const events = r.step(4 * MOTION.breathSeconds);
    assert.equal(r.state.cycles, 4);
    assert.equal(r.meditation.state.stage, 'free');
    assert.equal(events.includes('complete'), false);
    assert.equal(r.state.stage, 0);
    assert.equal(r.state.complete, false);
    assert.ok(r.stand());
    r.step(0.1);
    assert.equal(r.state.mode, 'idle');
    assert.equal(r.state.seat, null);
    assert.equal(r.state.area, pad.area);
    assert.ok(Math.abs(r.state.x - pad.x) > 0.6);
  }
});

test('server checks reach, position, occupancy and paced rewards for all outdoor seats', () => {
  for (const pad of FIELD_CUSHIONS) {
    const room = createRoomCore({ botCount: 0 });
    const a = room.join({ id: 'a' }).visitor;
    const b = room.join({ id: 'b' }).visitor;
    const pose = { ...a.state, ...approach(pad) };
    assert.equal(room.claimSeat('a', true, 9999).seat, null);
    assert.ok(room.move('a', { ...pose, x: pad.x + 5 }).ok);
    assert.equal(room.claimSeat('a', true, pad.id).seat, null);
    room.move('a', pose);
    room.move('b', pose);
    assert.equal(room.claimSeat('a', true, pad.id).seat, pad.id);
    assert.equal(room.claimSeat('b', true, pad.id).seat, null);
    const sit = { ...pose, mode: 'sit', seat: pad.id, y: pad.y, gesture: 2 };
    assert.equal(room.move('a', { ...sit, z: pad.z + 1 }).ok, false);
    assert.equal(room.move('a', sit, 1000).peer.gesture, 2);
    const credit = room.move('a', { ...sit, cycles: 1 }, 6600);
    assert.equal(credit.meritUpdate.change.value, 5);
    assert.equal(credit.peer.aura, 1);
    assert.equal(room.move('a', { ...sit, cycles: 1 }, 6700).meritUpdate, undefined);
    room.hydrate(structuredClone([a, b]));
    assert.equal(room.claimSeat('b', true, pad.id).seat, null);
    room.claimSeat('a', false);
    assert.equal(room.move('a', { ...sit, cycles: 2 }, 12300).ignore, true);
    assert.equal(room.claimSeat('b', true, pad.id).seat, pad.id);
    room.leave('b');
    room.move('a', pose);
    assert.equal(room.claimSeat('a', true, pad.id).seat, pad.id);
  }
});

test('only the server-derived sign is public, including join, idle, hydration and returning to neutral', () => {
  const room = createRoomCore({ botCount: 0 });
  const a = room.join({ id: 'a', merit: -5 }).visitor;
  const b = room.join({ id: 'b', merit: 35 }).visitor;
  assert.equal(room.move('a', { ...a.state, aura: 1, merit: 50 }).peer.aura, -1);
  room.hydrate(structuredClone([a, b]));
  assert.deepEqual(room.snapshot().map((p) => p.aura), [-1, 1]);
  room.punch('b', { targetId: 'a' }, 1000);
  assert.equal(room.snapshot('b')[0].aura, 0);
  assert.ok(room.snapshot().every((p) => !('merit' in p) && !('ledgerId' in p)));
});
