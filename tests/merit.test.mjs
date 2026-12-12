import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MERIT_MIN, MERIT_MAX, MERIT_START, isMerit, meritChange } from '../src/merit.js';
import { createRoomCore } from '../worker/src/room-core.mjs';

function pair(merit = MERIT_START) {
  const room = createRoomCore({ botCount: 0 });
  const a = room.join({ id: 'a', merit }).visitor;
  const b = room.join({ id: 'b', merit }).visitor;
  return { room, a, b };
}

test('only accepted hits change the two private totals, including partial and capped changes', () => {
  const { room, a, b } = pair(80);
  const hit = (time) => room.punch('a', { targetId: 'b' }, time);
  assert.equal(room.punch('a', {}, 1000).meritUpdates.length, 0);
  assert.equal(hit(1100).ok, false);
  assert.equal(room.punch('a', { targetId: 'a' }, 1400).meritUpdates.length, 0);
  assert.equal(room.punch('a', { targetId: 'left' }, 1800).meritUpdates.length, 0);
  const pose = { ...b.state };
  room.move('b', { ...pose, x: 15, merit: 0 });
  assert.equal(hit(2200).meritUpdates.length, 0);
  assert.deepEqual([a.merit, b.merit], [80, 80]);
  room.move('b', pose);
  assert.deepEqual(hit(2600).meritUpdates.map(({ change }) => change), [
    { reason: 'strike', value: 70, delta: -10 },
    { reason: 'patience', value: 85, delta: 5 },
  ]);
  for (let i = 0; i < 183; i++) hit(3000 + i * 400);
  assert.deepEqual([a.merit, b.merit], [MERIT_MIN, MERIT_MAX]);
  assert.deepEqual(hit(76200).meritUpdates.map(({ change }) => change.delta), [0, 0]);
  assert.ok(room.snapshot().every((p) => !Object.hasOwn(p, 'merit')));
});

test('merit survives attachment hydration and defaults safely for visitors from v1.0.0', () => {
  const { room, a, b } = pair(80);
  room.punch('a', { targetId: 'b' }, 1000);
  const restored = createRoomCore({ botCount: 0 });
  const legacy = { ...a, id: 'legacy' };
  delete legacy.merit;
  restored.hydrate(structuredClone([a, b, legacy]));
  assert.equal(restored.claimMat('a', false).visitor.merit, 70);
  assert.equal(restored.claimMat('b', false).visitor.merit, 85);
  assert.equal(restored.claimMat('legacy', false).visitor.merit, 0);
  assert.equal(restored.punch('a', { targetId: 'b' }, 1050).ok, false);
});

for (const mode of ['meditate', 'sit']) {
  test(mode + ' rewards one paced, reserved breath and ignores replays, jumps and released seats', () => {
    const { room, a } = pair();
    const hall = mode === 'meditate';
    const state = { ...a.state, mode, area: hall ? 'hall' : 'island' };
    const move = (cycles, time) => room.move('a', { ...state, cycles }, time);
    assert.equal(move(1, 0).ignore, true);
    if (hall) state.mat = room.claimMat('a', true, [20]).mat;
    else state.seat = room.claimSeat('a', true, 1).seat;
    assert.equal(move(0, 1000).meritUpdate, undefined);
    assert.deepEqual(move(1, 6600).meritUpdate.change, { value: 5, delta: 5, reason: 'breath' });
    assert.equal(move(1, 6700).meritUpdate, undefined);
    assert.equal(move(2, 6800).meritUpdate, undefined);
    assert.equal(move(4, 13000).meritUpdate, undefined);
    assert.equal(a.merit, 5);
    if (hall) room.claimMat('a', false);
    else room.claimSeat('a', false);
    assert.equal(move(5, 19000).ignore, true);
    assert.equal(a.merit, 5);
  });
}

test('a first visit starts at zero and crosses from good to evil without losing the remainder', () => {
  const { room, a, b } = pair();
  assert.equal(MERIT_START, 0);
  assert.deepEqual([a.merit, b.merit], [0, 0]);
  room.punch('a', { targetId: 'b' }, 1000);
  assert.deepEqual([a.merit, b.merit], [-10, 5]);
  room.punch('b', { targetId: 'a' }, 1500);
  assert.deepEqual([a.merit, b.merit], [-5, -5]);
  assert.equal(meritChange(-5, 'breath').value, 0);
  assert.equal(meritChange(0, 'breath').value, 5);
});

test('the signed scale accepts only integers in range and reports the actual change at either end', () => {
  assert.deepEqual([MERIT_MIN, MERIT_START, MERIT_MAX], [-1000, 0, 1000]);
  for (const value of [-1000, -1, 0, 100, 1000]) assert.ok(isMerit(value));
  for (const value of [-1001, 1001, -1.5, '5', NaN]) assert.equal(isMerit(value), false);
  assert.deepEqual(meritChange(-995, 'strike'), { reason: 'strike', value: -1000, delta: -5 });
  assert.deepEqual(meritChange(998, 'breath'), { reason: 'breath', value: 1000, delta: 2 });
  assert.equal(meritChange(-1000, 'patience').value, -995);
  assert.equal(meritChange(1000, 'strike').value, 990);
});
